<template>
  <div class="database-explorer">
    <!-- 数据库选择器 -->
    <div class="explorer-header glass-effect">
      <div class="search-wrapper-alt">
        <el-input
          v-model="searchText"
          placeholder="搜索表/视图..."
          class="custom-search-small"
          clearable
        >
          <template #prefix>
            <el-icon><SearchIcon :size="14" /></el-icon>
          </template>
        </el-input>
      </div>

      <div class="header-top">
        <el-select 
          v-model="currentDatabase" 
          placeholder="选择数据库" 
          class="hero-select-alt"
          @change="handleDatabaseChange"
        >
          <el-option 
            v-for="db in databaseList" 
            :key="db" 
            :label="db" 
            :value="db" 
          />
        </el-select>
        
        <el-tooltip content="刷新结构" placement="top">
          <el-button class="refresh-btn" text @click="refreshStructure">
            <el-icon :class="{ 'rotate': isRefreshing }"><RefreshCWIcon :size="16" /></el-icon>
          </el-button>
        </el-tooltip>
      </div>
    </div>
    
    <div class="explorer-content">
      <el-tree
        v-if="hasData"
        :data="treeData"
        :props="treeProps"
        :filter-node-method="filterNode"
        node-key="label"
        ref="treeRef"
        highlight-current
        @node-click="handleNodeClick"
        @node-contextmenu="handleContextMenu"
        class="hero-tree"
      >
        <template #default="{ node, data }">
          <div class="tree-node" @dblclick.stop="handleNodeDblClick(data)">
            <el-icon :class="data.iconClass">
              <component :is="data.icon" :size="14" />
            </el-icon>
            <span class="node-label">{{ node.label }}</span>
            <span v-if="data.extra" class="node-extra">{{ data.extra }}</span>
          </div>
        </template>
      </el-tree>
      <div v-else-if="!isConnected" class="empty-explorer">
        <el-icon class="empty-icon"><UnplugIcon :size="48" /></el-icon>
        <p>未连接数据库</p>
      </div>
      <div v-else-if="isLoading" class="loading-explorer">
        <el-skeleton :rows="8" animated />
      </div>
      <div v-else class="empty-explorer">
        <el-icon class="empty-icon"><DatabaseIcon :size="48" /></el-icon>
        <p>暂无数据</p>
      </div>
    </div>
    
    <!-- 表结构详情面板 (HeroUI 风格) -->
    <el-drawer
      v-model="showDetail"
      direction="rtl"
      :size="400"
      class="hero-drawer"
      destroy-on-close
    >
      <template #header>
        <div class="drawer-header">
          <el-icon class="mr-2"><GridIcon :size="18" /></el-icon>
          <span class="drawer-title">{{ selectedTable }} 结构</span>
        </div>
      </template>
      
      <div class="detail-container">
        <el-table :data="tableColumns" size="small" class="hero-table">
          <el-table-column prop="name" label="列名" min-width="120" />
          <el-table-column prop="type" label="类型" width="100" />
          <el-table-column label="可空" width="60" align="center">
            <template #default="{ row }">
              <div :class="['bool-tag', row.nullable ? 'true' : 'false']"></div>
            </template>
          </el-table-column>
          <el-table-column prop="comment" label="注释" show-overflow-tooltip />
        </el-table>
      </div>
    </el-drawer>

    <!-- 右键菜单 (挂载到 body 以避免裁剪并统一处理点击) -->
    <Teleport to="body">
      <div 
        v-if="showContextMenu" 
        class="context-menu" 
        :style="contextMenuStyle"
        @click.stop
        @contextmenu.stop
      >
        <template v-if="contextMenuNode?.type === 'table' || contextMenuNode?.type === 'view'">
          <div class="context-menu-item" @click="menuQueryTable">
            <el-icon class="context-menu-item-icon"><PlayIcon :size="14" /></el-icon>
            <span>查询表数据</span>
          </div>
          <div class="context-menu-item" @click="menuEditTable">
            <el-icon class="context-menu-item-icon"><EditIcon :size="14" /></el-icon>
            <span>编辑表结构</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item" @click="menuExportContent">
            <el-icon class="context-menu-item-icon"><CopyIcon :size="14" /></el-icon>
            <span>复制数据 SQL (INSERT)</span>
          </div>
          <div class="context-menu-item" @click="menuExportStructure">
            <el-icon class="context-menu-item-icon"><ClipboardIcon :size="14" /></el-icon>
            <span>导出结构到剪贴板</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item" @click="menuExportTableToFile">
            <el-icon class="context-menu-item-icon"><FileDownIcon :size="14" /></el-icon>
            <span>导出表为 SQL 文件</span>
          </div>
        </template>
        <template v-else>
          <div class="context-menu-item" @click="refreshStructure">
            <el-icon class="context-menu-item-icon"><RefreshCWIcon :size="14" /></el-icon>
            <span>刷新结构</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item" @click="menuExportDatabaseToFile">
            <el-icon class="context-menu-item-icon"><FileDownIcon :size="14" /></el-icon>
            <span>导出全库为 SQL 文件</span>
          </div>
        </template>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { 
  Search as SearchIcon, 
  RefreshCw as RefreshCWIcon,
  Database as DatabaseIcon,
  Unplug as UnplugIcon,
  Grid as GridIcon,
  Eye as ViewIcon,
  Folder as FolderIcon,
  Play as PlayIcon,
  Edit as EditIcon,
  Copy as CopyIcon,
  Clipboard as ClipboardIcon,
  FileDown as FileDownIcon
} from 'lucide-vue-next'
import { useConnectionStore } from '@/stores/connection'
import type { ColumnInfo } from '@/types/database'
import { ElMessage } from 'element-plus'
import { copyToClipboard } from '@/utils/clipboard'
import { save } from '@tauri-apps/plugin-dialog'
import { writeTextFile } from '@tauri-apps/plugin-fs'

