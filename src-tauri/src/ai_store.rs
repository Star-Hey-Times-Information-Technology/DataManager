use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AiSettings {
    pub provider: String,
    pub api_key: String,
    pub model: String,
    pub endpoint: Option<String>,
    pub temperature: f64,
    pub max_tokens: u32,
    pub enable_streaming: bool,
    pub auto_inject_schema: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AiMessage {
    pub id: String,
    pub role: String,
    pub content: String,
    pub timestamp: u64,
    #[serde(alias = "sqlCode")]
    pub sql_code: Option<String>,
    #[serde(alias = "isStreaming")]
    pub is_streaming: Option<bool>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AiConversation {
    pub id: String,
    pub title: String,
    pub messages: Vec<AiMessage>,
    #[serde(alias = "createdAt")]
    pub created_at: u64,
    #[serde(alias = "updatedAt")]
    pub updated_at: u64,
    #[serde(alias = "databaseContext")]
    pub database_context: Option<String>,
    #[serde(alias = "connectionId")]
    pub connection_id: Option<String>,
    #[serde(alias = "databaseName")]
    pub database_name: Option<String>,
}

#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AiConversationsStore {
    #[serde(alias = "activeConversationId")]
    pub active_conversation_id: Option<String>,
    pub conversations: Vec<AiConversation>,
}

const AI_SETTINGS_FILE: &str = "ai_settings.json";
const AI_CONVERSATIONS_FILE: &str = "ai_conversations.json";

fn get_app_data_dir() -> PathBuf {
    let mut path = PathBuf::from(env!("HOME"));
    path.push(".local");
    path.push("share");
    path.push("data-management");
    fs::create_dir_all(&path).ok();
    path
}

pub fn load_ai_settings() -> Result<AiSettings, String> {
    let path = get_app_data_dir().join(AI_SETTINGS_FILE);

    if !path.exists() {
        return Ok(AiSettings {
            provider: "minimax".to_string(),
            api_key: "".to_string(),
            model: "MiniMax-M2.1".to_string(),
            endpoint: Some("https://api.minimaxi.com/v1/chat/completions".to_string()),
            temperature: 0.3,
            max_tokens: 2048,
            enable_streaming: false,
            auto_inject_schema: true,
        });
    }

    let content = fs::read_to_string(&path).map_err(|e| format!("读取 AI 设置失败: {}", e))?;

    serde_json::from_str(&content).map_err(|e| format!("解析 AI 设置失败: {}", e))
}

pub fn save_ai_settings(settings: &AiSettings) -> Result<(), String> {
    let path = get_app_data_dir().join(AI_SETTINGS_FILE);
    log::info!("Saving AI settings to: {:?}", path);

    let content =
        serde_json::to_string_pretty(settings).map_err(|e| format!("序列化 AI 设置失败: {}", e))?;

    log::info!("AI settings content: {}", content);

    fs::write(&path, content).map_err(|e| format!("写入 AI 设置失败: {}", e))?;

    log::info!("AI settings saved successfully");
    Ok(())
}

pub fn load_ai_conversations() -> Result<AiConversationsStore, String> {
    let path = get_app_data_dir().join(AI_CONVERSATIONS_FILE);

    if !path.exists() {
        println!(
            "[AI Store] No conversations file found at {}",
            path.display()
        );
        return Ok(AiConversationsStore {
            active_conversation_id: None,
            conversations: Vec::new(),
        });
    }

    let content = fs::read_to_string(&path).map_err(|e| format!("读取对话历史失败: {}", e))?;
    println!(
        "[AI Store] Loaded {} bytes from {}",
        content.len(),
        path.display()
    );

    match serde_json::from_str::<AiConversationsStore>(&content) {
        Ok(store) => {
            println!(
                "[AI Store] Loaded {} conversations",
                store.conversations.len()
            );
            let mut total_messages = 0;
            for conv in &store.conversations {
                total_messages += conv.messages.len();
            }
            println!("[AI Store] Total messages: {}", total_messages);
            Ok(store)
        }
        Err(e) => {
            println!(
                "[AI Store] Parse error: {}. Creating backup and starting fresh.",
                e
            );
            let backup_path = path.with_extension(".bak");
            let _ = fs::rename(&path, &backup_path);
            println!(
                "[AI Store] Backed up corrupted file to {}",
                backup_path.display()
            );
            Ok(AiConversationsStore {
                active_conversation_id: None,
                conversations: Vec::new(),
            })
        }
    }
}

pub fn save_ai_conversations(conversations: &[AiConversation]) -> Result<(), String> {
    let path = get_app_data_dir().join(AI_CONVERSATIONS_FILE);

    println!(
        "[AI Store] Saving {} conversations to {}",
        conversations.len(),
        path.display()
    );

    let store = AiConversationsStore {
        active_conversation_id: None,
        conversations: conversations.to_vec(),
    };

    let mut total_messages = 0;
    for conv in &store.conversations {
        total_messages += conv.messages.len();
        println!(
            "[AI Store]   - {}: {} messages",
            conv.title,
            conv.messages.len()
        );
    }
    println!("[AI Store] Total messages: {}", total_messages);

    match serde_json::to_string(&store) {
        Ok(content) => {
            println!("[AI Store] Serialized size: {} bytes", content.len());
            fs::write(&path, content).map_err(|e| format!("写入对话历史失败: {}", e))
        }
        Err(e) => {
            println!("[AI Store] Serialize error: {}", e);
            Err(format!("序列化对话历史失败: {}", e))
        }
    }
}

pub fn load_app_settings() -> Result<serde_json::Value, String> {
    let mut path = get_app_data_dir();
    path.push("app_settings.json");

    if !path.exists() {
        return Ok(serde_json::json!({
            "ai": {
                "enabled": true,
                "defaultProvider": "dashscope"
            },
            "editor": {
                "fontSize": 14,
                "tabSize": 2,
                "wordWrap": true
            },
            "appearance": {
                "theme": "light"
            }
        }));
    }

    let content = fs::read_to_string(&path).map_err(|e| format!("读取应用设置失败: {}", e))?;

    serde_json::from_str(&content).map_err(|e| format!("解析应用设置失败: {}", e))
}

pub fn save_app_settings(settings: &serde_json::Value) -> Result<(), String> {
    let mut path = get_app_data_dir();
    path.push("app_settings.json");

    let content =
        serde_json::to_string_pretty(settings).map_err(|e| format!("序列化应用设置失败: {}", e))?;

    fs::write(&path, content).map_err(|e| format!("写入应用设置失败: {}", e))
}
