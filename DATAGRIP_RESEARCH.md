# DataGrip 调研报告 - 数据库管理桌面应用

## 一、产品概述

本项目是一个基于 **Tauri + Vue3** 的跨平台数据库管理桌面应用，类似 DataGrip 的轻量级替代方案。

**技术栈**：
- **前端框架**：Vue3 + TypeScript + Element Plus
- **桌面框架**：Tauri 2.x（Rust 后端）
- **SQL 编辑器**：Monaco Editor / CodeMirror
- **数据库驱动**：Rust MySQL/PostgreSQL 客户端库
- **本地存储**：SQLite（保存连接配置、查询历史）

**支持数据库**：
- MySQL / MariaDB ✅
- PostgreSQL ✅
- SQLite（本地文件）✅
- 后续扩展：Oracle、SQL Server、MongoDB 等

## 二、核心功能模块

### 2.1 数据库连接管理

| 功能 | 说明 |
|-----|------|
| 多数据库支持 | 50+ 数据库类型，MySQL、PostgreSQL、Oracle、SQL Server、MongoDB、Redis 等 |
| 连接配置 | Host、Port、Database、User、Password |
| 连接方式 | TCP/IP、SSH 隧道、Unix Socket、Named Pipes |
| 驱动管理 | 自动下载 JDBC 驱动，支持自定义驱动 |
| 多会话管理 | 每个数据源支持多个并发会话 |

**MySQL 连接配置示例**：
- Host: `localhost`（默认）
- Port: `3306`（默认）
- JDBC URL: `jdbc:mysql://host:port/database`
- 驱动: MySQL Connector/J 8.x

### 2.2 Database Explorer（数据库浏览器）

| 功能 | 说明 |
|-----|------|
| 树形结构 | 展示 schemas/tables/views/procedures/functions/triggers |
| 快速导航 | 跳转至任意数据库对象（Ctrl+Click） |
| ER 图可视化 | 展示表之间的外键关系 |
| 按级别 introspection | 2025.1 新功能，控制元数据加载深度（MySQL/MariaDB） |
| 对象搜索 | 全局搜索表、视图、列等 |

### 2.3 SQL 编辑器

| 功能 | 说明 |
|-----|------|
| 智能代码补全 | 上下文感知，根据表结构、FK、外键自动补全 |
| 代码生成 | 从 UI 操作生成 DDL，从结果集生成 DML |
| 代码分析 | 实时检测潜在 bug，提供 quick-fixes |
| 重构 | 重命名对象时自动更新所有引用 |
| 引用查找 | 查找表/视图在哪些存储过程、函数、视图中被使用 |
| 代码格式化 | 高度可配置的 SQL 格式化规则 |
| 多光标编辑 | 支持多光标、块编辑 |
| 意图操作 | Alt+Enter 显示智能修复建议 |

**常用意图操作**：
- Create table from INSERT statement
- Qualify/unqualify identifier
- Expand wildcard
- Convert AND to IN
- Add missing object to database

### 2.4 查询执行

| 功能 | 说明 |
|-----|------|
| 多模式控制台 | 只读模式、结果在编辑器、手动提交事务 |
| Local History | 自动保存所有编辑，防止丢失工作 |
| Query History | 记录所有执行的查询 |
| 参数化查询 | 支持自定义参数模式（`:param`, `$param`） |
| 结果展示 | 表格形式，支持固定标签页、分页 |

### 2.5 数据编辑与管理

| 功能 | 说明 |
|-----|------|
| 数据编辑 | 表格形式增删改查，支持行克隆 |
| 外键导航 | 通过外键快速跳转到关联数据 |
| 文本搜索 | 在当前数据中全文搜索 |
| 数据导入 | CSV、TSV、SQL 脚本、任意分隔符文本 |
| 数据导出 | CSV、JSON、HTML、Markdown、Excel、自定义格式 |
| 数据对比 | 比较两个表或查询结果的差异 |

### 2.6 AI 助手（2025 新功能）