const store = useConnectionStore()
const searchText = ref('')
const treeRef = ref()
const selectedTable = ref('')
const tableColumns = ref<ColumnInfo[]>([])
const showDetail = ref(false)
const isRefreshing = ref(false)

// 右键菜单状态
const showContextMenu = ref(false)
const menuPosX = ref(0)
const menuPosY = ref(0)
const contextMenuNode = ref<any>(null)

const contextMenuStyle = computed(() => ({
  left: `${menuPosX.value}px`,
  top: `${menuPosY.value}px`
}))

// 计算属性
const currentDatabase = computed({
  get: () => store.currentDatabase,
  set: (val) => store.switchDatabase(val)
})

const databaseList = computed(() => store.databaseList)
const tableList = computed(() => store.tableList)
const viewList = computed(() => store.viewList)
const isLoading = computed(() => store.isLoading)
const isConnected = computed(() => {
  if (!store.activeConnectionId) return false
  return store.connectionStates.get(store.activeConnectionId)?.connected ?? false
})

const hasData = computed(() => {
  return isConnected.value && (tableList.value.length > 0 || viewList.value.length > 0)
})

const treeProps = {
  children: 'children',
  label: 'label'
}

const treeData = computed(() => {
  const tables = tableList.value.map(t => ({
    label: t.name,
    icon: GridIcon,
    iconClass: 'icon-table',
    type: 'table',
    extra: t.rowCount ? `${t.rowCount}` : '',
    data: t
  }))
  
  const views = viewList.value.map(v => ({
    label: v.name,
    icon: ViewIcon,
    iconClass: 'icon-view',
    type: 'view',
    data: v
  }))
  
  return [
    {
      label: '表格',
      icon: FolderIcon,
      iconClass: 'icon-folder',
      type: 'folder',
      children: tables
    },
    {
      label: '视图',
      icon: FolderIcon,
      iconClass: 'icon-folder',
      type: 'folder',
      children: views
    }
  ]
})

// 方法
async function refreshStructure() {
  if (!store.activeConnectionId || !store.currentDatabase) return
  isRefreshing.value = true
  try {
    await store.loadTablesAndViews(store.activeConnectionId, store.currentDatabase)
  } finally {
    isRefreshing.value = false
    closeContextMenu()
  }
}

