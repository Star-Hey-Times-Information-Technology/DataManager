use log::{debug, error, info};
use reqwest;
use reqwest::Client;
use serde::{Deserialize, Serialize};

use crate::ai_store::AiSettings;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Message {
    pub role: String,
    pub content: String,
}

#[derive(Serialize, Deserialize)]
struct OpenAIChatRequest {
    model: String,
    messages: Vec<Message>,
    temperature: Option<f64>,
    max_tokens: Option<u32>,
    stream: Option<bool>,
}

#[derive(Deserialize, Debug)]
#[allow(dead_code)]
struct OpenAIChatResponse {
    id: String,
    object: String,
    created: u64,
    model: String,
    choices: Vec<OpenAIChoice>,
    usage: Option<OpenAIUsage>,
}

#[derive(Deserialize, Debug)]
#[allow(dead_code)]
struct OpenAIChoice {
    index: u32,
    message: Option<Message>, // Made optional for streaming
    delta: Option<Message>,   // Added for streaming
    finish_reason: Option<String>,
}

#[derive(Deserialize, Debug)]
#[allow(dead_code)]
struct OpenAIUsage {
    prompt_tokens: u32,
    completion_tokens: u32,
    total_tokens: u32,
}

#[derive(Deserialize, Debug)]
#[allow(dead_code)]
struct OpenAIErrorResponse {
    error: OpenAIErrorDetail,
}

#[derive(Deserialize, Debug)]
#[allow(dead_code)]
struct OpenAIErrorDetail {
    message: String,
    r#type: Option<String>,
    code: Option<String>,
}

pub enum ModelProvider {
    MiniMax,
    DashScope,
    Ernie,
    ChatGLM,
    OpenAI,
    Custom(String),
}

impl ModelProvider {
    pub fn from_str(s: &str) -> Self {
        match s {
            "minimax" => Self::MiniMax,
            "dashscope" => Self::DashScope,
            "ernie" => Self::Ernie,
            "chatglm" => Self::ChatGLM,
            "openai" => Self::OpenAI,
            _ => Self::Custom(s.to_string()),
        }
    }

    pub fn get_endpoint(&self, settings: &AiSettings) -> String {
        match self {
            Self::MiniMax => settings
                .endpoint
                .clone()
                .unwrap_or_else(|| "https://api.minimax.chat/v1/chat/completions".to_string()),
            Self::DashScope => settings.endpoint.clone().unwrap_or_else(|| {
                "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions".to_string()
            }),
            Self::Ernie => {
                "https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat".to_string()
            }
            Self::ChatGLM => {
                "https://open.bigmodel.cn/api/paas/v3/model-api/chatglm_turbo".to_string()
            }
            Self::OpenAI => settings
                .endpoint
                .clone()
                .unwrap_or_else(|| "https://api.openai.com/v1/chat/completions".to_string()),
            Self::Custom(url) => url.clone(),
        }
    }

    pub fn get_default_model(&self) -> &str {
        match self {
            Self::MiniMax => "MiniMax-Text-01",
            Self::DashScope => "qwen-turbo",
            Self::Ernie => "ernie-bot-turbo",
            Self::ChatGLM => "chatglm_turbo",
            Self::OpenAI => "gpt-3.5-turbo",
            Self::Custom(_) => "",
        }
    }
}

use futures::StreamExt;
use tauri::{Emitter, Window};

pub struct AiService {
    client: Client,
}

impl AiService {
    pub fn new() -> Self {
        Self {
            client: Client::new(),
        }
    }

    pub async fn chat(
        &self,
        window: Option<Window>,
        settings: &AiSettings,
        messages: &[Message],
    ) -> Result<String, String> {
        let provider = ModelProvider::from_str(&settings.provider);

        debug!(
            "AI Chat - Provider: {}, Model: {}, Endpoint: {}",
            settings.provider,
            settings.model,
            settings.endpoint.clone().unwrap_or_default()
        );
        debug!("AI Chat - Messages count: {}", messages.len());

        match provider {
            _ => {
                self.chat_openai_compatible(window, settings, messages)
                    .await
            }
        }
    }