| 功能 | 说明 |
|-----|------|
| 自然语言生成 SQL | 用中文/英文描述需求，自动生成 SQL |
| 查询解释 | 带 schema 上下文的 AI 解释 |
| 附加数据库对象 | 可附加特定表/视图到 AI 对话上下文 |
| 支持模型 | Claude 3.7 Sonnet、GPT-4.1、 Gemini 2.0 Flash |

### 2.7 版本控制与协作

| 功能 | 说明 |
|-----|------|
| VCS 集成 | Git、SVN、Mercurial 等统一界面 |
| Schema Diff | 比较两个 schema 差异，生成迁移脚本 |
| DDL 数据源 | SQL 文件作为数据源，可映射到真实数据库 |
| GitHub 集成 | 代码片段分享 |

### 2.8 用户界面

| 功能 | 说明 |
|-----|------|
| 主题 | Light/Dark 主题，完全可定制颜色 |
| 本地化 | 支持中文、日文、韩文 UI |
| 快捷键 | 自定义快捷键映射 |
| 多平台 | Windows/macOS/Linux |

## 三、MySQL 适配要点

### 3.1 连接配置

```properties
# MySQL 连接配置
driver=com.mysql.cj.jdbc.Driver
url=jdbc:mysql://host:port/database?useSSL=false&serverTimezone=UTC
host=localhost
port=3306
database=my_database
user=root
password=***
```

### 3.2 支持的 MySQL 对象

| 对象类型 | 支持状态 | 说明 |
|---------|---------|------|
| Tables | ✅ | 表结构、索引、外键、主键 |
| Views | ✅ | 视图定义 |
| Stored Procedures | ✅ | 存储过程 |
| Functions | ✅ | 函数 |
| Triggers | ✅ | 触发器 |
| Events | ✅ | 事件调度器 |
| Indexes | ✅ | 索引详情 |
| Constraints | ✅ | 外键、唯一约束 |

### 3.3 MySQL 特定 SQL 语法支持

- `LIMIT` 子句
- `IFNULL()`, `COALESCE()`
- `GROUP_CONCAT()`
- `INSERT IGNORE`, `REPLACE INTO`
- `ON DUPLICATE KEY UPDATE`
- `SHOW TABLES`, `SHOW COLUMNS`
- `EXPLAIN` 输出格式化

### 3.4 导入导出

```sql
-- 导出
SELECT * FROM table INTO OUTFILE '/path/file.csv'
  FIELDS TERMINATED BY ',' ENCLOSED BY '"';

-- 导入
LOAD DATA LOCAL INFILE '/path/file.csv'
  INTO TABLE table
  FIELDS TERMINATED BY ',';
```

## 四、架构设计建议

### 4.1 整体架构（Tauri 桌面应用）

```
┌─────────────────────────────────────────────────────────┐
│                   Tauri Window                           │
│  ┌─────────────────────────────────────────────────────┐│
│  │                   Vue3 Frontend                      ││
│  │  ┌─────────────┬─────────────┬─────────────────────┐ ││
│  │  │  Sidebar    │  SQL Editor │  Results Panel      │ ││
│  │  │ (Explorer)  │  (Monaco)   │  (Data Grid)        │ ││
│  │  └─────────────┴─────────────┴─────────────────────┘ ││
│  └─────────────────────────────────────────────────────┘│
├─────────────────────────────────────────────────────────┤
│                   Rust Backend (Tauri Core)              │
│  ┌─────────────────────────────────────────────────────┐│
│  │  Command Handler (IPC)                               ││
│  ├──────────────┬──────────────┬──────────────────────┤│
│  │  Connection  │  SQL Parser  │  Metadata Loader     ││
│  │  Manager     │  & Executor  │                      ││
│  └──────────────┴──────────────┴──────────────────────┘│
│  ┌──────────────┬──────────────┬──────────────────────┐│
│  │  MySQL       │  PostgreSQL  │  SQLite              ││
│  │  Driver      │  Driver      │  Driver              ││
│  └──────────────┴──────────────┴──────────────────────┘│
├─────────────────────────────────────────────────────────┤
│                   Local Storage                          │
│  ┌─────────────────────────────────────────────────────┐│
│  │  SQLite (connections.json, query_history, settings) ││
│  └─────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────┘
```