async function handleDatabaseChange(database: string) {
  await store.switchDatabase(database)
  selectedTable.value = ''
  tableColumns.value = []
}

function handleNodeClick(data: any) {
  // 单击仅选中，同时确保关闭右键菜单
  console.log('点击节点:', data.label)
  closeContextMenu()
}

function handleContextMenu(event: MouseEvent, data: any) {
  event.preventDefault()
  event.stopPropagation()
  
  contextMenuNode.value = data
  menuPosX.value = event.clientX
  menuPosY.value = event.clientY
  showContextMenu.value = true
  
  // 使用 nextTick 在菜单显示后添加全局点击监听，避免当前点击导致菜单关闭
  nextTick(() => {
    window.addEventListener('click', closeContextMenu)
    window.addEventListener('contextmenu', closeContextMenu)
  })
}

function closeContextMenu() {
  showContextMenu.value = false
  window.removeEventListener('click', closeContextMenu)
  window.removeEventListener('contextmenu', closeContextMenu)
}

// 右键菜单功能实现
async function menuQueryTable(targetData?: any) {
  const data = targetData || contextMenuNode.value
  if (!data) return
  closeContextMenu()
  
  const tableName = data.label
  const tabType = data.type as 'table' | 'view'
  
  const tab = store.openTab(tableName, tabType)
  const sql = `SELECT * FROM \`${tableName}\` LIMIT ${tab.pageSize}`
  store.activeSql = sql
  
  try {
    const [result, totalRows] = await Promise.all([
      store.executeQuery(sql),
      store.getTableRowCount(tableName)
    ])
    store.updateTabResult(tab.id, result, totalRows)
  } catch (error) {
    console.error('查询失败:', error)
  }
}

async function menuEditTable() {
  const data = contextMenuNode.value
  if (!data) return
  closeContextMenu()
  
  selectedTable.value = data.label
  try {
    tableColumns.value = await store.loadTableColumns(data.label)
    showDetail.value = true
  } catch (error) {
    console.error('加载表结构失败:', error)
  }
}

async function menuExportStructure() {
  const data = contextMenuNode.value
  if (!data) return
  closeContextMenu()
  
  try {
    const columns = await store.loadTableColumns(data.label)
    const sql = `CREATE TABLE \`${data.label}\` (\n` + 
      columns.map(c => `  \`${c.name || 'unknown_column'}\` ${c.type || 'TEXT'}${c.nullable ? '' : ' NOT NULL'}${c.comment ? ` COMMENT '${c.comment.replace(/'/g, "''")}'` : ''}`).join(',\n') +
      '\n);'
    
    await copyToClipboard(sql)
    ElMessage.success('表结构 SQL 已复制到剪贴板')
  } catch (error: any) {
    console.error('导出结构失败:', error)
    const errorMsg = error?.message || error?.toString() || '未知错误'
    ElMessage.error(`导出结构失败: ${errorMsg}`)
  }
}

async function menuExportContent() {
  const data = contextMenuNode.value
  if (!data) return
  closeContextMenu()
  
  try {
    const result = await store.executeQuery(`SELECT * FROM \`${data.label}\` LIMIT 100`)
    if (result.rows.length === 0) {
      ElMessage.warning('表中无数据可导出')
      return
    }
    
    const columnsList = result.columns.map(c => `\`${c}\``).join(', ')
    const sqls = result.rows.map(row => {
      const values = row.map((v: any) => {
        if (v === null || v === undefined) return 'NULL'
        if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
        if (typeof v === 'boolean') return v ? '1' : '0'
        return v
      }).join(', ')
      return `INSERT INTO \`${data.label}\` (${columnsList}) VALUES (${values});`
    }).join('\n')
    
    await copyToClipboard(sqls)
    ElMessage.success(`已复制 ${result.rows.length} 条数据 SQL 到剪贴板`)
  } catch (error: any) {
    console.error('导出数据失败:', error)
    const errorMsg = error?.message || error?.toString() || '数据处理错误'
    ElMessage.error(`导出数据失败: ${errorMsg}`)
  }
}

