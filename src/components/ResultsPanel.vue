<template>
  <div 
    class="results-panel glass-effect"
    v-loading="isLoading"
    element-loading-text="正在处理数据..."
    element-loading-background="rgba(var(--bg-primary-rgb), 0.7)"
  >
    <div class="results-container" v-if="result">
      <div class="result-info">
        <!-- 1. 左侧操作区：查找与统计 -->
        <div class="toolbar-section left">
          <div class="search-box">
            <el-input
              v-model="searchQuery"
              placeholder="搜索当前页..."
              size="small"
              clearable
              class="search-input"
              :class="{ 'is-focus': isSearchFocused }"
              @focus="isSearchFocused = true"
              @blur="isSearchFocused = false"
            >
              <template #prefix>
                <el-icon><SearchIcon :size="14" /></el-icon>
              </template>
            </el-input>
          </div>

          <el-divider direction="vertical" class="section-divider" />

          <!-- 统计信息 -->
          <div class="stats-group">
            <el-tag v-if="result.affectedRows" border class="status-tag success" size="small">
              <el-icon class="mr-1"><ActivityIcon :size="12" /></el-icon>
              影响 {{ result.affectedRows }} 行
            </el-tag>
            
            <div class="stat-item" title="查询用时">
              <el-icon class="mr-1"><TimerIcon :size="14" /></el-icon>
              <span>{{ result.executionTime }}ms</span>
            </div>
            
            <div class="stat-item" title="数据范围">
              <el-icon class="mr-1"><ListIcon :size="14" /></el-icon>
              <span v-if="activeTab?.totalRows !== undefined">
                {{ displayRange }} <span class="dim">/</span> {{ activeTab.totalRows.toLocaleString() }}
              </span>
              <span v-else>{{ result.rowCount }} 行</span>
            </div>
          </div>

          <el-divider direction="vertical" class="section-divider" v-if="activeTab?.totalRows !== undefined" />

          <!-- 分页导航（已合并到左侧） -->
          <div v-if="activeTab?.totalRows !== undefined" class="pagination-capsule">
            <div class="pagination-pills">
              <el-button 
                class="pill-btn" 
                :disabled="currentPage === 1 || isLoading"
                @click="goToPage(currentPage - 1)"
              >
                <el-icon><ChevronLeftIcon :size="16" /></el-icon>
              </el-button>
              
              <div class="pill-display">
                <input 
                  type="number" 
                  v-model.number="jumpPage" 
                  class="pill-input"
                  @keyup.enter="handlePageEnter"
                  @blur="handlePageBlur"
                  :disabled="isLoading"
                />
                <span class="pill-sep">/</span>
                <span class="pill-total" @click="goToPage(totalPages)">{{ totalPages }}</span>
              </div>
              
              <el-button 
                class="pill-btn" 
                :disabled="currentPage >= totalPages || isLoading"
                @click="goToPage(currentPage + 1)"
              >
                <el-icon><ChevronRightIcon :size="16" /></el-icon>
              </el-button>
            </div>

            <el-divider direction="vertical" class="inner-divider" />

            <div class="page-size-picker">
              <el-select 
                v-model="currentPageSize" 
                class="page-size-integrated"
                size="small"
                @change="handlePageSizeChange"
                :disabled="isLoading"
              >
                <el-option 
                  v-for="size in pageSizeOptions" 
                  :key="size" 
                  :label="`${size}/页`" 
                  :value="size" 
                />
              </el-select>
            </div>
          </div>
        </div>

        <!-- 3. 右侧操作区：管理与导出 -->
        <div class="toolbar-section right">
          <!-- 数据管理 -->
          <div class="action-group">
            <el-tooltip content="刷新数据 (Ctrl+R)" placement="top">
              <el-button class="action-icon-btn refresh-btn" @click="refreshData" :loading="isLoading">
                <el-icon><RefreshCcwIcon :size="15" /></el-icon>
              </el-button>
            </el-tooltip>
            
            <el-divider direction="vertical" />

            <el-tooltip content="新增一行" placement="top">
              <el-button class="action-icon-btn add-btn" @click="addNewRow">
                <el-icon><PlusIcon :size="16" /></el-icon>
              </el-button>
            </el-tooltip>
            <el-tooltip content="删除选中行" placement="top">
              <el-button class="action-icon-btn delete-btn" @click="deleteSelectedRows" :disabled="selectedRows.size === 0 && !selectedCell">
                <el-icon><MinusIcon :size="16" /></el-icon>
              </el-button>
            </el-tooltip>
            <el-tooltip content="提交所有修改" placement="top">
              <el-button class="action-icon-btn save-btn" @click="saveChanges" :disabled="!hasChanges" :class="{ 'is-active': hasChanges }">
                <el-icon><CheckIcon :size="16" /></el-icon>
              </el-button>
            </el-tooltip>
          </div>

          <el-divider direction="vertical" class="section-divider" />

          <!-- 工具/导出 -->
          <div class="action-group">
            <el-tooltip content="导出 CSV" placement="top">
              <el-button class="action-icon-btn" @click="exportToCsv" :disabled="!result?.rows?.length">
                <el-icon><DownloadIcon :size="16" /></el-icon>
              </el-button>
            </el-tooltip>
            <el-tooltip content="复制为 JSON" placement="top">
              <el-button class="action-icon-btn" @click="copyAsJson" :disabled="!result?.rows?.length">
                <el-icon><CopyIcon :size="16" /></el-icon>
              </el-button>
            </el-tooltip>
          </div>
        </div>
      </div>
      
      <div 
        class="table-wrapper"
        @mousedown="handleTableMouseDown"
        @mousemove="handleTableMouseMove"
        @mouseup="handleTableMouseUp"
        @mouseleave="handleTableMouseUp"
      >
        <el-table
          v-if="result.columns.length > 0"
          :data="displayTableData"
          height="100%"
          style="width: 100%"
          size="small"
          class="hero-table"
          v-loading="isLoading"
          @sort-change="handleSortChange"
          :row-class-name="getRowClassName"
          :cell-class-name="getCellClassName"
          @cell-click="handleCellClick"
          ref="tableRef"
        >
          <el-table-column type="index" width="48" label="#" fixed="left" align="center" class-name="row-index-column">
            <template #default="{ row, $index }">
              <div class="row-index-cell" @click.stop="(e) => handleRowClick(row, $index, e)">
                {{ (currentPage - 1) * currentPageSize + $index + 1 }}
              </div>
            </template>
          </el-table-column>
          <el-table-column
            v-for="col in result.columns"
            :key="col"
            :prop="col"
            :label="col"
            min-width="150"
            show-overflow-tooltip
            sortable="custom"
          >
            <template #default="{ row, $index }">
              <!-- 编辑模式 -->
              <div 
                v-if="isEditing($index, col)" 
                class="cell-edit-container"
                @click.stop
              >
                <component
                  :is="getEditorComponent(col)"
                  v-model="editingValue"
                  :placeholder="getColumnTypeLabel(col)"
                  size="small"
                  class="cell-editor"
                  ref="cellEditorRef"
                  @blur="handleEditBlur"
                  @keyup.enter="handleEditConfirm"
                  @keyup.escape="handleEditCancel"
                  v-bind="getEditorProps(col)"
                />
              </div>
              <!-- 显示模式 -->
              <div 
                v-else
                :class="['cell-display', getCellClass(row[col]), { 'is-modified': isCellModified($index, col) }]"
                @dblclick.stop="startEditing($index, row, col)"
              >
                <span v-html="highlightText(formatCellValue(row[col]))"></span>
                <el-icon v-if="isCellModified($index, col)" class="modified-icon"><Edit3Icon :size="12" /></el-icon>
              </div>
            </template>
          </el-table-column>
        </el-table>
        
        <div v-else class="empty-state">
          <el-icon class="empty-icon"><FileCheckIcon :size="64" /></el-icon>
          <p>查询执行成功，但没有返回结果</p>
        </div>
      </div>
    </div>
    
    <div v-else class="empty-state">
      <div class="empty-visual">
        <el-icon class="empty-icon animate-pulse"><TerminalIcon :size="80" /></el-icon>
      </div>
      <h3>暂无查询结果</h3>
      <p>双击左侧表名或在下方编辑器执行 SQL 的结果将显示在此处</p>
    </div>


  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox, ElInput, ElInputNumber, ElDatePicker, ElSwitch } from 'element-plus'
import { 
  Download as DownloadIcon, 
  Copy as CopyIcon,
  List as ListIcon,
  Activity as ActivityIcon,
  Timer as TimerIcon,
  FileCheck as FileCheckIcon,
  Terminal as TerminalIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  Search as SearchIcon,
  Plus as PlusIcon,
  Minus as MinusIcon,
  Check as CheckIcon,
  Edit3 as Edit3Icon,
  RefreshCcw as RefreshCcwIcon
} from 'lucide-vue-next'
import type { ColumnInfo } from '@/types/database'
import { useConnectionStore } from '@/stores/connection'
import { copyToClipboard } from '@/utils/clipboard'
import { saveToStore, loadFromStore, removeFromStore } from '@/utils/storage'

const store = useConnectionStore()
const result = computed(() => store.currentResult)
const isLocalLoading = ref(false)
const isLoading = computed(() => isLocalLoading.value || store.isExecuting)
const selectedRows = ref<Set<any>>(new Set()) // 多选：选中的行集合
const lastClickedRowIndex = ref<number>(-1) // 用于 Shift 范围选择
const selectedCell = ref<{ row: any; col: string } | null>(null) // 选中的单元格
const isSearchFocused = ref(false)

// 鼠标拖选相关状态（行拖选）
const isDragging = ref(false) // 是否正在拖选
const dragStartRowIndex = ref<number>(-1) // 拖选开始的行索引
const dragCurrentRowIndex = ref<number>(-1) // 拖选当前的行索引
const dragAddToSelection = ref(false) // 是否追加到现有选择（Ctrl/Cmd 模式）
const dragPreservedRows = ref<Set<any>>(new Set()) // 拖选开始前保留的选中行

// 列单元格批量选择相关状态
const selectedCells = ref<Map<string, { rowIndex: number; col: string; row: any }>>(new Map()) // 选中的单元格集合
const isDraggingCells = ref(false) // 是否正在拖选列单元格
const dragCellStart = ref<{ rowIndex: number; col: string } | null>(null) // 拖选起始单元格
const dragCellCurrent = ref<{ rowIndex: number; col: string } | null>(null) // 拖选当前单元格
const dragCellAddToSelection = ref(false) // 是否追加选择
const dragCellPreservedCells = ref<Map<string, { rowIndex: number; col: string; row: any }>>(new Map()) // 拖选前保留的选中单元格

