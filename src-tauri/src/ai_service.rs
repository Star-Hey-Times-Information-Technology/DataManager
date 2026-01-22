use reqwest;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use log::{info, error, debug, warn};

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
struct OpenAIChatResponse {
    id: String,
    object: String,
    created: u64,
    model: String,
    choices: Vec<OpenAIChoice>,
    usage: Option<OpenAIUsage>,
}

#[derive(Deserialize, Debug)]
struct OpenAIChoice {
    index: u32,
    message: Message,
    finish_reason: Option<String>,
}

#[derive(Deserialize, Debug)]
struct OpenAIUsage {
    prompt_tokens: u32,
    completion_tokens: u32,
    total_tokens: u32,
}

#[derive(Deserialize, Debug)]
struct OpenAIErrorResponse {
    error: OpenAIErrorDetail,
}

#[derive(Deserialize, Debug)]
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
                .unwrap_or_else(|| "https://api.minimaxi.com/v1/chat/completions".to_string()),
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
            Self::MiniMax => "MiniMax-M2.1",
            Self::DashScope => "qwen-turbo",
            Self::Ernie => "ernie-bot-turbo",
            Self::ChatGLM => "chatglm_turbo",
            Self::OpenAI => "gpt-3.5-turbo",
            Self::Custom(_) => "",
        }
    }
}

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
        settings: &AiSettings,
        messages: &[Message],
    ) -> Result<String, String> {
        let provider = ModelProvider::from_str(&settings.provider);
        
        debug!("AI Chat - Provider: {}, Model: {}, Endpoint: {}", 
            settings.provider, settings.model, settings.endpoint.clone().unwrap_or_default());
        debug!("AI Chat - Messages count: {}", messages.len());

        match provider {
            ModelProvider::MiniMax => self.chat_openai_compatible(settings, messages).await,
            _ => self.chat_openai_compatible(settings, messages).await,
        }
    }

    async fn chat_openai_compatible(
        &self,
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

        info!("OpenAI Compatible API - Sending request to: {}", endpoint);
        info!("OpenAI Compatible API - Model: {}", model);

        let request_body = OpenAIChatRequest {
            model: model.clone(),
            messages: messages.to_vec(),
            temperature: Some(settings.temperature),
            max_tokens: Some(settings.max_tokens),
            stream: None,  // 禁用流式
        };

        debug!("OpenAI Compatible API - Request body: {}", 
            serde_json::to_string(&request_body).unwrap_or_default());

        let response = self.client
            .post(&endpoint)
            .header("Authorization", format!("Bearer {}", settings.api_key))
            .header("Content-Type", "application/json")
            .header("Accept", "application/json")
            .json(&request_body)
            .send()
            .await
            .map_err(|e| {
                error!("OpenAI Compatible API - Network error: {}", e);
                format!("网络请求失败: {}", e)
            })?;

        let status = response.status();
        info!("OpenAI Compatible API - Response status: {}", status);

        let response_text = response.text().await
            .map_err(|e| {
                error!("OpenAI Compatible API - Failed to read response: {}", e);
                format!("读取响应失败: {}", e)
            })?;

        debug!("OpenAI Compatible API - Raw response: {}", response_text);

        // 打印原始响应用于调试
        println!("[MiniMax API Response] Status: {}, Body: {}", status, response_text);

        if !status.is_success() {
            error!("OpenAI Compatible API - HTTP error: {} - {}", status, response_text);
            return Err(format!("API 错误 ({}): {}", status, response_text));
        }

        // 尝试解析响应
        let chat_response: OpenAIChatResponse = match serde_json::from_str(&response_text) {
            Ok(response) => response,
            Err(e) => {
                error!("OpenAI Compatible API - Failed to parse response: {}", e);
                error!("Raw response: {}", response_text);
                return Err(format!("解析响应失败: {}\n原始响应: {}", e, response_text));
            }
        };

        if let Some(choice) = chat_response.choices.first() {
            info!("OpenAI Compatible API - Success, response length: {}", choice.message.content.len());
            Ok(choice.message.content.clone())
        } else {
            warn!("OpenAI Compatible API - No choices in response");
            Err("未收到有效响应".to_string())
        }
    }
}

pub fn build_system_prompt(schema_context: &str) -> String {
    format!(
        r#"你是专业的 SQL 生成助手，帮助用户将自然语言转换为 MySQL SQL 查询。

当前数据库信息：
{}

请遵循以下规则：
1. 只返回 SQL 代码，用 ```sql 代码块包裹
2. 使用标准 MySQL 语法
3. 如果无法生成有效的 SQL，清楚说明原因而不是生成随机代码
4. 考虑表之间的关联关系，必要时使用 JOIN
5. 只返回代码，不要添加额外解释（除非用户明确要求）

用户请求："#,
        schema_context
    )
}