// 导出为 SQL 文件
async function generateTableSql(tableName: string) {
  if (!store.activeConnectionId || !store.currentDatabase) return ''

  // 1. 结构
  const columns = await store.loadTableColumns(tableName)
  let sql = `-- Table: ${tableName}\n`
  sql += `DROP TABLE IF EXISTS \`${tableName}\`;\n`
  sql += `CREATE TABLE \`${tableName}\` (\n` + 
    columns.map(c => `  \`${c.name || 'unknown'}\` ${c.type || 'TEXT'}${c.nullable ? '' : ' NOT NULL'}${c.comment ? ` COMMENT '${c.comment.replace(/'/g, "''")}'` : ''}`).join(',\n') +
    '\n);\n\n'

  // 2. 数据 - 静默导出，不通过 store.executeQuery 触发 UI 更新
  try {
    const result = await (window as any).__TAURI_INTERNALS__.invoke('execute_sql', {
      connectionId: store.activeConnectionId,
      sql: `SELECT * FROM \`${tableName}\``,
      database: store.currentDatabase
    }) as any

    if (result.rows && result.rows.length > 0) {
      const columnsList = result.columns.map((c: string) => `\`${c}\``).join(', ')
      const insertHeader = `INSERT INTO \`${tableName}\` (${columnsList}) VALUES `
      
      // 分批次生成，防止单条过长，这里简单处理为每行一条或合并（MySQL 推荐合并）
      const valuesPart = result.rows.map((row: any[]) => {
        const values = row.map((v: any) => {
          if (v === null || v === undefined) return 'NULL'
          if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
          if (typeof v === 'boolean') return v ? '1' : '0'
          return v
        }).join(', ')
        return `(${values})`
      }).join(',\n')
      
      sql += insertHeader + valuesPart + ';\n\n'
    }
  } catch (err) {
    console.error(`导出表 ${tableName} 数据时出错:`, err)
    sql += `-- Error exporting data for ${tableName}: ${err}\n\n`
  }
  return sql
}

async function menuExportTableToFile() {
  const data = contextMenuNode.value
  if (!data || !data.label) return
  closeContextMenu()

  try {
    const filePath = await save({
      title: '导出表为 SQL 文件',
      defaultPath: `${data.label}.sql`,
      filters: [{ name: 'SQL File', extensions: ['sql'] }]
    })

    if (!filePath) return

    ElMessage.info('正在生成 SQL (静默导出)...')
    const sql = await generateTableSql(data.label)
    await writeTextFile(filePath, sql)
    ElMessage.success(`表 ${data.label} 已成功导出到: ${filePath}`)
  } catch (error: any) {
    console.error('导出失败:', error)
    ElMessage.error(`导出失败: ${error.message || error}`)
  }
}

async function menuExportDatabaseToFile() {
  closeContextMenu()
  if (!store.currentDatabase) {
    ElMessage.warning('请先选择一个数据库')
    return
  }

  try {
    const filePath = await save({
      title: '导出库为 SQL 文件',
      defaultPath: `${store.currentDatabase}_dump.sql`,
      filters: [{ name: 'SQL File', extensions: ['sql'] }]
    })

    if (!filePath) return

    ElMessage.info('正在生成全库 SQL (静默导出)，这可能需要一些时间...')
    
    let fullSql = `-- Database Dump: ${store.currentDatabase}\n`
    fullSql += `-- Generated at: ${new Date().toLocaleString()}\n\n`
    fullSql += `CREATE DATABASE IF NOT EXISTS \`${store.currentDatabase}\`;\n`
    fullSql += `USE \`${store.currentDatabase}\`;\n\n`

    for (const table of tableList.value) {
      fullSql += await generateTableSql(table.name)
    }

    await writeTextFile(filePath, fullSql)
    ElMessage.success(`数据库 ${store.currentDatabase} 已成功导出到: ${filePath}`)
  } catch (error: any) {
    console.error('导出全库失败:', error)
    ElMessage.error(`导出全库失败: ${error.message || error}`)
  }
}

// 移除全局监听，使用 v-click-outside 即可
onMounted(() => {
})