// 批量赋值弹窗状态 - 已移除

// 数据编辑相关状态
const newRows = ref<any[]>([]) // 新增的行
const deletedRows = ref<any[]>([]) // 待删除的行
const modifiedCells = ref<Map<string, { row: any; col: string; oldValue: any; newValue: any }>>(new Map()) // 修改过的单元格

// 持久化存储 key
const PENDING_CHANGES_KEY = 'pending_data_changes'

// 保存待处理的数据变更到本地存储
async function savePendingChanges() {
  const tabId = activeTab.value?.id
  if (!tabId) return

  const changes = {
    tabId,
    timestamp: Date.now(),
    newRows: newRows.value,
    deletedRows: deletedRows.value,
    modifiedCells: Array.from(modifiedCells.value.entries())
  }
  
  const storageKey = `${PENDING_CHANGES_KEY}_${tabId}`
  await saveToStore(storageKey, changes)
  
  console.log('[savePendingChanges] 已保存, storageKey:', storageKey, 'newRows:', newRows.value.length, 'deletedRows:', deletedRows.value.length, 'modifiedCells:', modifiedCells.value.size)
}

// 从本地存储恢复待处理的数据变更
async function restorePendingChanges() {
  const tabId = activeTab.value?.id
  console.log('[restorePendingChanges] 尝试恢复, tabId:', tabId)
  
  if (!tabId) {
    console.log('[restorePendingChanges] 没有活动的 tab，跳过恢复')
    return
  }

  const storageKey = `${PENDING_CHANGES_KEY}_${tabId}`
  
  try {
    const saved = await loadFromStore<any>(storageKey)
    console.log('[restorePendingChanges] storageKey:', storageKey, 'hasData:', !!saved)
    
    if (!saved) {
      console.log('[restorePendingChanges] 没有找到已保存的变更')
      return
    }
    
    console.log('[restorePendingChanges] 解析到的数据:', saved)
    
    if (saved.tabId === tabId) {
      // 恢复新增行
      if (saved.newRows && saved.newRows.length > 0) {
        newRows.value = saved.newRows
        console.log('[restorePendingChanges] 已恢复新增行:', newRows.value.length)
      }
      
      // 恢复删除行
      if (saved.deletedRows && saved.deletedRows.length > 0) {
        deletedRows.value = saved.deletedRows
        console.log('[restorePendingChanges] 已恢复删除行:', deletedRows.value.length)
      }
      
      // 恢复修改的单元格
      if (saved.modifiedCells && saved.modifiedCells.length > 0) {
        modifiedCells.value = new Map(saved.modifiedCells)
        console.log('[restorePendingChanges] 已恢复修改单元格:', modifiedCells.value.size)
      }
      
      // ElMessage.info(`已恢复 ${newRows.value.length} 个新增行、${deletedRows.value.length} 个删除行、${modifiedCells.value.size} 个修改`)
    } else {
      console.log('[restorePendingChanges] tabId 不匹配，跳过恢复')
    }
  } catch (e) {
    console.error('[restorePendingChanges] 恢复待处理变更失败:', e)
  }
}

// 清除已保存的待处理变更
async function clearPendingChanges() {
  const tabId = activeTab.value?.id
  if (!tabId) return
  const storageKey = `${PENDING_CHANGES_KEY}_${tabId}`
  await removeFromStore(storageKey)
  console.log('[clearPendingChanges] 已清除, storageKey:', storageKey)
}

// 页面刷新/关闭前提示
function handleBeforeUnload(e: BeforeUnloadEvent) {
  if (hasChanges.value) {
    e.preventDefault()
    e.returnValue = '数据尚未保存，确定要离开吗？'
    return e.returnValue
  }
}

// 保存成功/手动保存后清除待处理变更
async function clearSavedChanges() {
  await clearPendingChanges()
  newRows.value = []
  deletedRows.value = []
  modifiedCells.value.clear()
}

// 单元格编辑状态 - 使用行索引和列名来标识
const editingCell = ref<{ rowIndex: number; col: string } | null>(null)
const editingRow = ref<any>(null) // 保存当前编辑的行对象引用
const editingValue = ref<any>(null)
const cellEditorRef = ref<any>(null)
const tableRef = ref<any>(null)

// 列信息缓存（用于获取字段类型）
const tableColumnsInfo = ref<ColumnInfo[]>([])

const hasChanges = computed(() => 
  newRows.value.length > 0 || 
  deletedRows.value.length > 0 || 
  modifiedCells.value.size > 0
)

// 分页配置
const pageSizeOptions = [10, 25, 50, 100, 200, 500]
const currentPageSize = ref(100)

// 获取当前活动的标签页
const activeTab = computed(() => {
  if (!store.activeTabId) return null
  return store.openedTabs.find(t => t.id === store.activeTabId)
})

// 当前页码
const currentPage = computed(() => activeTab.value?.currentPage ?? 1)

// 总页数
const totalPages = computed(() => {
  if (!activeTab.value?.totalRows) return 1
  return Math.ceil(activeTab.value.totalRows / currentPageSize.value)
})

// 显示范围，如 "1-100"
const displayRange = computed(() => {
  const start = (currentPage.value - 1) * currentPageSize.value + 1
  const end = Math.min(
    currentPage.value * currentPageSize.value,
    activeTab.value?.totalRows ?? 0
  )
  return `${start.toLocaleString()}-${end.toLocaleString()}`
})

// 同步 pageSize
watch(activeTab, (tab) => {
  if (tab) {
    currentPageSize.value = tab.pageSize
  }
}, { immediate: true })

// 刷新当前页数据
async function refreshData() {
  // 如果有待保存的变更，提示用户
  if (hasChanges.value) {
    try {
      await ElMessageBox.confirm(
        '当前有未保存的修改，确定要刷新吗？未保存的数据将丢失。',
        '确认刷新',
        {
          confirmButtonText: '确定刷新',
          cancelButtonText: '取消',
          type: 'warning'
        }
      )
    } catch {
      return // 用户取消
    }
  }
  
  if (!activeTab.value?.id) return
  
  // 清除待处理的变更（因为用户确认刷新）
  await clearSavedChanges()
  
  try {
    isLocalLoading.value = true
    await store.executePagedQuery(
      activeTab.value.id,
      currentPage.value,
      currentPageSize.value,
      activeTab.value.sortProp,
      activeTab.value.sortOrder
    )
    ElMessage.success('数据已刷新')
  } catch (error: any) {
    console.error('刷新失败:', error)
    ElMessage.error(`刷新失败: ${error?.message || '未知错误'}`)
  } finally {
    isLocalLoading.value = false
  }
}

// 跳转页码逻辑
const jumpPage = ref(1)

watch(currentPage, (val) => {
  jumpPage.value = val
}, { immediate: true })

function handleJump() {
  if (!activeTab.value || isLoading.value) return
  
  // 确保页码在有效范围内
  let targetPage = parseInt(String(jumpPage.value))
  if (isNaN(targetPage)) {
    jumpPage.value = currentPage.value
    return
  }
  
  targetPage = Math.max(1, Math.min(targetPage, totalPages.value))
  
  if (targetPage !== currentPage.value) {
    goToPage(targetPage)
  } else {
    jumpPage.value = currentPage.value
  }
}

function handlePageEnter() {
  handleJump()
}

function handlePageBlur() {
  handleJump()
}

const tableData = computed(() => {
  if (!result.value || !result.value.rows) return []
  const columns = result.value.columns || []
  return result.value.rows.map((row: any[], index: number) => {
    const obj: Record<string, any> = {
      __rowId: `row_${index}` // 为每行添加唯一标识符
    }
    columns.forEach((col, colIndex) => {
      obj[col] = row[colIndex]
    })
    return obj
  })
})

// 搜索相关逻辑
const searchQuery = ref('')
const filteredTableData = computed(() => {
  const data = tableData.value
  if (!searchQuery.value) return data
  
  const query = searchQuery.value.toLowerCase()
  return data.filter(row => {
    return Object.values(row).some(val => 
      String(val).toLowerCase().includes(query)
    )
  })
})

function highlightText(text: string) {
  if (!searchQuery.value) return text
  const query = searchQuery.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') // 转义正则特殊字符
  const regex = new RegExp(`(${query})`, 'gi')
  return text.replace(regex, '<mark class="highlight-mark">$1</mark>')
}