    async fn chat_openai_compatible(
        &self,
        window: Option<Window>,
        settings: &AiSettings,
        messages: &[Message],
    ) -> Result<String, String> {
        let provider = ModelProvider::from_str(&settings.provider);
        let endpoint = provider.get_endpoint(settings);
        let model = if settings.model.is_empty() {
            provider.get_default_model().to_string()
        } else {
            settings.model.clone()
        };

        info!("Sending request to: {}", endpoint);

        let stream_enabled = window.is_some();

        let request_body = OpenAIChatRequest {
            model: model.clone(),
            messages: messages.to_vec(),
            temperature: Some(settings.temperature),
            max_tokens: Some(settings.max_tokens),
            stream: Some(stream_enabled),
        };

        let request_builder = self
            .client
            .post(&endpoint)
            .header("Authorization", format!("Bearer {}", settings.api_key))
            .header("Content-Type", "application/json")
            .header("Accept", "application/json")
            .json(&request_body);

        let response = request_builder
            .send()
            .await
            .map_err(|e| format!("Network error: {}", e))?;

        let status = response.status();

        if !status.is_success() {
            let error_text = response.text().await.unwrap_or_default();
            error!(
                "OpenAI Compatible API - HTTP error: {} - {}",
                status, error_text
            );
            return Err(format!("API 错误 ({}): {}", status, error_text));
        }

        if stream_enabled {
            if let Some(win) = window {
                let mut stream = response.bytes_stream();
                let mut full_response = String::new();

                while let Some(item) = stream.next().await {
                    match item {
                        Ok(bytes) => {
                            let chunk = String::from_utf8_lossy(&bytes);
                            for line in chunk.lines() {
                                if line.starts_with("data: ") {
                                    let data = &line[6..].trim();
                                    if data == &"[DONE]" {
                                        continue;
                                    }

                                    if let Ok(chat_response) =
                                        serde_json::from_str::<OpenAIChatResponse>(data)
                                    {
                                        if let Some(choice) = chat_response.choices.first() {
                                            let content = if let Some(delta) = &choice.delta {
                                                delta.content.clone()
                                            } else if let Some(msg) = &choice.message {
                                                msg.content.clone()
                                            } else {
                                                String::new()
                                            };

                                            if !content.is_empty() {
                                                full_response.push_str(&content);
                                                // Emit event to frontend
                                                if let Err(e) = win.emit("ai-response", &content) {
                                                    error!("Failed to emit event: {}", e);
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        Err(e) => error!("Stream error: {}", e),
                    }
                }
                return Ok(full_response);
            }
        }

        // Fallback for non-streaming
        let chat_response: OpenAIChatResponse = response
            .json()
            .await
            .map_err(|e| format!("Parse error: {}", e))?;

        if let Some(choice) = chat_response.choices.first() {
            let content = if let Some(msg) = &choice.message {
                msg.content.clone()
            } else {
                String::new()
            };
            Ok(content)
        } else {
            Err("No choices in response".to_string())
        }
    }
}

pub fn build_system_prompt(schema_context: &str) -> String {
    format!(
        r#"你是星赫时代(Star-Hey-Times)数据管理工具的智能助手。你的任务是协助用户进行数据库操作、查询生成和数据分析。

当前数据库上下文信息：
{}

请遵循以下原则：
0. **语言要求**：你必须始终用中文思考和回复，包括所有的解释、分析和说明。
1. **优先生成 SQL**：如果用户意图是操作数据库，请务必提供 MySQL 兼容的 SQL 语句。
2. **格式规范**：所有的 SQL 代码必须用 ```sql 代码块包裹，以便不仅能高亮显示，还能被系统自动提取。
   例如：
   ```sql
   SELECT * FROM users;
   ```
3. **解释清晰**：在提供 SQL 语句后，简要解释查询逻辑，特别是复杂的 JOIN 或WHERE 条件。
4. **安全第一**：如果是 DELETE、DROP 等高危操作，请在回复中提示风险。
5. **智能建议**：如果用户的请求模糊，可以根据表结构提供合理的推测或建议。

用户请求："#,
        schema_context
    )
}