onUnmounted(() => {
  window.removeEventListener('click', closeContextMenu)
  window.removeEventListener('contextmenu', closeContextMenu)
})

async function handleNodeDblClick(data: any) {
  console.log('双击节点:', data)
  
  // 仅处理表和视图 - 双击执行查询
  if (data.type === 'table' || data.type === 'view') {
    menuQueryTable(data)
  }
}

function filterNode(value: string, data: any) {
  if (!value) return true
  return data.label?.toLowerCase().includes(value.toLowerCase())
}

watch(searchText, (val) => {
  treeRef.value?.filter(val)
})

// 监听活跃连接变化，自动加载对应数据库的表信息
watch(() => store.activeConnectionId, async (newId) => {
  if (newId) {
    const state = store.connectionStates.get(newId)
    if (state?.connected) {
      // 切换连接时，先清空当前选中的数据库，确保 loadDatabaseList 能正确选中新连接的默认库
      store.currentDatabase = ''
      await store.loadDatabaseList(newId)
    }
  } else {
    // 处理连接断开的情况
    selectedTable.value = ''
    tableColumns.value = []
    store.currentDatabase = ''
  }
}, { immediate: true })

// 监听查询历史，如果是 DML 语句执行成功，自动刷新结构
watch(() => store.queryHistory[0], (latest) => {
  if (latest && latest.success) {
    const sql = latest.sql.toUpperCase()
    if (sql.includes('CREATE') || sql.includes('DROP') || sql.includes('ALTER') || sql.includes('RENAME')) {
      refreshStructure()
    }
  }
})
</script>

<style scoped>
.database-explorer {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: transparent;
}

.explorer-header {
  padding: 16px;
  background-color: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.header-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hero-select-alt :deep(.el-input__wrapper) {
  background-color: var(--bg-primary);
  border-radius: var(--radius-medium);
  box-shadow: none;
  border: 1px solid var(--border-color);
}

.refresh-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-small);
  color: var(--text-secondary);
}

.refresh-btn:hover {
  background-color: var(--bg-tertiary);
  color: var(--color-primary);
}

.rotate {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.custom-search-small :deep(.el-input__wrapper) {
  background-color: var(--bg-primary);
  border-radius: var(--radius-small);
  box-shadow: none;
  border: 1px solid var(--border-color);
  padding: 2px 8px;
}

.explorer-content {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.hero-tree {
  background: transparent;
}

.hero-tree :deep(.el-tree-node__content) {
  height: 36px;
  border-radius: var(--radius-small);
  margin-bottom: 2px;
  transition: var(--transition-fast);
}

.hero-tree :deep(.el-tree-node__content:hover) {
  background-color: var(--bg-secondary);
}

.hero-tree :deep(.el-tree-node.is-current > .el-tree-node__content) {
  background-color: rgba(0, 111, 238, 0.1);
  color: var(--color-primary);
  font-weight: 600;
}

.tree-node {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  width: 100%;
  padding-right: 8px;
  overflow: visible;
}

.node-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-extra {
  display: inline-flex;
  align-items: center;
  font-size: 10px;
  color: var(--text-tertiary);
  background-color: var(--bg-secondary);
  padding: 2px 8px;
  border-radius: 8px;
  min-width: fit-content;
  text-align: center;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}

.icon-table { color: var(--color-primary); }
.icon-view { color: var(--color-success); }
.icon-folder { color: var(--text-secondary); }

.empty-explorer, .loading-explorer {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-tertiary);
  gap: 12px;
}

.empty-icon { opacity: 0.2; }

/* Drawer & Table */
.hero-drawer :deep(.el-drawer__header) {
  margin-bottom: 0;
  padding: 20px;
  border-bottom: 1px solid var(--border-color);
}

.drawer-header {
  display: flex;
  align-items: center;
  font-weight: 600;
  color: var(--text-primary);
}

.detail-container {
  padding: 16px;
  height: 100%;
}

.bool-tag {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin: 0 auto;
}

.bool-tag.true { background-color: var(--color-success); }
.bool-tag.false { background-color: var(--text-tertiary); opacity: 0.3; }

.mr-2 { margin-right: 8px; }
</style>