function formatCellValue(value: any) {
  if (value === null) return 'NULL'
  if (value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function getCellClass(value: any) {
  if (value === null) return 'cell-null'
  if (typeof value === 'number') return 'cell-number'
  return ''
}

// 获取单元格（td）的 class，包含选中状态
function getCellClassName({ row, column, rowIndex }: { row: any; column: any; rowIndex: number }) {
  // 跳过 # 列（索引列）
  if (column.type === 'index') return ''
  
  const colName = column.property
  const classes: string[] = []
  
  // 单选单元格高亮
  if (selectedCell.value && 
      selectedCell.value.row === row && 
      selectedCell.value.col === colName) {
    classes.push('is-cell-selected')
  }
  
  // 批量选中单元格高亮
  const cellKey = makeCellKey(rowIndex, colName)
  if (selectedCells.value.has(cellKey)) {
    classes.push('is-cell-batch-selected')
  }
  
  return classes.join(' ')
}

// 单击单元格/行选中（使用 el-table 的 cell-click 事件）
// 支持 Ctrl+点击多选、Shift+点击范围选择、普通点击行+单元格选中
function handleCellClick(row: any, column: any, _cell: HTMLElement, event: Event) {
  const mouseEvent = event as MouseEvent
  const isCtrlOrCmd = mouseEvent.ctrlKey || mouseEvent.metaKey
  const isShift = mouseEvent.shiftKey
  
  // 获取行索引：使用 indexOf 查找（比 __rowId 更可靠）
  const data = displayTableData.value
  let rowIndex = data.indexOf(row)
  
  // 如果 indexOf 找不到（极端情况），尝试用 __rowId
  if (rowIndex === -1 && row.__rowId) {
    rowIndex = data.findIndex(r => r.__rowId === row.__rowId)
  }
  
  console.log('[handleCellClick] 点击事件', {
    rowIndex,
    isCtrlOrCmd,
    isShift,
    lastClickedRowIndex: lastClickedRowIndex.value,
    columnType: column.type
  })
  
  // # 列的点击已经由单独的事件处理，这里跳过
  if (column.type === 'index') return
  
  if (isCtrlOrCmd) {
    // Ctrl/Cmd + 点击：在已选基础上切换行选中状态
    console.log('[handleCellClick] Ctrl/Cmd + 点击模式')
    if (selectedRows.value.has(row)) {
      selectedRows.value.delete(row)
    } else {
      selectedRows.value.add(row)
    }
    selectedRows.value = new Set(selectedRows.value)
    if (rowIndex >= 0) lastClickedRowIndex.value = rowIndex
    selectedCell.value = null
  } else if (isShift && lastClickedRowIndex.value >= 0 && rowIndex >= 0) {
    // Shift + 点击：范围选择（需要有效的起始和结束索引）
    console.log('[handleCellClick] Shift + 点击模式, 范围:', lastClickedRowIndex.value, '-', rowIndex)
    const start = Math.min(lastClickedRowIndex.value, rowIndex)
    const end = Math.max(lastClickedRowIndex.value, rowIndex)
    
    selectedRows.value.clear()
    for (let i = start; i <= end; i++) {
      if (data[i]) {
        selectedRows.value.add(data[i])
      }
    }
    selectedRows.value = new Set(selectedRows.value)
    selectedCell.value = null
    console.log('[handleCellClick] 范围选择完成, 选中行数:', selectedRows.value.size)
  } else {
    // 普通点击（或 Shift 点击但没有有效起点）
    
    // 检查是否点击了已批量选中的单元格
    const cellKey = makeCellKey(rowIndex, column.property)
    if (selectedCells.value.has(cellKey)) {
      // 点击了已选中的单元格，不清除批量选择
      // 仅更新活动单元格，以便用户可以编辑该单元格
      selectedCell.value = { row, col: column.property }
      if (rowIndex >= 0) lastClickedRowIndex.value = rowIndex
      console.log('[handleCellClick] 点击已选中单元格，保持批量选中状态')
      return
    }
    
    console.log('[handleCellClick] 普通点击模式')
    selectedRows.value.clear()
    selectedCells.value.clear()
    selectedRows.value.add(row)
    selectedRows.value = new Set(selectedRows.value)
    selectedCell.value = { row, col: column.property }
    if (rowIndex >= 0) lastClickedRowIndex.value = rowIndex
  }
}

// 键盘事件处理 - Command+C 复制 / Command+D 克隆
async function handleKeyDown(e: KeyboardEvent) {
  // 如果正在加载（阻塞操作），禁止键盘操作
  if (isLoading.value) return

  // Command+C (Mac) 或 Ctrl+C (Windows)
  if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
    let text = ''
    
    // 优先处理单元格选中
    if (selectedCell.value) {
      const value = selectedCell.value.row[selectedCell.value.col]
      text = formatCellValue(value)
    } 
    // 其次处理多行选中
    else if (selectedRows.value.size > 0 && result.value?.columns) {
      // 将所有选中行的数据以换行符分隔
      const rows = Array.from(selectedRows.value)
      text = rows.map(row => {
        return result.value!.columns.map((col: string) => formatCellValue(row[col])).join(',')
      }).join('\n')
    }
    
    if (text) {
      try {
        await copyToClipboard(text)
        const rowCount = selectedRows.value.size
        const msg = selectedCell.value ? '已复制单元格' : `已复制 ${rowCount} 行`
        ElMessage.success({ message: msg, duration: 1500 })
        e.preventDefault() // 阻止默认复制行为
      } catch (error) {
        console.error('复制失败:', error)
      }
    }
  }
  
  // Command+D (Mac) 或 Ctrl+D (Windows) - 克隆行
  if ((e.metaKey || e.ctrlKey) && e.key === 'd') {
    e.preventDefault() // 阻止浏览器保存快捷键
    cloneSelectedRow()
  }

  // Command+Enter (Mac) 或 Ctrl+Enter (Windows) - 提交保存
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault()
    if (hasChanges.value) {
      saveChanges()
    }
  }

  // Command+R (Mac) 或 Ctrl+R (Windows) - 刷新数据
  if ((e.metaKey || e.ctrlKey) && e.key === 'r') {
    e.preventDefault() // 阻止浏览器默认刷新
    refreshData()
  }
  
  // Backspace 或 Delete 键 - 删除选中行
  if (e.key === 'Backspace' || e.key === 'Delete') {
    // 如果正在编辑单元格，不处理删除行
    if (editingCell.value) return
    
    // 有选中行或单元格时才处理
    if (selectedRows.value.size > 0 || selectedCell.value) {
      e.preventDefault()
      deleteSelectedRows()
    }
  }
  
  // 直接输入模式：如果有批量选中的单元格，且按下了可打印字符（非Ctrl/Cmd/Meta/Alt）
  if (selectedCells.value.size > 0 && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1) {
    // 排除编辑器已经打开的情况
    if (!editingCell.value) {
      e.preventDefault()
      
      let targetCell = null
      
      // 优先使用当前选中的活动单元格
      if (selectedCell.value) {
        const { row, col } = selectedCell.value
        // 确保活动单元格在批量选中范围内
        // 这里需要找到其对应的 rowIndex，比较麻烦，还是遍历查找或者假设 selectedCell 是最新的
        // 简单方式：在 selectedCells 中查找
        for (const cell of selectedCells.value.values()) {
          if (cell.row === row && cell.col === col) {
            targetCell = cell
            break
          }
        }
      }
      
      // 如果没有活动单元格匹配，则取最后一个
      if (!targetCell) {
        const cells = Array.from(selectedCells.value.values())
        targetCell = cells[cells.length - 1]
      }
      
      if (targetCell) {
        startEditing(targetCell.rowIndex, targetCell.row, targetCell.col, e.key)
      }
    }
  }
}

// 挂载和卸载键盘事件监听
onMounted(async () => {
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('beforeunload', handleBeforeUnload)
  // 尝试恢复数据（可能 activeTab 已经有值了）
  await restorePendingChanges()
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('beforeunload', handleBeforeUnload)
})

// 当 activeTab 变化时，尝试恢复该 tab 的待处理变更
watch(activeTab, async (tab) => {
  if (tab?.id) {
    await restorePendingChanges()
  }
}, { immediate: true })

// 监听数据变化，自动保存到本地存储
watch([newRows, deletedRows], async () => {
  await savePendingChanges()
}, { deep: true })

watch(modifiedCells, async () => {
  await savePendingChanges()
}, { deep: true })

// 排序处理
async function handleSortChange({ prop, order }: { prop: string, order: 'ascending' | 'descending' | null }) {
  if (!activeTab.value) return
  
  isLoading.value = true
  try {
    // 排序后回到第一页
    await store.executePagedQuery(
      activeTab.value.id, 
      1, 
      currentPageSize.value, 
      prop, 
      order
    )
  } catch (error: any) {
    console.error('排序查询失败:', error)
    ElMessage.error(`排序失败: ${error?.message || '未知错误'}`)
  } finally {
    isLoading.value = false
  }
}

// 切换每页条数
async function handlePageSizeChange(newSize: number) {
  if (!activeTab.value) return
  
  isLoading.value = true
  try {
    // 重新从第一页开始，并带上当前的排序信息
    await store.executePagedQuery(
      activeTab.value.id, 
      1, 
      newSize,
      activeTab.value.sortProp,
      activeTab.value.sortOrder
    )
  } catch (error: any) {
    console.error('分页查询失败:', error)
    const errorMsg = error?.message || error?.toString() || '未知错误'
    ElMessage.error(`分页查询失败: ${errorMsg}`)
  } finally {
    isLoading.value = false
  }
}

// 跳转到指定页
async function goToPage(page: number) {
  if (!activeTab.value) return
  if (page < 1 || page > totalPages.value) return
  
  isLoading.value = true
  try {
    await store.executePagedQuery(
      activeTab.value.id, 
      page, 
      currentPageSize.value,
      activeTab.value.sortProp,
      activeTab.value.sortOrder
    )
  } catch (error: any) {
    console.error('分页查询失败:', error)
    const errorMsg = error?.message || error?.toString() || '未知错误'
    ElMessage.error(`分页查询失败: ${errorMsg}`)
  } finally {
    isLoading.value = false
  }
}

