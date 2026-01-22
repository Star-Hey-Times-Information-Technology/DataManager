export type AiProvider = 'minimax' | 'dashscope' | 'ernie' | 'chatglm' | 'openai' | 'custom'

export interface AiMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
  sqlCode?: string
  isStreaming?: boolean
}

export interface AiConversation {
  id: string
  title: string
  messages: AiMessage[]
  createdAt: number
  updatedAt: number
  databaseContext?: string
}

export interface AiSettings {
  provider: AiProvider
  apiKey: string
  model: string
  endpoint?: string
  temperature: number
  maxTokens: number
  enableStreaming: boolean
  autoInjectSchema: boolean
}

export interface AiConfig {
  settings: AiSettings
  conversations: AiConversation[]
  activeConversationId: string | null
}

export interface DatabaseSchemaContext {
  database: string
  tables: TableSchema[]
}

export interface TableSchema {
  name: string
  comment?: string
  columns: ColumnSchema[]
}

export interface ColumnSchema {
  name: string
  type: string
  nullable: boolean
  primaryKey: boolean
  defaultValue?: string
  comment?: string
}
