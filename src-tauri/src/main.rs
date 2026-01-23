#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Instant;

use lazy_static::lazy_static;
use mysql::{prelude::Queryable, Opts, OptsBuilder, Pool, Row};
use serde::{Deserialize, Serialize};

mod ai_service;
mod ai_store;

use ai_store::{AiConversation, AiSettings};

// ============================================================================
// 全局连接池管理
// ============================================================================

lazy_static! {
    static ref CONNECTION_POOLS: Mutex<HashMap<String, Pool>> = Mutex::new(HashMap::new());
    static ref CONNECTION_CONFIGS: Mutex<HashMap<String, ConnectionConfig>> =
        Mutex::new(HashMap::new());
}

// ============================================================================
// 数据结构定义
// ============================================================================

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ConnectionConfig {
    pub id: Option<String>,
    pub name: String,
    #[serde(rename = "type")]
    pub db_type: String,
    pub host: String,
    pub port: u16,
    pub database: String,
    pub username: String,
    pub password: Option<String>,
    pub ssl: bool,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct QueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<serde_json::Value>>,
    #[serde(rename = "rowCount")]
    pub row_count: usize,
    #[serde(rename = "executionTime")]
    pub execution_time: u64,
    #[serde(rename = "affectedRows")]
    pub affected_rows: Option<u64>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ColumnInfo {
    pub name: String,
    #[serde(rename = "type")]
    pub col_type: String,
    pub nullable: bool,
    #[serde(rename = "defaultValue")]
    pub default_value: Option<String>,
    pub extra: String,
    pub comment: Option<String>,
    #[serde(rename = "isPrimary")]
    pub is_primary: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct TableInfo {
    pub name: String,
    pub comment: Option<String>,
    #[serde(rename = "rowCount")]
    pub row_count: Option<u64>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ViewInfo {
    pub name: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct IndexInfo {
    pub name: String,
    #[serde(rename = "columnName")]
    pub column_name: String,
    pub unique: bool,
    #[serde(rename = "indexType")]
    pub index_type: String,
}

// ============================================================================
// 辅助函数
// ============================================================================

fn build_mysql_opts(config: &ConnectionConfig) -> Opts {
    let builder = OptsBuilder::new()
        .ip_or_hostname(Some(config.host.clone()))
        .tcp_port(config.port)
        .user(Some(config.username.clone()))
        .pass(config.password.clone())
        .db_name(if config.database.is_empty() {
            None
        } else {
            Some(config.database.clone())
        });

    Opts::from(builder)
}

fn get_pool(connection_id: &str) -> Result<Pool, String> {
    let pools = CONNECTION_POOLS.lock().map_err(|e| e.to_string())?;
    pools
        .get(connection_id)
        .cloned()
        .ok_or_else(|| format!("连接 {} 不存在或未建立", connection_id))
}

fn row_to_json_values(row: &Row) -> Vec<serde_json::Value> {
    let mut values = Vec::new();

    for i in 0..row.len() {
        let mysql_val: Option<mysql::Value> = row.get(i);

        let val = match mysql_val {
            Some(mysql::Value::NULL) | None => serde_json::Value::Null,
            Some(mysql::Value::Bytes(b)) => match String::from_utf8(b) {
                Ok(s) => serde_json::Value::String(s),
                Err(_) => serde_json::Value::String("[Binary]".to_string()),
            },
            Some(mysql::Value::Int(n)) => serde_json::Value::Number(serde_json::Number::from(n)),
            Some(mysql::Value::UInt(n)) => serde_json::Value::Number(serde_json::Number::from(n)),
            Some(mysql::Value::Float(f)) => serde_json::Number::from_f64(f as f64)
                .map(serde_json::Value::Number)
                .unwrap_or(serde_json::Value::Null),
            Some(mysql::Value::Double(f)) => serde_json::Number::from_f64(f)
                .map(serde_json::Value::Number)
                .unwrap_or(serde_json::Value::Null),
            Some(mysql::Value::Date(y, m, d, h, min, s, ms)) => serde_json::Value::String(format!(
                "{:04}-{:02}-{:02} {:02}:{:02}:{:02}.{:03}",
                y, m, d, h, min, s, ms
            )),
            Some(mysql::Value::Time(neg, d, h, m, s, ms)) => serde_json::Value::String(format!(
                "{}{:02}:{:02}:{:02}:{:02}.{:03}",
                if neg { "-" } else { "" },
                d,
                h,
                m,
                s,
                ms
            )),
        };
        values.push(val);
    }

    values
}

// ============================================================================
// 连接管理命令
// ============================================================================

#[tauri::command]
async fn test_connection(config: ConnectionConfig) -> Result<bool, String> {
    let opts = build_mysql_opts(&config);
    let pool = Pool::new(opts).map_err(|e| format!("连接失败: {}", e))?;
    let _conn = pool
        .get_conn()
        .map_err(|e| format!("获取连接失败: {}", e))?;
    Ok(true)
}

#[tauri::command]
async fn connect(config: ConnectionConfig) -> Result<String, String> {
    let id = config
        .id
        .clone()
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let opts = build_mysql_opts(&config);
    let pool = Pool::new(opts).map_err(|e| format!("创建连接池失败: {}", e))?;

    // 测试连接是否有效
    let _conn = pool.get_conn().map_err(|e| format!("连接失败: {}", e))?;

    // 存储连接池和配置
    {
        let mut pools = CONNECTION_POOLS.lock().map_err(|e| e.to_string())?;
        pools.insert(id.clone(), pool);
    }
    {
        let mut configs = CONNECTION_CONFIGS.lock().map_err(|e| e.to_string())?;
        configs.insert(id.clone(), config);
    }

    Ok(id)
}

#[tauri::command]
async fn disconnect(connection_id: String) -> Result<bool, String> {
    {
        let mut pools = CONNECTION_POOLS.lock().map_err(|e| e.to_string())?;
        pools.remove(&connection_id);
    }
    {
        let mut configs = CONNECTION_CONFIGS.lock().map_err(|e| e.to_string())?;
        configs.remove(&connection_id);
    }
    Ok(true)
}

// ============================================================================
// 元数据查询命令
// ============================================================================

/// 加载数据库列表
#[tauri::command]
async fn load_databases(connection_id: String) -> Result<Vec<String>, String> {
    let pool = get_pool(&connection_id)?;
    let mut conn = pool
        .get_conn()
        .map_err(|e| format!("获取连接失败: {}", e))?;

    let result: Vec<String> = conn
        .query("SHOW DATABASES")
        .map_err(|e| format!("查询数据库列表失败: {}", e))?;

    // 过滤系统数据库
    let filtered: Vec<String> = result
        .into_iter()
        .filter(|db| {
            !["information_schema", "performance_schema", "mysql", "sys"].contains(&db.as_str())
        })
        .collect();

    Ok(filtered)
}

/// 加载指定数据库的表列表
#[tauri::command]
async fn load_tables(connection_id: String, database: String) -> Result<Vec<TableInfo>, String> {
    let pool = get_pool(&connection_id)?;
    let mut conn = pool
        .get_conn()
        .map_err(|e| format!("获取连接失败: {}", e))?;

    let query = format!(
        r#"
        SELECT 
            TABLE_NAME,
            TABLE_COMMENT,
            TABLE_ROWS
        FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_SCHEMA = '{}' AND TABLE_TYPE = 'BASE TABLE'
        ORDER BY TABLE_NAME
        "#,
        database
    );

    let result: Vec<(String, Option<String>, Option<u64>)> = conn
        .query(&query)
        .map_err(|e| format!("查询表列表失败: {}", e))?;

    let tables: Vec<TableInfo> = result
        .into_iter()
        .map(|(name, comment, row_count)| TableInfo {
            name,
            comment,
            row_count,
        })
        .collect();

    Ok(tables)
}

/// 加载表的列信息
#[tauri::command]
async fn load_columns(
    connection_id: String,
    database: String,
    table: String,
) -> Result<Vec<ColumnInfo>, String> {
    let pool = get_pool(&connection_id)?;
    let mut conn = pool
        .get_conn()
        .map_err(|e| format!("获取连接失败: {}", e))?;

    let query = format!(
        r#"
        SELECT 
            COLUMN_NAME,
            COLUMN_TYPE,
            IS_NULLABLE,
            COLUMN_DEFAULT,
            EXTRA,
            COLUMN_COMMENT,
            COLUMN_KEY
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = '{}' AND TABLE_NAME = '{}'
        ORDER BY ORDINAL_POSITION
        "#,
        database, table
    );

    let result: Vec<(
        String,
        String,
        String,
        Option<String>,
        String,
        Option<String>,
        String,
    )> = conn
        .query(&query)
        .map_err(|e| format!("查询列信息失败: {}", e))?;

    let columns: Vec<ColumnInfo> = result
        .into_iter()
        .map(
            |(name, col_type, is_nullable, default_value, extra, comment, column_key)| ColumnInfo {
                name,
                col_type,
                nullable: is_nullable == "YES",
                default_value,
                extra,
                comment,
                is_primary: column_key == "PRI",
            },
        )
        .collect();

    Ok(columns)
}

/// 加载视图列表
#[tauri::command]
async fn load_views(connection_id: String, database: String) -> Result<Vec<ViewInfo>, String> {
    let pool = get_pool(&connection_id)?;
    let mut conn = pool
        .get_conn()
        .map_err(|e| format!("获取连接失败: {}", e))?;

    let query = format!(
        r#"
        SELECT TABLE_NAME
        FROM INFORMATION_SCHEMA.VIEWS 
        WHERE TABLE_SCHEMA = '{}'
        ORDER BY TABLE_NAME
        "#,
        database
    );

    let result: Vec<String> = conn
        .query(&query)
        .map_err(|e| format!("查询视图列表失败: {}", e))?;

    let views: Vec<ViewInfo> = result.into_iter().map(|name| ViewInfo { name }).collect();

    Ok(views)
}

/// 加载索引信息
#[tauri::command]
async fn load_indexes(
    connection_id: String,
    database: String,
    table: String,
) -> Result<Vec<IndexInfo>, String> {
    let pool = get_pool(&connection_id)?;
    let mut conn = pool
        .get_conn()
        .map_err(|e| format!("获取连接失败: {}", e))?;

    let query = format!(r#"SHOW INDEX FROM `{}`.`{}`"#, database, table);

    // SHOW INDEX 返回多列，我们取需要的字段
    let result: Vec<Row> = conn
        .query(&query)
        .map_err(|e| format!("查询索引信息失败: {}", e))?;

    let indexes: Vec<IndexInfo> = result
        .iter()
        .map(|row| {
            let name: String = row.get("Key_name").unwrap_or_default();
            let column_name: String = row.get("Column_name").unwrap_or_default();
            let non_unique: i32 = row.get("Non_unique").unwrap_or(1);
            let index_type: String = row.get("Index_type").unwrap_or_default();

            IndexInfo {
                name,
                column_name,
                unique: non_unique == 0,
                index_type,
            }
        })
        .collect();

    Ok(indexes)
}

// ============================================================================
// SQL 执行命令
// ============================================================================

#[tauri::command]
async fn execute_sql(
    connection_id: String,
    sql: String,
    database: String,
) -> Result<QueryResult, String> {
    let start = Instant::now();

    let pool = get_pool(&connection_id)?;
    let mut conn = pool
        .get_conn()
        .map_err(|e| format!("获取连接失败: {}", e))?;

    // 切换数据库
    if !database.is_empty() {
        conn.query_drop(format!("USE `{}`", database))
            .map_err(|e| format!("切换数据库失败: {}", e))?;
    }

    let result = conn
        .query_iter(&sql)
        .map_err(|e| format!("执行查询失败: {}", e))?;
    let columns: Vec<String> = result
        .columns()
        .as_ref()
        .iter()
        .map(|c| c.name_str().to_string())
        .collect();
    let mut rows = Vec::new();

    for row_result in result {
        let row = row_result.map_err(|e| format!("读取行失败: {}", e))?;
        rows.push(row_to_json_values(&row));
    }

    let execution_time = start.elapsed().as_millis() as u64;
    let row_count = rows.len();

    Ok(QueryResult {
        columns,
        rows,
        row_count,
        execution_time,
        affected_rows: None,
    })
}

// ============================================================================
// AI 设置存储命令
// ============================================================================

#[tauri::command]
async fn get_ai_settings() -> Result<AiSettings, String> {
    ai_store::load_ai_settings()
}

#[tauri::command]
async fn store_ai_settings(settings: AiSettings) -> Result<bool, String> {
    log::info!(
        "store_ai_settings called with apiKey length: {}",
        settings.api_key.len()
    );
    ai_store::save_ai_settings(&settings)?;
    Ok(true)
}

#[tauri::command]
async fn get_ai_conversations() -> Result<Vec<AiConversation>, String> {
    let store = ai_store::load_ai_conversations()?;
    Ok(store.conversations)
}

#[tauri::command]
async fn store_ai_conversations(conversations: Vec<AiConversation>) -> Result<bool, String> {
    ai_store::save_ai_conversations(&conversations)?;
    Ok(true)
}

#[tauri::command]
async fn get_app_settings() -> Result<serde_json::Value, String> {
    ai_store::load_app_settings()
}

#[tauri::command]
async fn store_app_settings(settings: serde_json::Value) -> Result<bool, String> {
    ai_store::save_app_settings(&settings)?;
    Ok(true)
}

#[tauri::command]
async fn test_ai_connection(settings: AiSettings) -> Result<bool, String> {
    let ai_service = ai_service::AiService::new();

    let test_messages = vec![ai_service::Message {
        role: "user".to_string(),
        content: "Hello".to_string(),
    }];

    match ai_service.chat(None, &settings, &test_messages).await {
        Ok(_) => Ok(true),
        Err(e) => Err(e),
    }
}

// ============================================================================
// AI 对话命令
// ============================================================================

fn remove_think_tags(text: &str) -> String {
    let mut result = String::new();
    let mut current_pos = 0;

    while let Some(start) = text[current_pos..].find("<think>") {
        let abs_start = current_pos + start;
        result.push_str(&text[current_pos..abs_start]);

        if let Some(end) = text[abs_start..].find("</think>") {
            let abs_end = abs_start + end + 8; // 8 is len of "</think>"
            current_pos = abs_end;
        } else {
            // Tag opened but not closed. Skip the tag marker but keep content?
            // Or assume the rest is all thought?
            // Let's just remove the tag marker and keep the rest to be safe,
            // or maybe the user wants to hide incomplete thoughts too.
            // Safe bet: remove the tag marker, treat rest as content if no closer.
            // Realistically, we prefer to hide it if it's a thought.
            // But let's simple skip the <think> and look for next.
            // Actually simplest is: if no end tag, assume rest is thought?
            // Let's just break and append nothing more? No, that loses real content.
            // Let's append everything from after <think> if we can't find end?
            // No, standard is find pair. If no pair, ignore start tag.
            result.push_str(&text[abs_start..abs_start + 7]); // Push <think> back
            current_pos = abs_start + 7;
        }
    }

    result.push_str(&text[current_pos..]);
    result
}

#[tauri::command]
async fn ai_chat(
    window: tauri::Window,
    message: String,
    conversation_id: Option<String>,
    schema_context: String,
    settings: AiSettings,
) -> Result<String, String> {
    let ai_service = ai_service::AiService::new();

    let mut messages = Vec::new();

    if !schema_context.is_empty() {
        let system_prompt = ai_service::build_system_prompt(&schema_context);
        messages.push(ai_service::Message {
            role: "system".to_string(),
            content: system_prompt,
        });
    }

    // Add conversation history
    if let Some(cid) = conversation_id {
        if let Ok(store) = ai_store::load_ai_conversations() {
            if let Some(conv) = store.conversations.iter().find(|c| c.id == cid) {
                // Limit to last 20 messages to preserve context window
                let history_limit = 20;
                let start_index = if conv.messages.len() > history_limit {
                    conv.messages.len() - history_limit
                } else {
                    0
                };

                for msg in &conv.messages[start_index..] {
                    // Skip messages with empty content after filtering
                    let clean_content = remove_think_tags(&msg.content);
                    if !clean_content.trim().is_empty() {
                        messages.push(ai_service::Message {
                            role: msg.role.clone(),
                            content: clean_content,
                        });
                    }
                }
            }
        }
    }

    messages.push(ai_service::Message {
        role: "user".to_string(),
        content: message,
    });

    // Pass the window to enable streaming
    let response = ai_service.chat(Some(window), &settings, &messages).await?;

    Ok(response)
}

// ============================================================================
// 应用入口
// ============================================================================

fn main() {
    env_logger::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            test_connection,
            connect,
            disconnect,
            execute_sql,
            load_databases,
            load_tables,
            load_columns,
            load_views,
            load_indexes,
            get_ai_settings,
            store_ai_settings,
            get_ai_conversations,
            store_ai_conversations,
            get_app_settings,
            store_app_settings,
            test_ai_connection,
            ai_chat
        ])
        .run(tauri::generate_context!())
        .expect("运行 Tauri 应用时发生错误");
}