function exportToCsv() {
  if (!result.value || !result.value.rows.length) return
  const headers = result.value.columns.join(',')
  const rows = result.value.rows.map((row: any[]) => 
    row.map(cell => {
      if (cell === null) return ''
      const str = String(cell)
      if (str.includes(',') || str.includes('\n') || str.includes('"')) {
        return `"${str.replace(/"/g, '""')}"`
      }
      return str
    }).join(',')
  ).join('\n')
  
  const csv = `${headers}\n${rows}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `query_result_${Date.now()}.csv`
  link.click()
  URL.revokeObjectURL(url)
  ElMessage.success('CSV 导出成功')
}

async function copyAsJson() {
  if (!result.value || !result.value.rows.length) return
  const json = JSON.stringify(tableData.value, null, 2)
  try {
    await navigator.clipboard.writeText(json)
    ElMessage.success('JSON 已复制到剪贴板')
  } catch (error) {
    ElMessage.error('复制失败')
  }
}

// 行选择处理：支持 Ctrl+点击、Shift+点击、普通点击
function handleRowClick(row: any, rowIndex: number, event: MouseEvent) {
  console.log('[handleRowClick] 事件触发', { 
    rowIndex, 
    ctrlKey: event.ctrlKey, 
    metaKey: event.metaKey, 
    shiftKey: event.shiftKey,
    lastClickedRowIndex: lastClickedRowIndex.value 
  })
  
  const isCtrlOrCmd = event.ctrlKey || event.metaKey
  const isShift = event.shiftKey
  
  if (isCtrlOrCmd) {
    // Ctrl/Cmd + 点击：切换单行选中状态
    console.log('[handleRowClick] Ctrl/Cmd + 点击模式')
    if (selectedRows.value.has(row)) {
      selectedRows.value.delete(row)
    } else {
      selectedRows.value.add(row)
    }
    // 触发响应式更新
    selectedRows.value = new Set(selectedRows.value)
    lastClickedRowIndex.value = rowIndex
  } else if (isShift && lastClickedRowIndex.value >= 0) {
    // Shift + 点击：范围选择
    console.log('[handleRowClick] Shift + 点击模式, 范围:', lastClickedRowIndex.value, '-', rowIndex)
    const start = Math.min(lastClickedRowIndex.value, rowIndex)
    const end = Math.max(lastClickedRowIndex.value, rowIndex)
    const data = displayTableData.value
    
    // 清空并重新选择范围内的所有行
    selectedRows.value.clear()
    for (let i = start; i <= end; i++) {
      if (data[i]) {
        selectedRows.value.add(data[i])
      }
    }
    selectedRows.value = new Set(selectedRows.value)
    console.log('[handleRowClick] 范围选择完成, 选中行数:', selectedRows.value.size)
  } else {
    // 普通点击：单选
    console.log('[handleRowClick] 普通点击模式')
    selectedRows.value.clear()
    selectedRows.value.add(row)
    selectedRows.value = new Set(selectedRows.value)
    lastClickedRowIndex.value = rowIndex
  }
  
  selectedCell.value = null // 选中行时清除单元格选中
  console.log('[handleRowClick] 当前选中行数:', selectedRows.value.size)
}

// ============================================================================
// 鼠标拖选多行功能
// ============================================================================

// 从鼠标事件中获取行索引
function getRowIndexFromEvent(event: MouseEvent): number {
  const target = event.target as HTMLElement
  
  // 查找最近的表格行元素
  const rowEl = target.closest('.el-table__row') as HTMLElement
  if (!rowEl) return -1
  
  // 获取表格 body 中所有行
  const tableBody = rowEl.closest('.el-table__body')
  if (!tableBody) return -1
  
  const rows = tableBody.querySelectorAll('.el-table__row')
  const rowIndex = Array.from(rows).indexOf(rowEl)
  
  return rowIndex
}

// 从鼠标事件中获取单元格信息（行索引和列名）
function getCellInfoFromEvent(event: MouseEvent): { rowIndex: number; col: string } | null {
  const target = event.target as HTMLElement
  
  // 查找最近的单元格元素
  const cellEl = target.closest('.el-table__cell') as HTMLElement
  if (!cellEl) return null
  
  // 排除 # 列（索引列）
  if (cellEl.classList.contains('row-index-column')) return null
  
  // 查找行元素
  const rowEl = target.closest('.el-table__row') as HTMLElement
  if (!rowEl) return null
  
  // 获取行索引
  const tableBody = rowEl.closest('.el-table__body')
  if (!tableBody) return null
  const rows = tableBody.querySelectorAll('.el-table__row')
  const rowIndex = Array.from(rows).indexOf(rowEl)
  if (rowIndex < 0) return null
  
  // 获取列名：从同一列的表头获取
  const allCells = rowEl.querySelectorAll('.el-table__cell')
  const cellIndex = Array.from(allCells).indexOf(cellEl)
  if (cellIndex < 0) return null
  
  // 从 result.columns 获取列名（跳过索引列)
  // cellIndex = 0 是 # 列，所以实际列索引是 cellIndex - 1
  const columns = result.value?.columns || []
  const col = columns[cellIndex - 1]
  if (!col) return null
  
  return { rowIndex, col }
}

// 生成单元格的唯一 key（用于 Map）
function makeCellKey(rowIndex: number, col: string): string {
  return `${rowIndex}:${col}`
}

// 拖选开始
function handleTableMouseDown(event: MouseEvent) {
  // 只处理左键
  if (event.button !== 0) return
  
  const target = event.target as HTMLElement
  
  // 如果点击的是编辑器控件，不处理
  if (target.closest('.cell-edit-container') ||
      target.closest('input') ||
      target.closest('textarea') ||
      target.closest('.el-input') ||
      target.closest('.el-select')) {
    return
  }
  
  // 如果点击的是表头，不处理
  if (target.closest('.el-table__header')) return
  
  // 获取行索引
  const rowIndex = getRowIndexFromEvent(event)
  
  // 如果点击的是空白区域（无法找到行），清除所有选中状态
  if (rowIndex < 0) {
    selectedRows.value.clear()
    selectedRows.value = new Set(selectedRows.value)
    selectedCell.value = null
    selectedCells.value.clear()
    lastClickedRowIndex.value = -1
    console.log('[handleTableMouseDown] 点击空白区域，清除所有选中')
    return
  }
  
  // 判断是否点击的是 # 列（row-index-cell）
  const isRowIndexColumn = target.closest('.row-index-cell') || target.closest('.row-index-column')
  
  // 1. 点击 # 列：启动行拖选模式
  if (isRowIndexColumn) {
    // 清除列单元格选中
    selectedCells.value.clear()
    
    isDragging.value = true
    dragStartRowIndex.value = rowIndex
    dragCurrentRowIndex.value = rowIndex
    dragAddToSelection.value = event.ctrlKey || event.metaKey
    
    // 如果是 Ctrl/Cmd 模式，保留现有选中行
    if (dragAddToSelection.value) {
      dragPreservedRows.value = new Set(selectedRows.value)
    } else {
      dragPreservedRows.value.clear()
    }
    
    // 注意：这里不调用 updateDragSelection，避免与 handleCellClick 冲突
    // 拖选只在真正移动（mousemove）时才生效
    return
  }
  
  // 2. 点击数据单元格：准备列单元格拖选模式
  // 注意：不立即选中，只记录起始位置，真正拖动时才进入批量选择模式
  const cellInfo = getCellInfoFromEvent(event)
  if (cellInfo) {
    isDraggingCells.value = true
    dragCellStart.value = cellInfo
    dragCellCurrent.value = cellInfo
    dragCellAddToSelection.value = event.ctrlKey || event.metaKey
    
    // 如果是 Ctrl/Cmd 模式，保留现有选中单元格
    if (dragCellAddToSelection.value) {
      dragCellPreservedCells.value = new Map(selectedCells.value)
    } else {
      dragCellPreservedCells.value.clear()
    }
    
    // 注意：这里不立即选中，让单击/双击可以正常工作
    // 只有真正拖动到其他行时才进入批量选择模式
  }
}

// 拖选过程中
function handleTableMouseMove(event: MouseEvent) {
  // 1. 行拖选模式
  if (isDragging.value) {
    // 获取当前行索引
    const rowIndex = getRowIndexFromEvent(event)
    if (rowIndex < 0) return
    
    // 只有真正移动到不同行时才开始拖选
    if (rowIndex !== dragCurrentRowIndex.value) {
      // 首次移动时，清除单元格选中
      if (dragCurrentRowIndex.value === dragStartRowIndex.value) {
        selectedCell.value = null
      }
      
      dragCurrentRowIndex.value = rowIndex
      
      // 更新选择范围
      updateDragSelection(dragStartRowIndex.value, rowIndex)
    }
    return
  }
  
  // 2. 列单元格拖选模式
  if (isDraggingCells.value && dragCellStart.value) {
    const cellInfo = getCellInfoFromEvent(event)
    if (!cellInfo) return
    
    // 只允许在同一列拖选（限制列范围选择）
    if (cellInfo.col !== dragCellStart.value.col) return
    
    // 如果行索引变化，说明真正开始拖选
    if (cellInfo.rowIndex !== dragCellStart.value.rowIndex) {
      // 首次拖动时，清除其他选中状态（单选、行选），进入批量选择模式
      if (dragCellCurrent.value?.rowIndex === dragCellStart.value.rowIndex) {
        selectedRows.value.clear()
        selectedRows.value = new Set(selectedRows.value)
        selectedCell.value = null
        if (!dragCellAddToSelection.value) {
          selectedCells.value.clear()
        }
      }
      
      dragCellCurrent.value = cellInfo
      updateCellDragSelection(dragCellStart.value.rowIndex, cellInfo.rowIndex, cellInfo.col)
    }
  }
}

// 拖选结束
function handleTableMouseUp(_event: MouseEvent) {
  // 1. 行拖选模式结束
  if (isDragging.value) {
    // 判断是否真正发生了拖拽（起始行和当前行不同）
    const hasDragged = dragCurrentRowIndex.value !== dragStartRowIndex.value
    
    // 结束拖选
    isDragging.value = false
    
    // 如果真正发生了拖拽，更新最后点击的行索引
    if (hasDragged && dragCurrentRowIndex.value >= 0) {
      lastClickedRowIndex.value = dragCurrentRowIndex.value
      console.log('[handleTableMouseUp] 行拖选结束, 选中行数:', selectedRows.value.size)
    }
    
    // 重置拖选状态
    dragStartRowIndex.value = -1
    dragCurrentRowIndex.value = -1
    dragAddToSelection.value = false
    dragPreservedRows.value.clear()
  }
  
  // 2. 列单元格拖选模式结束
  if (isDraggingCells.value) {
    isDraggingCells.value = false
    
    console.log('[handleTableMouseUp] 列单元格拖选结束, 选中单元格数:', selectedCells.value.size)
    
    // 重置拖选状态
    dragCellStart.value = null
    dragCellCurrent.value = null
    dragCellAddToSelection.value = false
    dragCellPreservedCells.value.clear()
  }
}

// 更新拖选范围内的选中行
function updateDragSelection(startIndex: number, endIndex: number) {
  const data = displayTableData.value
  const start = Math.min(startIndex, endIndex)
  const end = Math.max(startIndex, endIndex)
  
  // 清空当前选择（但保留 Ctrl/Cmd 模式下之前选中的行）
  if (dragAddToSelection.value) {
    selectedRows.value = new Set(dragPreservedRows.value)
  } else {
    selectedRows.value.clear()
  }
  
  // 添加范围内的所有行
  for (let i = start; i <= end; i++) {
    if (data[i]) {
      selectedRows.value.add(data[i])
    }
  }
  
  // 触发响应式更新
  selectedRows.value = new Set(selectedRows.value)
}

// 更新列单元格拖选范围内的选中单元格（限制在同一列）
function updateCellDragSelection(startRowIndex: number, endRowIndex: number, col: string) {
  const data = displayTableData.value
  const start = Math.min(startRowIndex, endRowIndex)
  const end = Math.max(startRowIndex, endRowIndex)
  
  // 清空当前选择（但保留 Ctrl/Cmd 模式下之前选中的单元格）
  if (dragCellAddToSelection.value) {
    selectedCells.value = new Map(dragCellPreservedCells.value)
  } else {
    selectedCells.value.clear()
  }
  
  // 添加范围内的所有单元格（同一列）
  for (let i = start; i <= end; i++) {
    const row = data[i]
    if (row) {
      const key = makeCellKey(i, col)
      selectedCells.value.set(key, { rowIndex: i, col, row })
    }
  }
}

// 根据选中状态返回行的 class
function getRowClassName({ row }: { row: any }) {
  const classes: string[] = []
  
  // 多选高亮
  if (selectedRows.value.has(row)) {
    classes.push('is-row-selected')
  }
  // 单元格选中的行
  if (selectedCell.value && row === selectedCell.value.row) {
    classes.push('is-cell-selected-row')
  }
  // 新增的行
  if (newRows.value.includes(row)) {
    classes.push('is-new-row')
  }
  // 待删除的行
  if (deletedRows.value.includes(row)) {
    classes.push('is-deleted-row')
  }
  
  return classes.join(' ')
}

// ============================================================================
// 数据编辑功能
// ============================================================================

// 滚动表格到底部
function scrollToBottom() {
  nextTick(() => {
    if (tableRef.value) {
      const scrollWrapper = tableRef.value.$el.querySelector('.el-scrollbar__wrap')
      if (scrollWrapper) {
        scrollWrapper.scrollTop = scrollWrapper.scrollHeight
      } else {
        // 兼容非 scrollbar 模式
        const bodyWrapper = tableRef.value.$el.querySelector('.el-table__body-wrapper')
        if (bodyWrapper) bodyWrapper.scrollTop = bodyWrapper.scrollHeight
      }
    }
  })
}

// 新增一行空数据
function addNewRow() {
  if (!result.value?.columns) return
  
  // 创建一个空行，所有字段设为 null
  const emptyRow: Record<string, any> = {}
  result.value.columns.forEach(col => {
    emptyRow[col] = null
  })
  
  // 标记为新增行
  emptyRow.__isNew = true
  emptyRow.__tempId = crypto.randomUUID()
  
  // 添加到新增行列表
  newRows.value.push(emptyRow)
  
  // 清空当前选中状态，选中新增的行
  selectedRows.value.clear()
  selectedRows.value.add(emptyRow)
  selectedRows.value = new Set(selectedRows.value)
  selectedCell.value = null
  
  // 更新最后点击的行索引（新增行在最后）
  nextTick(() => {
    lastClickedRowIndex.value = displayTableData.value.length - 1
  })
  
  ElMessage.success('已新增一行，请编辑数据后点击保存')
  
  // 滚动到底部
  scrollToBottom()
}

// 克隆选中的行
function cloneSelectedRow() {
  // 获取当前活跃的行（优先使用多选中的第一行，否则使用单元格选中的行）
  const selectedArray = Array.from(selectedRows.value)
  const sourceRow = selectedArray[0] || selectedCell.value?.row
  
  console.log('[cloneSelectedRow] 开始克隆')
  console.log('[cloneSelectedRow] 克隆前 newRows.value.length:', newRows.value.length)
  
  if (!sourceRow) {
    ElMessage.warning('请先选择要克隆的行')
    return
  }
  
  if (!result.value?.columns) return

  // 获取主键列表
  const pks = getPrimaryKeys()
  console.log('[cloneSelectedRow] 主键列表:', pks)
  console.log('[cloneSelectedRow] 列列表:', result.value.columns)
  
  // 手动遍历列名来复制数据（避免 Vue Proxy 序列化问题）
  const newRow: Record<string, any> = {}
  result.value.columns.forEach(col => {
    // 如果是主键，克隆时设为 null（由数据库生成新主键，或手动填写）
    if (pks.includes(col)) {
      newRow[col] = null
    } else {
      // 手动复制值（处理 Vue Proxy）
      const value = sourceRow[col]
      newRow[col] = value !== undefined ? value : null
    }
  })
  
  // 赋予新增行标记
  newRow.__isNew = true
  newRow.__tempId = crypto.randomUUID()
  
  console.log('[cloneSelectedRow] 新行数据:', newRow)
  console.log('[cloneSelectedRow] 新行 __tempId:', newRow.__tempId)
  
  // 添加到新增列表
  newRows.value.push(newRow)
  
  console.log('[cloneSelectedRow] 克隆后 newRows.value.length:', newRows.value.length)
  
  // 注意：不改变选中状态，这样连续克隆时都从原始行克隆
  // selectedRow.value = newRow
  // selectedCell.value = null
  
  ElMessage.success(`已克隆第 ${newRows.value.length} 行，请修改主键后点击保存`)

  // 滚动到底部
  nextTick(() => {
    if (tableRef.value) {
      const scrollWrapper = tableRef.value.$el.querySelector('.el-scrollbar__wrap')
      if (scrollWrapper) {
        scrollWrapper.scrollTop = scrollWrapper.scrollHeight
      } else {
        // 兼容非 scrollbar 模式
        const bodyWrapper = tableRef.value.$el.querySelector('.el-table__body-wrapper')
        if (bodyWrapper) bodyWrapper.scrollTop = bodyWrapper.scrollHeight
      }
    }
  })
}

// 删除选中的行（支持多选）
function deleteSelectedRows() {
  // 收集所有要删除的行
  const rowsToDelete = Array.from(selectedRows.value)
  
  // 如果没有行选中，尝试使用单元格选中的行
  if (rowsToDelete.length === 0 && selectedCell.value) {
    rowsToDelete.push(selectedCell.value.row)
  }
  
  if (rowsToDelete.length === 0) {
    ElMessage.warning('请先选择要删除的行')
    return
  }
  
  // 获取当前数据用于计算下一行
  const data = displayTableData.value
  
  // 找到最后一个被删除行的索引，用于确定下一行
  let lastDeletedIndex = -1
  for (const row of rowsToDelete) {
    const idx = data.findIndex(r => r === row || r.__rowId === row.__rowId)
    if (idx > lastDeletedIndex) {
      lastDeletedIndex = idx
    }
  }
  
  let newRowsRemoved = 0
  let existingRowsMarked = 0
  
  for (const row of rowsToDelete) {
    // 如果是新增的行，直接从新增列表中移除
    if (row.__isNew) {
      const idx = newRows.value.indexOf(row)
      if (idx > -1) {
        newRows.value.splice(idx, 1)
        newRowsRemoved++
      }
    } else {
      // 如果是已有的行，添加到待删除列表
      if (!deletedRows.value.includes(row)) {
        deletedRows.value.push(row)
        existingRowsMarked++
      }
    }
  }
  
  // 清空选中状态
  selectedRows.value.clear()
  selectedCell.value = null
  
  // 尝试选中下一行（如果存在且不是待删除行）
  nextTick(() => {
    const updatedData = displayTableData.value
    
    // 计算下一行的索引
    let nextRowIndex = lastDeletedIndex
    
    // 如果有新增行被删除，调整索引
    if (newRowsRemoved > 0) {
      nextRowIndex = Math.min(lastDeletedIndex, updatedData.length - 1)
    }
    
    // 只检查紧邻的下一行，如果是待删除行则不选中
    if (nextRowIndex >= 0 && nextRowIndex < updatedData.length) {
      const nextRow = updatedData[nextRowIndex]
      // 如果下一行是待删除行，不选中任何行
      if (nextRow && !deletedRows.value.includes(nextRow)) {
        selectedRows.value.add(nextRow)
        selectedRows.value = new Set(selectedRows.value)
        lastClickedRowIndex.value = nextRowIndex
      }
      // 否则不选中任何行，保持清空状态
    }
  })
  
  if (newRowsRemoved > 0) {
    ElMessage.success(`已取消新增 ${newRowsRemoved} 行`)
  }
  if (existingRowsMarked > 0) {
    ElMessage.warning(`${existingRowsMarked} 行将在保存时被删除`)
  }
}

// 获取主键列
function getPrimaryKeys(): string[] {
  return tableColumnsInfo.value
    .filter(col => col.isPrimary)
    .map(col => col.name)
}

// 转义 SQL 值
function escapeValue(value: any): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? '1' : '0'
  // 字符串需要转义单引号
  return `'${String(value).replace(/'/g, "''")}'`
}