### 4.2 IPC 接口设计

#### 4.2.1 连接管理命令

```typescript
// 前端调用示例
await invoke('connect', { config: { host, port, database, user, password, type: 'mysql' } });
await invoke('disconnect', { connectionId });
await invoke('test_connection', { config });
```

#### 4.2.2 元数据加载命令

```typescript
await invoke('load_databases', { connectionId });
await invoke('load_tables', { connectionId, database });
await invoke('load_columns', { connectionId, database, table });
```

#### 4.2.3 SQL 执行命令

```typescript
await invoke('execute_sql', { connectionId, sql, timeout });
await invoke('execute_sql_stream', { connectionId, sql }); // 大量数据流式返回
```

### 4.3 Rust 后端核心模块

```rust
// src-tauri/src/commands/mod.rs

pub mod connection;
pub mod metadata;
pub mod query;
pub mod schema;

use crate::models::*;

#[tauri::command]
pub async fn connect(config: ConnectionConfig) -> Result<ConnectionId, String> {
    // 实现数据库连接
}

#[tauri::command]
pub async fn execute_sql(connection_id: &str, sql: &str) -> Result<QueryResult, String> {
    // 执行 SQL 查询
}
```

### 4.4 数据库驱动选择

| 数据库 | Rust 驱动库 | 说明 |
|-------|-------------|------|
| MySQL | `mysql` | 成熟稳定，支持连接池 |
| PostgreSQL | `postgres` / `tokio-postgres | 异步支持 |
| SQLite | `rusqlite` | 轻量级嵌入式 |

### 4.5 功能特性矩阵

| 功能模块 | MySQL | PostgreSQL | SQLite |
|---------|-------|------------|--------|
| 连接管理 | ✅ | ✅ | ✅ |
| 表结构浏览 | ✅ | ✅ | ✅ |
| 数据浏览/编辑 | ✅ | ✅ | ✅ |
| SQL 编辑器 | ✅ | ✅ | ✅ |
| 智能补全 | ✅ | ✅ | ✅ |
| 查询历史 | ✅ | ✅ | ✅ |
| Schema Diff | ✅ | ✅ | ✅ |
| 数据导出 | ✅ | ✅ | ✅ |

## 五、实施计划

### 第一阶段：项目初始化与基础设施
- [x] 初始化 Tauri + Vue3 项目
- [x] 配置项目结构
- [x] 实现主窗口布局（侧边栏+主内容区）

### 第二阶段：数据库连接管理
- [ ] 设计连接配置数据结构
- [ ] 实现连接管理 UI
- [ ] Rust 后端：实现 MySQL 连接器
- [ ] 实现连接池管理

### 第三阶段：Database Explorer
- [ ] 实现左侧数据库树形导航
- [ ] 元数据加载（表、视图、存储过程等）
- [ ] 表结构查看

### 第四阶段：SQL 编辑器
- [ ] 集成 SQL 编辑器组件（Monaco Editor）
- [ ] SQL 执行与结果展示
- [ ] 查询历史管理

### 第五阶段：数据管理
- [ ] 数据表格浏览与编辑
- [ ] 数据导入导出功能

### 第六阶段：扩展功能
- [ ] Schema Diff
- [ ] AI 助手集成

## 六、参考资源

- Tauri 官网: https://tauri.app/
- Vue3 文档: https://vuejs.org/
- Element Plus: https://element-plus.org/
- Rust MySQL 驱动: https://github.com/blackbeam/mysql_async
- Rust PostgreSQL 驱动: https://github.com/tokio-rs/tokio-postgres
- Monaco Editor: https://microsoft.github.io/monaco-editor/
