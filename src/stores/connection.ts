import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import type { ConnectionConfig, ConnectionState, DatabaseInfo, QueryResult, QueryHistory, TableInfo, ColumnInfo, ViewInfo, QueryTab, SystemErrorLog } from '@/types/database'
import { saveToStore, loadFromStore } from '@/utils/storage'

export const useConnectionStore = defineStore('connection', () => {
  // ============================================================================
  // 状态
  // ============================================================================

  const connections = ref<ConnectionConfig[]>([])
  const connectionStates = ref<Map<string, ConnectionState>>(new Map())
  const activeConnectionId = ref<string | null>(null)
  const databases = ref<Map<string, DatabaseInfo>>(new Map())
  const queryHistory = ref<QueryHistory[]>([])
  const currentResult = ref<QueryResult | null>(null)
  const isExecuting = ref(false)
  const executionError = ref<string | null>(null)
  const errorLogs = ref<SystemErrorLog[]>([])
  const hasUnreadErrors = ref(false)

  // 当前选中的数据库
  const currentDatabase = ref<string>('')
  // 数据库列表（从服务器加载的）
  const databaseList = ref<string[]>([])
  // 当前数据库的表列表
  const tableList = ref<TableInfo[]>([])
  // 当前数据库的视图列表
  const viewList = ref<ViewInfo[]>([])
  // 加载状态
  const isLoading = ref(false)
  // 当前编辑器中的 SQL
  const activeSql = ref('SELECT * FROM ')
  // 是否已初始化（从本地加载）
  const isInitialized = ref(false)

  // ============================================================================
  // 标签页管理
  // ============================================================================
  const openedTabs = ref<QueryTab[]>([])
  const activeTabId = ref<string | null>(null)

  // ============================================================================
  // 计算属性
  // ============================================================================

  const connectedConnections = computed(() => {
    return Array.from(connectionStates.value.values()).filter(s => s.connected)
  })

  const activeConnection = computed(() => {
    if (!activeConnectionId.value) return null
    return connections.value.find(c => c.id === activeConnectionId.value)
  })

  // ============================================================================
  // 本地存储
  // ============================================================================

  /**
   * 从本地存储加载保存的连接配置
   */
  async function loadSavedConnections() {
    if (isInitialized.value) return

    try {
      // 加载连接配置
      const savedConnections = await loadFromStore<ConnectionConfig[]>('connections')
      if (savedConnections && Array.isArray(savedConnections)) {
        connections.value = savedConnections
      }

      // 加载查询历史（恢复 Date 对象）
      const savedHistory = await loadFromStore<QueryHistory[]>('queryHistory')
      if (savedHistory && Array.isArray(savedHistory)) {
        queryHistory.value = savedHistory.map(h => ({
          ...h,
          executedAt: new Date(h.executedAt)
        }))
      }

      isInitialized.value = true
      console.log('已从本地加载连接配置:', connections.value.length, '个连接')

      // 加载错误日志
      const savedErrorLogs = await loadFromStore<any[]>('errorLogs')
      if (savedErrorLogs && Array.isArray(savedErrorLogs)) {
        errorLogs.value = savedErrorLogs.map(log => ({
          ...log,
          timestamp: new Date(log.timestamp)
        }))
      }

      // 加载未读状态，如果没有保存过则默认为 false
      const savedHasUnread = await loadFromStore<boolean>('hasUnreadErrors')
      hasUnreadErrors.value = savedHasUnread ?? false

      // 如果加载的状态是 true 但现在没有错误日志，强制设为 false
      if (hasUnreadErrors.value && errorLogs.value.length === 0) {
        hasUnreadErrors.value = false
      }

      // 确保状态被保存
      await saveHasUnreadErrors()

      // 加载打开的标签页
      const savedTabs = await loadFromStore<QueryTab[]>('openedTabs')
      if (savedTabs && Array.isArray(savedTabs)) {
        openedTabs.value = savedTabs.map(t => ({
          ...t,
          result: null, // 确保 result 为 null
          createdAt: new Date(t.createdAt)
        }))

        // 加载当前激活的标签页
        const savedActiveTabId = await loadFromStore<string>('activeTabId')
        if (savedActiveTabId && openedTabs.value.find(t => t.id === savedActiveTabId)) {
          activeTabId.value = savedActiveTabId
        } else if (openedTabs.value.length > 0) {
          activeTabId.value = openedTabs.value[0].id
        }

        console.log('已恢复标签页:', openedTabs.value.length, '个')
      }
    } catch (error) {
      console.error('加载本地存储失败:', error)
    }
  }

  /**
   * 保存连接配置到本地
   */
  async function saveConnections() {
    try {
      await saveToStore('connections', connections.value)
    } catch (error) {
      console.error('保存连接配置失败:', error)
    }
  }

  /**
   * 保存查询历史到本地
   */
  async function saveQueryHistory() {
    try {
      await saveToStore('queryHistory', queryHistory.value)
    } catch (error) {
      console.error('保存查询历史失败:', error)
    }
  }

  /**
   * 保存错误日志到本地
   */
  async function saveErrorLogs() {
    try {
      await saveToStore('errorLogs', errorLogs.value)
    } catch (error) {
      console.error('保存错误日志失败:', error)
    }
  }

  /**
   * 保存打开的标签页到本地
   */
  async function saveOpenedTabs() {
    try {
      // 只保存必要的元数据，不保存 result（太大）
      const tabsToSave = openedTabs.value.map(tab => ({
        ...tab,
        result: null, // 不保存查询结果
        totalRows: undefined // 重置总行数
      }))
      await saveToStore('openedTabs', tabsToSave)
      // 同时保存当前激活的 Tab ID
      await saveToStore('activeTabId', activeTabId.value)
    } catch (error) {
      console.error('保存标签页失败:', error)
    }
  }

  // ============================================================================
  // 连接管理
  // ============================================================================

  function addConnection(config: ConnectionConfig) {
    const id = crypto.randomUUID()
    connections.value.push({ ...config, id })
    // 保存到本地存储
    saveConnections()
    return id
  }

  function updateConnection(id: string, config: Partial<ConnectionConfig>) {
    const index = connections.value.findIndex(c => c.id === id)
    if (index !== -1) {
      connections.value[index] = { ...connections.value[index], ...config }
      // 保存到本地存储
      saveConnections()
    }
  }

  function removeConnection(id: string) {
    connections.value = connections.value.filter(c => c.id !== id)
    connectionStates.value.delete(id)
    databases.value.delete(id)
    // 保存到本地存储
    saveConnections()
  }

  function getConnection(id: string) {
    return connections.value.find(c => c.id === id)
  }

  function setConnectionState(id: string, state: Partial<ConnectionState>) {
    const current = connectionStates.value.get(id) || { id, connected: false }
    connectionStates.value.set(id, { ...current, ...state })
  }

  function setActiveConnection(id: string | null) {
    if (activeConnectionId.value !== id) {
      activeConnectionId.value = id
      // 切换连接时，重置当前数据库和表列表，避免显示上一个连接的数据
      currentDatabase.value = ''
      tableList.value = []
      viewList.value = []
      currentResult.value = null
      databaseList.value = [] // 数据库列表也应该重置，等待 loadDatabaseList 重新填充
      activeTabId.value = null // 可选：是否要关闭所有标签？或者保持打开但显示断开？这里暂时不强制关闭所有标签，但取消激活
    }
  }

  /**
   * 添加错误日志
   */
  function addErrorLog(message: string, sql?: string) {
    const connection = activeConnection.value
    errorLogs.value.unshift({
      id: crypto.randomUUID(),
      message,
      sql,
      timestamp: new Date(),
      connectionName: connection?.name
    })

    hasUnreadErrors.value = true

    // 最多保留 100 条
    if (errorLogs.value.length > 100) {
      errorLogs.value.pop()
    }

    // 保存到本地
    saveErrorLogs()
    saveHasUnreadErrors()
  }

  function markErrorsAsRead() {
    hasUnreadErrors.value = false
    saveHasUnreadErrors()
  }

  async function saveHasUnreadErrors() {
    try {
      await saveToStore('hasUnreadErrors', hasUnreadErrors.value)
    } catch (error) {
      console.error('保存未读状态失败:', error)
    }
  }

  function clearErrorLogs() {
    errorLogs.value = []
    hasUnreadErrors.value = false
    saveErrorLogs()
    saveHasUnreadErrors()
  }

  // ============================================================================
  // 数据库操作
  // ============================================================================

  /**
   * 连接到数据库
   */
  async function connectToDatabase(config: ConnectionConfig): Promise<string> {
    try {
      isLoading.value = true
      const connectionId = await invoke<string>('connect', { config })

      // 更新连接状态
      setConnectionState(connectionId, { connected: true, lastConnected: new Date() })

      // 加载数据库列表
      await loadDatabaseList(connectionId)

      return connectionId
    } catch (error: any) {
      const errorMsg = error.toString()
      setConnectionState(config.id!, { connected: false, error: errorMsg })
      addErrorLog(`连接数据库失败: ${errorMsg}`)
      throw error
    } finally {
      isLoading.value = false
    }
  }

  /**
   * 断开数据库连接
   */
  async function disconnectFromDatabase(connectionId: string): Promise<void> {
    try {
      await invoke('disconnect', { connectionId })
      setConnectionState(connectionId, { connected: false })

      // 清理相关数据
      databaseList.value = []
      tableList.value = []
      viewList.value = []
      currentDatabase.value = ''
    } catch (error: any) {
      console.error('断开连接失败:', error)
      throw error
    }
  }

  /**
   * 加载数据库列表
   */
  async function loadDatabaseList(connectionId: string): Promise<void> {
    try {
      isLoading.value = true
      const list = await invoke<string[]>('load_databases', { connectionId })
      databaseList.value = list

      // 如果当前选中的数据库不在新的列表中（说明是旧连接的数据），清除它
      if (currentDatabase.value && !list.includes(currentDatabase.value)) {
        currentDatabase.value = ''
      }

      // 如果有数据库，且当前未选中（或已被清除），默认选中第一个
      if (list.length > 0 && !currentDatabase.value) {
        currentDatabase.value = list[0]
        await loadTablesAndViews(connectionId, list[0])
      }
    } catch (error: any) {
      const errorMsg = error.toString()
      console.error('加载数据库列表失败:', error)
      addErrorLog(`加载数据库列表失败: ${errorMsg}`)
      throw error
    } finally {
      isLoading.value = false
    }
  }

  /**
   * 切换当前数据库
   */
  async function switchDatabase(database: string): Promise<void> {
    if (!activeConnectionId.value) return

    currentDatabase.value = database
    await loadTablesAndViews(activeConnectionId.value, database)
  }

  /**
   * 加载表和视图列表
   */
  async function loadTablesAndViews(connectionId: string, database: string): Promise<void> {
    try {
      isLoading.value = true

      const [tables, views] = await Promise.all([
        invoke<TableInfo[]>('load_tables', { connectionId, database }),
        invoke<ViewInfo[]>('load_views', { connectionId, database })
      ])

      tableList.value = tables
      viewList.value = views

      // 更新 databases Map
      databases.value.set(connectionId, {
        name: database,
        tables: tables as any,
        views: views as any,
        procedures: []
      })
    } catch (error: any) {
      const errorMsg = error.toString()
      console.error('加载表和视图失败:', error)
      addErrorLog(`加载表和视图失败: ${errorMsg}`)
      throw error
    } finally {
      isLoading.value = false
    }
  }

  /**
   * 加载表的列信息
   */
  async function loadTableColumns(table: string): Promise<ColumnInfo[]> {
    if (!activeConnectionId.value || !currentDatabase.value) return []

    try {
      const columns = await invoke<ColumnInfo[]>('load_columns', {
        connectionId: activeConnectionId.value,
        database: currentDatabase.value,
        table
      })
      return columns
    } catch (error: any) {
      const errorMsg = error.toString()
      console.error('加载列信息失败:', error)
      addErrorLog(`加载列信息失败 [表: ${table}]: ${errorMsg}`)
      throw error
    }
  }

  // ============================================================================
  // 标签页管理
  // ============================================================================

  // 默认每页条数
  const DEFAULT_PAGE_SIZE = 100

  /**
   * 打开一个表/视图的查询标签
   */
  function openTab(tableName: string, type: 'table' | 'view' = 'table', pageSize: number = DEFAULT_PAGE_SIZE) {
    // 检查是否已经有相同的标签
    const existingTab = openedTabs.value.find(t => t.tableName === tableName && t.type === type)
    if (existingTab) {
      activeTabId.value = existingTab.id
      currentResult.value = existingTab.result
      return existingTab
    }

    // 创建新标签
    const newTab: QueryTab = {
      id: crypto.randomUUID(),
      title: tableName,
      tableName,
      databaseName: currentDatabase.value,
      sql: `SELECT * FROM \`${tableName}\` LIMIT ${pageSize}`,
      result: null,
      type,
      createdAt: new Date(),
      pageSize,
      currentPage: 1,
      totalRows: undefined,
      sortProp: undefined,
      sortOrder: null
    }

    openedTabs.value.push(newTab)
    activeTabId.value = newTab.id
    saveOpenedTabs()
    return newTab
  }

  /**
   * 关闭标签页
   */
  function closeTab(tabId: string) {
    const index = openedTabs.value.findIndex(t => t.id === tabId)
    if (index === -1) return

    openedTabs.value.splice(index, 1)

    // 如果关闭的是当前激活的标签，切换到相邻的标签
    if (activeTabId.value === tabId) {
      if (openedTabs.value.length > 0) {
        const newIndex = Math.min(index, openedTabs.value.length - 1)
        const newActiveTab = openedTabs.value[newIndex]
        activeTabId.value = newActiveTab.id
        currentResult.value = newActiveTab.result
      } else {
        activeTabId.value = null
        currentResult.value = null
      }
    }
  }

  /**
   * 切换到指定标签页
   */
  function switchTab(tabId: string) {
    const tab = openedTabs.value.find(t => t.id === tabId)
    if (tab) {
      activeTabId.value = tabId
      currentResult.value = tab.result
      saveOpenedTabs()
    }
  }

  /**
   * 关闭所有标签页
   */
  function closeAllTabs() {
    openedTabs.value = []
    activeTabId.value = null
    currentResult.value = null
    saveOpenedTabs()
  }

  /**
   * 更新标签页的查询结果
   */
  function updateTabResult(tabId: string, result: QueryResult, totalRows?: number) {
    const tab = openedTabs.value.find(t => t.id === tabId)
    if (tab) {
      tab.result = result
      if (totalRows !== undefined) {
        tab.totalRows = totalRows
      }
    }
  }

  /**
   * 更新标签页的分页信息
   */
  function updateTabPagination(tabId: string, pageSize: number, currentPage: number) {
    const tab = openedTabs.value.find(t => t.id === tabId)
    if (tab) {
      tab.pageSize = pageSize
      tab.currentPage = currentPage
    }
  }

  /**
   * 执行分页查询
   */
  async function executePagedQuery(
    tabId: string,
    page: number,
    pageSize: number,
    sortProp?: string | null,
    sortOrder?: 'ascending' | 'descending' | null
  ): Promise<QueryResult> {
    console.log('[executePagedQuery] 开始执行, tabId:', tabId, 'page:', page, 'pageSize:', pageSize, 'sort:', sortProp, sortOrder)

    const tab = openedTabs.value.find(t => t.id === tabId)
    if (!tab) {
      console.error('[executePagedQuery] 标签页不存在:', tabId)
      throw new Error('标签页不存在')
    }

    // 检查连接状态
    if (!activeConnectionId.value) {
      console.error('[executePagedQuery] 未连接数据库')
      throw new Error('未连接数据库')
    }

    if (!currentDatabase.value) {
      console.error('[executePagedQuery] 未选择数据库')
      throw new Error('未选择数据库')
    }

    const offset = (page - 1) * pageSize

    // 构建排序 SQL
    let orderBy = ''
    if (sortProp && sortOrder) {
      const direction = sortOrder === 'ascending' ? 'ASC' : 'DESC'
      orderBy = ` ORDER BY \`${sortProp}\` ${direction}`
    }

    const sql = `SELECT * FROM \`${tab.tableName}\`${orderBy} LIMIT ${pageSize} OFFSET ${offset}`
    console.log('[executePagedQuery] 生成的 SQL:', sql)

    try {
      // 执行查询
      const result = await executeQuery(sql)
      console.log('[executePagedQuery] 查询成功, 返回行数:', result.rowCount)

      // 更新标签页
      tab.sql = sql
      tab.pageSize = pageSize
      tab.currentPage = page
      tab.sortProp = sortProp || undefined
      tab.sortOrder = sortOrder
      tab.result = result
      currentResult.value = result

      return result
    } catch (error: any) {
      const errorMsg = error.toString()
      console.error('[executePagedQuery] 查询失败:', error)
      addErrorLog(`分页查询失败: ${errorMsg}`, sql)
      throw error
    }
  }

  /**
   * 获取表的总行数
   */
  async function getTableRowCount(tableName: string): Promise<number> {
    if (!activeConnectionId.value || !currentDatabase.value) return 0

    try {
      const result = await invoke<any>('execute_sql', {
        connectionId: activeConnectionId.value,
        sql: `SELECT COUNT(*) as count FROM \`${tableName}\``,
        database: currentDatabase.value
      })

      // 从结果中提取 count 值
      if (result.rows && result.rows[0] && result.rows[0][0] !== undefined) {
        return Number(result.rows[0][0])
      }
      return 0
    } catch (error: any) {
      const errorMsg = error.toString()
      console.error('获取表行数失败:', error)
      addErrorLog(`获取表行数失败 [表: ${tableName}]: ${errorMsg}`)
      return 0
    }
  }

  // ============================================================================
  // 查询历史
  // ============================================================================

  function addQueryHistory(history: Omit<QueryHistory, 'id' | 'executedAt'>) {
    queryHistory.value.unshift({
      ...history,
      id: crypto.randomUUID(),
      executedAt: new Date()
    })
    if (queryHistory.value.length > 100) {
      queryHistory.value.pop()
    }
    // 保存到本地存储
    saveQueryHistory()
  }

  /**
   * 执行 SQL 查询
   */
  async function executeQuery(sql: string, database?: string): Promise<QueryResult> {
    const db = database || currentDatabase.value
    if (!activeConnectionId.value) throw new Error('未连接数据库')
    if (!db) throw new Error('未选择数据库')

    try {
      isExecuting.value = true
      executionError.value = null

      const result = await invoke<any>('execute_sql', {
        connectionId: activeConnectionId.value,
        sql,
        database: db
      })

      currentResult.value = result

      addQueryHistory({
        connectionId: activeConnectionId.value,
        sql,
        duration: result.executionTime,
        success: true
      })

      return result
    } catch (error: any) {
      const errorMsg = error.toString()
      executionError.value = errorMsg

      addQueryHistory({
        connectionId: activeConnectionId.value!,
        sql,
        duration: 0,
        success: false
      })

      addErrorLog(`执行 SQL 失败: ${errorMsg}`, sql)
      throw error
    } finally {
      isExecuting.value = false
    }
  }

  // ============================================================================
  // 导出
  // ============================================================================

  return {
    // 状态
    connections,
    connectionStates,
    activeConnectionId,
    databases,
    queryHistory,
    currentResult,
    currentDatabase,
    databaseList,
    tableList,
    viewList,
    isLoading,
    isInitialized,

    // 计算属性
    connectedConnections,
    activeConnection,

    // 本地存储
    loadSavedConnections,

    // 连接管理
    addConnection,
    updateConnection,
    removeConnection,
    getConnection,
    setConnectionState,
    setActiveConnection,

    // 数据库操作
    connectToDatabase,
    disconnectFromDatabase,
    loadDatabaseList,
    switchDatabase,
    loadTablesAndViews,
    loadTableColumns,

    // SQL 联动
    activeSql,

    // 查询历史
    addQueryHistory,
    executeQuery,
    isExecuting,
    executionError,
    errorLogs,
    hasUnreadErrors,
    addErrorLog,
    markErrorsAsRead,
    clearErrorLogs,

    // 标签页管理
    openedTabs,
    activeTabId,
    openTab,
    closeTab,
    switchTab,
    closeAllTabs,
    updateTabResult,
    updateTabPagination,
    executePagedQuery,
    getTableRowCount
  }
})