// 构建 WHERE 子句（基于主键）
function buildWhereClause(row: any, primaryKeys: string[]): string {
  if (primaryKeys.length === 0) {
    throw new Error('表没有主键，无法执行更新或删除操作')
  }
  
  const conditions = primaryKeys.map(pk => {
    const value = row[pk]
    if (value === null || value === undefined) {
      return `\`${pk}\` IS NULL`
    }
    return `\`${pk}\` = ${escapeValue(value)}`
  })
  
  return conditions.join(' AND ')
}

// 提交保存修改
async function saveChanges() {
  if (!hasChanges.value) {
    ElMessage.info('没有需要保存的修改')
    return
  }
  
  const tableName = activeTab.value?.tableName
  if (!tableName) {
    ElMessage.error('未找到当前表名')
    return
  }
  
  // 获取主键
  const primaryKeys = getPrimaryKeys()
  if (primaryKeys.length === 0) {
    ElMessage.error('该表没有主键，无法执行修改或删除操作')
    return
  }
  
  // 构建修改摘要
  const summaryParts: string[] = []
  if (deletedRows.value.length > 0) {
    summaryParts.push(`删除 ${deletedRows.value.length} 行`)
  }
  if (newRows.value.length > 0) {
    summaryParts.push(`新增 ${newRows.value.length} 行`)
  }
  if (modifiedCells.value.size > 0) {
    summaryParts.push(`修改 ${modifiedCells.value.size} 个单元格`)
  }
  
  try {
    // 确认对话框
    await ElMessageBox.confirm(
      `确定要保存以下修改吗？\n${summaryParts.join('、')}`,
      '确认保存',
      {
        confirmButtonText: '确定保存',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    
    isLoading.value = true
    
    let successCount = 0
    let errorCount = 0
    const errors: string[] = []
    
    // 1. 处理删除操作
    for (const row of deletedRows.value) {
      try {
        const whereClause = buildWhereClause(row, primaryKeys)
        const sql = `DELETE FROM \`${tableName}\` WHERE ${whereClause}`
        console.log('执行删除 SQL:', sql)
        await store.executeQuery(sql)
        successCount++
      } catch (err: any) {
        errorCount++
        errors.push(`删除失败: ${err?.message || err}`)
      }
    }
    
    // 2. 处理新增操作 - 使用快照避免响应式数组问题
    const rowsToInsert = [...newRows.value]
    // 保存 columns 快照，因为 executeQuery 会更新 currentResult 导致 columns 丢失
    const columnsSnapshot = result.value?.columns ? [...result.value.columns] : []
    console.log(`[saveChanges] 待新增行数: ${rowsToInsert.length}, 列数: ${columnsSnapshot.length}`)
    
    for (let i = 0; i < rowsToInsert.length; i++) {
      const row = rowsToInsert[i]
      try {
        // 过滤掉内部标记字段和空值字段
        const columns: string[] = []
        const values: string[] = []
        
        for (const col of columnsSnapshot) {
          const value = row[col]
          // 优化过滤逻辑：
          // 1. 如果是主键且为 null，则不包含在 INSERT 中（依赖数据库自增）
          // 2. 如果是非主键且为 null，也不包含（依赖数据库默认值）
          // 3. 空字符串 '' 应该是有效的插入值
          if (value !== null && value !== undefined) {
            columns.push(`\`${col}\``)
            values.push(escapeValue(value))
          }
        }
        
        console.log(`[saveChanges] 第 ${i + 1} 行: columns=${columns.length}, values=${values.length}`)
        
        if (columns.length > 0) {
          const sql = `INSERT INTO \`${tableName}\` (${columns.join(', ')}) VALUES (${values.join(', ')})`
          console.log(`[saveChanges] 执行第 ${i + 1}/${rowsToInsert.length} 条新增 SQL:`, sql)
          await store.executeQuery(sql)
          successCount++
          console.log(`[saveChanges] 第 ${i + 1} 条插入成功`)
        } else {
          console.warn(`[saveChanges] 第 ${i + 1} 行没有有效数据，跳过插入`)
        }
      } catch (err: any) {
        errorCount++
        errors.push(`新增第 ${i + 1} 行失败: ${err?.message || err}`)
        console.error(`[saveChanges] 第 ${i + 1} 条插入失败:`, err)
      }
    }
    
    // 3. 处理修改操作（按行分组）
    const modifiedRowsMap = new Map<any, { col: string; newValue: any }[]>()
    for (const [, record] of modifiedCells.value) {
      if (!modifiedRowsMap.has(record.row)) {
        modifiedRowsMap.set(record.row, [])
      }
      modifiedRowsMap.get(record.row)!.push({ col: record.col, newValue: record.newValue })
    }
    
    for (const [row, changes] of modifiedRowsMap) {
      try {
        const setClause = changes
          .map(({ col, newValue }) => `\`${col}\` = ${escapeValue(newValue)}`)
          .join(', ')
        const whereClause = buildWhereClause(row, primaryKeys)
        const sql = `UPDATE \`${tableName}\` SET ${setClause} WHERE ${whereClause}`
        console.log('执行更新 SQL:', sql)
        await store.executeQuery(sql)
        successCount++
      } catch (err: any) {
        errorCount++
        errors.push(`更新失败: ${err?.message || err}`)
      }
    }
    
    // 清空编辑状态
    await clearSavedChanges()
    selectedRows.value.clear()
    selectedRows.value = new Set(selectedRows.value)
    selectedCell.value = null
    
    // 显示结果
    if (errorCount === 0) {
      ElMessage.success(`保存成功！共执行 ${successCount} 个操作`)
      // 刷新当前页数据
      await goToPage(currentPage.value)
    } else {
      ElMessage.warning(`部分操作失败：成功 ${successCount} 个，失败 ${errorCount} 个`)
      console.error('保存错误详情:', errors)
      // 刷新数据查看实际状态
      await goToPage(currentPage.value)
    }
    
  } catch (error: any) {
    if (error !== 'cancel') {
      console.error('保存失败:', error)
      ElMessage.error(`保存失败: ${error?.message || '未知错误'}`)
    }
  } finally {
    isLoading.value = false
  }
}

// 合并新增行到过滤后的数据
const displayTableData = computed(() => {
  const baseData = filteredTableData.value
  // 为新增行添加 __rowId（如果没有的话）
  const newRowsWithId = newRows.value.map((row, index) => {
    if (!row.__rowId) {
      row.__rowId = `new_${index}_${row.__tempId || Date.now()}`
    }
    return row
  })
  return [...baseData, ...newRowsWithId]
})

// ============================================================================
// 单元格编辑功能
// ============================================================================

// 加载列信息（用于获取字段类型）
async function loadColumnInfo() {
  if (!activeTab.value?.tableName) return
  try {
    tableColumnsInfo.value = await store.loadTableColumns(activeTab.value.tableName)
  } catch (error) {
    console.error('加载列信息失败:', error)
  }
}

// 当标签页变化时加载列信息
watch(activeTab, (tab) => {
  if (tab?.tableName) {
    loadColumnInfo()
  }
}, { immediate: true })

// 判断某个单元格是否正在编辑
function isEditing(rowIndex: number, col: string): boolean {
  return editingCell.value?.rowIndex === rowIndex && editingCell.value?.col === col
}

// 获取单元格的唯一标识（用于修改记录）
function getCellKey(rowIndex: number, col: string): string {
  return `${rowIndex}_${col}`
}

// 判断单元格是否被修改过
function isCellModified(rowIndex: number, col: string): boolean {
  return modifiedCells.value.has(getCellKey(rowIndex, col))
}

// 根据列名获取列信息
function getColumnInfo(col: string): ColumnInfo | undefined {
  return tableColumnsInfo.value.find(c => c.name === col)
}

// 获取列类型标签（用于 placeholder）
function getColumnTypeLabel(col: string): string {
  const colInfo = getColumnInfo(col)
  if (!colInfo) return '输入值'
  return colInfo.type || '输入值'
}

// 判断字段类型
function getFieldType(col: string): 'number' | 'boolean' | 'date' | 'datetime' | 'text' {
  const colInfo = getColumnInfo(col)
  if (!colInfo) return 'text'
  
  const type = colInfo.type.toLowerCase()
  
  // 数值类型
  if (/^(int|integer|smallint|mediumint|bigint|tinyint|float|double|decimal|numeric|real)/.test(type)) {
    return 'number'
  }
  
  // 布尔类型
  if (/^(bool|boolean|bit)/.test(type)) {
    return 'boolean'
  }
  
  // 日期时间类型
  if (/^(datetime|timestamp)/.test(type)) {
    return 'datetime'
  }
  
  // 日期类型
  if (/^(date)/.test(type)) {
    return 'date'
  }
  
  // 默认为文本
  return 'text'
}

// 根据字段类型获取对应的编辑器组件
function getEditorComponent(col: string) {
  const fieldType = getFieldType(col)
  
  switch (fieldType) {
    case 'number':
      return ElInputNumber
    case 'boolean':
      return ElSwitch
    case 'date':
    case 'datetime':
      return ElDatePicker
    default:
      return ElInput
  }
}

// 根据字段类型获取编辑器的额外属性
function getEditorProps(col: string): Record<string, any> {
  const fieldType = getFieldType(col)
  const colInfo = getColumnInfo(col)
  
  switch (fieldType) {
    case 'number':
      return {
        controls: false,
        class: 'cell-number-editor'
      }
    case 'boolean':
      return {
        'active-text': '是',
        'inactive-text': '否'
      }
    case 'datetime':
      return {
        type: 'datetime',
        format: 'YYYY-MM-DD HH:mm:ss',
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
        placeholder: '选择日期时间'
      }
    case 'date':
      return {
        type: 'date',
        format: 'YYYY-MM-DD',
        valueFormat: 'YYYY-MM-DD',
        placeholder: '选择日期'
      }
    default:
      // 文本类型，根据长度判断是否使用 textarea
      const type = colInfo?.type?.toLowerCase() || ''
      if (/^(text|mediumtext|longtext|blob|mediumblob|longblob)/.test(type)) {
        return {
          type: 'textarea',
          rows: 3,
          resize: 'vertical'
        }
      }
      return {}
  }
}

// 批量编辑相关状态
const isBatchEditing = ref(false)
const batchEditingBackup = ref<Map<string, any>>(new Map()) // key -> oldValue
let batchEditingWatcher: any = null

// 开始编辑单元格
function startEditing(rowIndex: number, row: any, col: string, initialValue: any = undefined) {
  // 如果是删除的行，不允许编辑
  if (deletedRows.value.includes(row)) {
    ElMessage.warning('该行已被标记删除，无法编辑')
    return
  }
  
  // 保存当前编辑的单元格信息（使用索引标识）
  editingCell.value = { rowIndex, col }
  editingRow.value = row  // 保存行对象引用，用于后续更新数据
  
  // 获取当前值
  const currentValue = row[col]
  
  // 如果提供了初始值，直接使用
  if (initialValue !== undefined) {
    editingValue.value = initialValue
  } else {
    // 根据类型处理初始值
    const fieldType = getFieldType(col)
    if (fieldType === 'boolean') {
      // 布尔值转换
      editingValue.value = currentValue === true || currentValue === 1 || currentValue === '1'
    } else {
      editingValue.value = currentValue
    }
  }

  // 检查是否在批量选择范围内，如果是，开启实时同步模式
  const currentSelectionKey = makeCellKey(rowIndex, col)
  if (selectedCells.value.has(currentSelectionKey)) {
    isBatchEditing.value = true
    batchEditingBackup.value.clear()
    
    // 备份所有选中单元格的原始值
    for (const [key, cell] of selectedCells.value) {
      batchEditingBackup.value.set(key, cell.row[cell.col])
    }
    
    // 开启 watcher，实时同步输入值到所有选中单元格
    // 这提供了极佳的用户反馈
    batchEditingWatcher = watch(editingValue, (newVal) => {
      // 遍历所有选中的单元格，同步更新数据（直接操作响应式 row 对象）
      for (const cell of selectedCells.value.values()) {
        cell.row[cell.col] = newVal
      }
    })
  } else {
    isBatchEditing.value = false
  }
  
  // 聚焦逻辑：使用多次 nextTick 和 setTimeout 确保 Element Plus 组件完全渲染
  const focusEditor = () => {
    // 将光标移动到文本末尾的辅助函数
    const moveCursorToEnd = (input: HTMLInputElement | HTMLTextAreaElement) => {
      input.focus()
      // 将光标移动到文本末尾
      const len = input.value?.length || 0
      input.setSelectionRange(len, len)
    }
    
    // 方案1：使用 ref 引用
    if (cellEditorRef.value) {
      // Element Plus 组件的聚焦方式
      if (typeof cellEditorRef.value.focus === 'function') {
        cellEditorRef.value.focus()
        // 尝试获取内部 input 并移动光标到末尾
        if (cellEditorRef.value.$el) {
          const input = cellEditorRef.value.$el.querySelector('input, textarea') as HTMLInputElement | HTMLTextAreaElement
          if (input) {
            const len = input.value?.length || 0
            input.setSelectionRange(len, len)
          }
        }
        return true
      } else if (cellEditorRef.value.$el) {
        const input = cellEditorRef.value.$el.querySelector('input, textarea') as HTMLInputElement | HTMLTextAreaElement
        if (input) {
          moveCursorToEnd(input)
          return true
        }
      }
    }
    
    // 方案2：直接从 DOM 查找编辑器
    const editContainer = document.querySelector('.cell-edit-container')
    if (editContainer) {
      const input = editContainer.querySelector('input, textarea') as HTMLInputElement | HTMLTextAreaElement
      if (input) {
        moveCursorToEnd(input)
        return true
      }
    }
    
    return false
  }
  
  // 多次尝试聚焦，确保成功
  nextTick(() => {
    if (!focusEditor()) {
      setTimeout(() => {
        if (!focusEditor()) {
          setTimeout(focusEditor, 100)
        }
      }, 50)
    }
  })
}

// 取消编辑
function handleEditCancel() {
  // 如果是批量编辑，需要回滚所有单元格的值
  if (isBatchEditing.value) {
    if (batchEditingWatcher) {
      batchEditingWatcher() // 停止 watch
      batchEditingWatcher = null
    }
    
    // 从备份中恢复值
    for (const [key, val] of batchEditingBackup.value) {
      const cell = selectedCells.value.get(key)
      if (cell) {
        cell.row[cell.col] = val
      }
    }
    
    isBatchEditing.value = false
    batchEditingBackup.value.clear()
  }

  editingCell.value = null
  editingRow.value = null
  editingValue.value = null
}

// 确认编辑（回车）
function handleEditConfirm() {
  applyEdit()
}

// 失去焦点时保存
function handleEditBlur() {
  // 延迟一下，避免点击其他元素时产生问题
  setTimeout(() => {
    if (editingCell.value) {
      applyEdit()
    }
  }, 100)
}

// 判断两个值是否相等（考虑类型转换）
function isValueEqual(a: any, b: any): boolean {
  // 完全相同
  if (a === b) return true
  
  // null/undefined 处理
  if (a == null && b == null) return true
  if (a == null || b == null) return false
  
  // 空字符串与 null 视为相等
  if ((a === '' && b === null) || (a === null && b === '')) return true
  
  // 转换为字符串比较（处理数字和字符串的差异）
  const strA = String(a).trim()
  const strB = String(b).trim()
  
  return strA === strB
}

// 应用编辑
function applyEdit() {
  if (!editingCell.value || !editingRow.value) return
  
  const { rowIndex, col } = editingCell.value
  const newValue = editingValue.value
  
  // 停止批量编辑的 watcher
  if (isBatchEditing.value) {
    if (batchEditingWatcher) {
      batchEditingWatcher()
      batchEditingWatcher = null
    }
  }
  
  // 确定目标单元格列表
  let targetCells: Array<{rowIndex: number, col: string, row: any}> = []
  
  if (isBatchEditing.value) {
    targetCells = Array.from(selectedCells.value.values())
  } else {
    // 否则只应用到当前单元格
    targetCells = [{ rowIndex, col, row: editingRow.value }]
  }
  
  let changesCount = 0
  
  // 批量应用修改（记录修改日志）
  targetCells.forEach(cell => {
    const { rowIndex, col, row } = cell
    // 注意：如果是在 batch editing，row[col] 已经是新值了
    // 所以我们需要从 backup 中获取原始值来判断是否有实质变化，或者直接用备份作为 oldValue
    // 如果不是 batch editing，row[col] 还没有变
    
    let oldValue
    if (isBatchEditing.value) {
      const key = makeCellKey(rowIndex, col)
      oldValue = batchEditingBackup.value.get(key)
    } else {
      oldValue = row[col]
    }
    
    // 值没有变化则跳过
    if (isValueEqual(oldValue, newValue)) return
    
    // 更新行数据（如果是 single edit，这里需要更新；如果是 batch edit，已经在 watch 中更新了，但为了保险再赋值一次）
    row[col] = newValue
    
    // 记录修改
    const cellKey = getCellKey(rowIndex, col)
    if (modifiedCells.value.has(cellKey)) {
      // 已有修改记录，只更新 newValue
      const record = modifiedCells.value.get(cellKey)!
      record.newValue = newValue
      
      // 如果新值等于原始值，移除修改记录
      if (isValueEqual(record.oldValue, newValue)) {
        modifiedCells.value.delete(cellKey)
      }
    } else {
      // 新增修改记录
      modifiedCells.value.set(cellKey, {
        row,
        col,
        oldValue,
        newValue
      })
    }
    changesCount++
  })

  // 如果执行了批量修改，给出提示
  if (targetCells.length > 1 && changesCount > 0) {
    ElMessage.success(`已同时修改选中列的 ${changesCount} 个单元格`)
  }
  
  // 清除状态
  if (isBatchEditing.value) {
    isBatchEditing.value = false
    batchEditingBackup.value.clear()
  }
  
  editingCell.value = null
  editingRow.value = null
  editingValue.value = null
}


</script>

<style scoped>
.results-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: transparent; /* 改为透明，使用外部容器背景 */
  overflow: hidden;
}

.results-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.result-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  background-color: var(--bg-secondary);
  border-bottom: 1px solid var(--divider-color);
  min-height: 48px;
  gap: 16px;
}

