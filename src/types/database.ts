export type DatabaseType = 'mysql' | 'postgresql' | 'sqlite'

export interface ConnectionConfig {
  id?: string
  name: string
  type: DatabaseType
  host: string
  port: number
  database: string
  username: string
  password?: string
  ssl?: boolean
  ssh?: SSHConfig
}

export interface SSHConfig {
  host: string
  port: number
  username: string
  privateKey?: string
  password?: string
}

export interface ConnectionState {
  id: string
  connected: boolean
  lastConnected?: Date
  error?: string
}

export interface DatabaseInfo {
  name: string
  tables: TableInfo[]
  views: ViewInfo[]
  procedures: ProcedureInfo[]
}

export interface TableInfo {
  name: string
  comment?: string
  rowCount?: number
  columns?: ColumnInfo[]
  indexes?: IndexInfo[]
  primaryKey?: string[]
  createStatement?: string
}

export interface ColumnInfo {
  name: string
  type: string
  nullable: boolean
  defaultValue?: string
  comment?: string
  extra?: string
  isPrimary?: boolean
}

export interface IndexInfo {
  name: string
  columnName: string
  unique: boolean
  indexType: string
}

export interface ViewInfo {
  name: string
  definition?: string
}

export interface ProcedureInfo {
  name: string
  definition: string
}

export interface QueryResult {
  columns: string[]
  rows: any[]
  rowCount: number
  executionTime: number
  affectedRows?: number
}

export interface QueryHistory {
  id: string
  connectionId: string
  sql: string
  executedAt: Date
  duration: number
  success: boolean
}

export interface SystemErrorLog {
  id: string
  message: string
  sql?: string
  timestamp: Date
  connectionName?: string
}

/**
 * 查询标签页
 */
export interface QueryTab {
  id: string
  title: string          // 显示的标题，如表名
  tableName: string      // 关联的表名
  databaseName?: string  // 所属数据库名
  sql: string            // 执行的 SQL
  result: QueryResult | null  // 查询结果
  type: 'table' | 'view' | 'query'  // 标签类型
  createdAt: Date
  // 分页相关
  pageSize: number       // 每页条数
  currentPage: number    // 当前页码（从 1 开始）
  totalRows?: number     // 总行数
  // 排序相关
  sortProp?: string      // 排序字段
  sortOrder?: 'ascending' | 'descending' | null // 排序方向
}