.toolbar-section {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pagination-capsule {
  display: flex;
  align-items: center;
  background-color: var(--bg-tertiary);
  padding: 0 4px;
  border-radius: var(--radius-full);
  border: 1px solid var(--divider-color);
  height: 32px;
  gap: 0;
}

.inner-divider {
  height: 14px;
  margin: 0 8px;
  border-color: var(--divider-color);
  opacity: 0.5;
}

.section-divider {
  height: 16px;
  margin: 0 8px;
  border-color: var(--divider-color);
  opacity: 0.6;
}

.action-group {
  display: flex;
  align-items: center;
  gap: 2px;
  background-color: var(--bg-tertiary);
  padding: 2px;
  border-radius: var(--radius-small);
}

.stats-group {
  display: flex;
  align-items: center;
  gap: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: var(--text-tertiary);
}

.stat-item {
  display: flex;
  align-items: center;
  white-space: nowrap;
}

.status-tag {
  height: 22px;
  padding: 0 8px;
  border-radius: 4px;
}

/* 分页组件优化 */
.page-size-picker {
  display: flex;
  align-items: center;
  padding-right: 2px;
}

.page-size-integrated {
  width: 76px;
}

.page-size-integrated :deep(.el-input__wrapper) {
  background-color: transparent !important;
  box-shadow: none !important;
  padding: 0 4px !important;
}

.page-size-integrated :deep(.el-input__inner) {
  text-align: center;
  font-weight: 600;
  color: var(--text-primary);
}

.pagination-pills {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pill-btn {
  padding: 4px !important;
  height: 26px !important;
  width: 26px !important;
  border: none !important;
  background: transparent !important;
  color: var(--text-secondary) !important;
  border-radius: 4px !important;
}

.pill-btn:hover:not(:disabled) {
  background: var(--bg-tertiary) !important;
  color: var(--color-primary) !important;
}

.pill-display {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 500;
}

.pill-input {
  width: 32px;
  height: 22px;
  border: 1px solid var(--divider-color);
  background: var(--bg-secondary);
  color: var(--color-primary);
  border-radius: 4px;
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  outline: none;
  transition: all 0.2s;
  appearance: none;
  -moz-appearance: textfield;
}

.pill-input::-webkit-outer-spin-button,
.pill-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.pill-input:focus {
  border-color: var(--color-primary);
  background-color: var(--bg-primary);
  box-shadow: 0 0 0 2px rgba(var(--color-primary-rgb), 0.1);
}

.pill-sep {
  opacity: 0.4;
  font-size: 11px;
}

.pill-total {
  font-size: 12px;
  color: var(--text-tertiary);
  cursor: pointer;
  min-width: 20px;
  text-align: center;
}

.pill-total:hover {
  color: var(--color-primary);
}

.action-icon-btn {
  width: 28px !important;
  height: 28px !important;
  padding: 0 !important;
  border: none !important;
  background: transparent !important;
  color: var(--text-secondary);
  transition: all 0.2s;
}

.action-icon-btn:hover:not(:disabled) {
  background-color: var(--bg-secondary) !important;
  color: var(--color-primary);
  transform: translateY(-1px);
}

.save-btn.is-active {
  color: var(--color-primary);
  background-color: rgba(var(--color-primary-rgb), 0.1) !important;
}

.hero-tag.success {
  background-color: rgba(16, 185, 129, 0.1);
  color: var(--color-success);
  border-color: rgba(16, 185, 129, 0.2);
  border-radius: var(--radius-small);
  font-weight: 600;
}

.table-wrapper {
  flex: 1;
  position: relative;
  background-color: var(--bg-primary);
  min-height: 200px;
  overflow: hidden;
  /* 拖选时禁止选中文本 */
  user-select: none;
  -webkit-user-select: none;
}

/* 拖选时的光标样式 */
.table-wrapper:active {
  cursor: default;
}

.hero-table :deep(th.el-table__cell) {
  background-color: var(--bg-secondary);
  color: var(--text-secondary);
  font-weight: 600;
  font-size: 11px;
  padding: 12px 0;
}

.hero-table :deep(.el-table__row) {
  cursor: pointer;
}

.hero-table :deep(.row-index-column) {
  padding: 0 !important;
  background-color: var(--bg-tertiary) !important;
  border-right: 1px solid var(--divider-color) !important;
  position: relative;
}

.row-index-cell {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: var(--text-tertiary);
  cursor: pointer;
  transition: all 0.2s;
  user-select: none;
}

.row-index-cell:hover {
  color: var(--color-primary);
}

.hero-table :deep(.el-table__row.selected-row .row-index-column) {
  background-color: rgba(var(--color-primary-rgb), 0.2) !important;
  color: var(--color-primary) !important;
  border-right-color: var(--color-primary) !important;
}

.hero-table :deep(.el-table__cell:first-child) {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: var(--text-tertiary);
}

.empty-state {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px;
  text-align: center;
  color: var(--text-tertiary);
}

.empty-icon {
  opacity: 0.3;
  margin-bottom: 20px;
}

.animate-pulse {
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 0.3; }
  50% { opacity: 0.15; }
}

.cell-null {
  color: var(--text-tertiary);
  font-style: italic;
  font-size: 12px;
}

.cell-number {
  color: var(--color-primary);
  font-family: 'JetBrains Mono', monospace;
}

/* 选中整行时的样式（点击 # 列）：主题蓝色背景 + 白色文字 + 白色边框 */
.hero-table :deep(.el-table__row.is-row-selected),
.hero-table :deep(.el-table__row.is-row-selected td.el-table__cell) {
  background-color: var(--color-primary) !important;
  color: #ffffff !important;
}

.hero-table :deep(.el-table__row.is-row-selected td.el-table__cell) {
  border-top: 2px solid #ffffff !important;
  border-bottom: 2px solid #ffffff !important;
}

.hero-table :deep(.el-table__row.is-row-selected td.el-table__cell:first-child) {
  border-left: 2px solid #ffffff !important;
}

.hero-table :deep(.el-table__row.is-row-selected td.el-table__cell:last-child) {
  border-right: 2px solid #ffffff !important;
}

/* 选中单元格对应的行背景：主题蓝色 + 白色边框 */
.hero-table :deep(.el-table__row.is-cell-selected-row),
.hero-table :deep(.el-table__row.is-cell-selected-row td.el-table__cell) {
  background-color: var(--color-primary) !important;
  color: #ffffff !important;
}

.hero-table :deep(.el-table__row.is-cell-selected-row td.el-table__cell) {
  border-top: 2px solid #ffffff !important;
  border-bottom: 2px solid #ffffff !important;
}

.hero-table :deep(.el-table__row.is-cell-selected-row td.el-table__cell:first-child) {
  border-left: 2px solid #ffffff !important;
}

.hero-table :deep(.el-table__row.is-cell-selected-row td.el-table__cell:last-child) {
  border-right: 2px solid #ffffff !important;
}

/* 选中单元格本身的样式：边框 + 半透明背景形成对比 */
.hero-table :deep(.el-table__body-wrapper td.el-table__cell.is-cell-selected),
.hero-table :deep(td.el-table__cell.is-cell-selected) {
  outline: 2px solid #ffffff !important;
  outline-offset: -2px;
  background-color: rgba(255, 255, 255, 0.2) !important;
  position: relative;
  z-index: 10;
}

/* 批量选中单元格的样式：使用绿色边框区分 */
.hero-table :deep(.el-table__body-wrapper td.el-table__cell.is-cell-batch-selected),
.hero-table :deep(td.el-table__cell.is-cell-batch-selected) {
  outline: 2px solid var(--el-color-success, #67c23a) !important;
  outline-offset: -2px;
  background-color: rgba(103, 194, 58, 0.15) !important;
  position: relative;
  z-index: 10;
}

/* 批量选中单元格的文字颜色 */
.hero-table :deep(td.el-table__cell.is-cell-batch-selected .cell-display) {
  color: var(--el-color-success, #67c23a) !important;
}

/* 修正 # 列在行选中时的样式：与整行保持一致 */
.hero-table :deep(.el-table__row.is-row-selected .row-index-column),
.hero-table :deep(.el-table__row.is-cell-selected-row .row-index-column) {
  background-color: var(--color-primary) !important;
  color: #ffffff !important;
}

/* # 列中的数字在选中时变白色 */
.hero-table :deep(.el-table__row.is-row-selected .row-index-cell),
.hero-table :deep(.el-table__row.is-cell-selected-row .row-index-cell) {
  color: #ffffff !important;
}

/* 让单元格内的数字/NULL在选中行或单元格时保持颜色（或者变白，如果背景很深的话） */
/* 这里我们使用了半透明背景，所以文字颜色可以保持默认或稍作调整 */
.hero-table :deep(td.el-table__cell.is-cell-selected .cell-number),
.hero-table :deep(td.el-table__cell.is-cell-selected .cell-null) {
  color: var(--color-primary) !important;
}

/* 让普通单元格显示为可点击，悬停时高亮 */
.hero-table :deep(.el-table__row td.el-table__cell) {
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.hero-table :deep(.el-table__row:not(.is-row-selected):not(.is-cell-selected-row) td.el-table__cell:not(.row-index-column):hover) {
  background-color: rgba(var(--color-primary-rgb), 0.08) !important;
}

.mr-1 { margin-right: 4px; }

/* 搜索框样式优化 */
.search-box {
  margin-right: 8px;
  display: flex;
  align-items: center;
}

.search-input {
  width: 180px;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.search-input:hover {
  width: 220px;
}

.search-input :deep(.el-input__wrapper) {
  background-color: var(--bg-tertiary);
  box-shadow: none;
  border: 1px solid var(--border-color);
  padding: 0 12px;
  border-radius: var(--radius-small);
  transition: all 0.3s ease;
}

.search-input :deep(.el-input__wrapper:hover) {
  border-color: var(--color-primary);
  opacity: 0.9;
}

.search-input.is-focus {
  width: 320px;
}

.search-input :deep(.el-input__wrapper.is-focus) {
  background-color: var(--bg-secondary);
  border-color: var(--color-primary);
  box-shadow: 
    0 0 0 1px var(--color-primary) inset,
    0 0 0 4px rgba(var(--color-primary-rgb), 0.15);
}

.search-input :deep(.el-input__inner) {
  height: 28px;
  font-size: 13px;
}

.search-input :deep(.el-input__prefix) {
  color: var(--color-primary);
  font-weight: bold;
}

/* 高亮样式 */
:deep(.highlight-mark) {
  background-color: rgba(255, 235, 59, 0.4);
  color: inherit;
  padding: 0 2px;
  border-radius: 2px;
  margin: 0 -2px;
}

/* 自定义斑马纹：仅在非选中行显示 */
.hero-table :deep(.el-table__row:nth-child(even):not(.is-row-selected):not(.is-cell-selected-row):not(.is-new-row):not(.is-deleted-row) td) {
  background-color: rgba(0, 0, 0, 0.02) !important;
}

/* 数据编辑按钮样式 */
.edit-actions {
  gap: 2px;
}

.add-btn:not(:disabled):hover {
  border-color: var(--color-success) !important;
  color: var(--color-success) !important;
  background-color: rgba(16, 185, 129, 0.1) !important;
}

.delete-btn:not(:disabled):hover {
  border-color: var(--color-danger, #f56c6c) !important;
  color: var(--color-danger, #f56c6c) !important;
  background-color: rgba(245, 108, 108, 0.1) !important;
}

.save-btn:not(:disabled) {
  color: var(--color-primary) !important;
}

.save-btn:not(:disabled):hover {
  border-color: var(--color-primary) !important;
  background-color: rgba(var(--color-primary-rgb, 37, 99, 235), 0.1) !important;
}

/* 新增行样式 */
.hero-table :deep(.el-table__row.is-new-row td) {
  background-color: rgba(16, 185, 129, 0.15) !important;
  border-left: 3px solid var(--color-success) !important;
}

.hero-table :deep(.el-table__row.is-new-row:hover td) {
  background-color: rgba(16, 185, 129, 0.25) !important;
}

/* 待删除行样式 */
.hero-table :deep(.el-table__row.is-deleted-row td) {
  background-color: rgba(245, 108, 108, 0.15) !important;
  text-decoration: line-through;
  opacity: 0.7;
  border-left: 3px solid var(--color-danger, #f56c6c) !important;
}

.hero-table :deep(.el-table__row.is-deleted-row:hover td) {
  background-color: rgba(245, 108, 108, 0.25) !important;
}

/* ============================================================================ */
/* 单元格编辑样式 */
/* ============================================================================ */

/* 单元格显示容器 */
.cell-display {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 20px;
  cursor: text;
  padding: 2px 0;
}

.cell-display:hover {
  background-color: rgba(var(--color-primary-rgb, 37, 99, 235), 0.05);
  border-radius: 4px;
}

/* 修改过的单元格 */
.cell-display.is-modified {
  background-color: rgba(255, 193, 7, 0.15);
  border-radius: 4px;
  padding: 2px 4px;
  margin: -2px -4px;
}

.modified-icon {
  color: var(--color-warning, #e6a23c);
  flex-shrink: 0;
}

/* 编辑容器 */
.cell-edit-container {
  display: flex;
  align-items: center;
  width: 100%;
}

/* 通用编辑器样式 */
.cell-editor {
  width: 100% !important;
}

.cell-editor :deep(.el-input__wrapper) {
  border: 2px solid var(--color-primary) !important;
  box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb, 37, 99, 235), 0.15) !important;
  border-radius: 4px;
  background-color: var(--bg-primary);
  padding: 4px 8px;
}

.cell-editor :deep(.el-input__inner) {
  font-size: 13px;
}

/* 数字编辑器 */
.cell-number-editor {
  width: 100% !important;
}

.cell-number-editor :deep(.el-input__wrapper) {
  border: 2px solid var(--color-primary) !important;
  box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb, 37, 99, 235), 0.15) !important;
  border-radius: 4px;
}

/* 日期选择器 */
.cell-editor.el-date-editor {
  --el-date-editor-width: 100%;
}

.cell-editor.el-date-editor :deep(.el-input__wrapper) {
  border: 2px solid var(--color-primary) !important;
  box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb, 37, 99, 235), 0.15) !important;
}

/* 开关组件 */
.cell-editor.el-switch {
  --el-switch-on-color: var(--color-primary);
}

/* 文本区域 */
.cell-editor :deep(.el-textarea__inner) {
  border: 2px solid var(--color-primary) !important;
  box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb, 37, 99, 235), 0.15) !important;
  border-radius: 4px;
  font-size: 13px;
  padding: 8px;
}

/* 批量赋值弹窗样式 */
.batch-fill-content {
  padding: 8px 0;
}

.batch-fill-hint {
  margin-bottom: 16px;
  color: var(--text-secondary);
  font-size: 14px;
}

.batch-fill-hint strong {
  color: var(--el-color-success, #67c23a);
  font-weight: 600;
}

.batch-fill-tip {
  margin-top: 12px;
  font-size: 12px;
  color: var(--text-tertiary);
}
</style>
