<template>
  <div 
    class="sql-editor-container glass-effect"
    v-loading="isExecuting"
    element-loading-text="正在执行查询..."
    element-loading-background="rgba(var(--bg-primary-rgb), 0.7)"
  >
    <div class="editor-toolbar">
      <div class="toolbar-left">
        <el-button-group class="hero-button-group">
          <el-button type="primary" :loading="isExecuting" @click="executeSql" class="run-btn">
            <template #icon>
              <el-icon v-if="!isExecuting"><PlayIcon :size="16" /></el-icon>
            </template>
            {{ isExecuting ? '执行中...' : '运行 (Ctrl+Enter)' }}
          </el-button>
          
          <el-tooltip content="格式化 SQL (Ctrl+Shift+F)" placement="top">
            <el-button @click="formatSql" class="icon-only-btn">
              <el-icon><Wand2Icon :size="16" /></el-icon>
            </el-button>
          </el-tooltip>
          
          <el-tooltip content="清空编辑器" placement="top">
            <el-button @click="clearEditor" class="icon-only-btn">
              <el-icon><EraserIcon :size="16" /></el-icon>
            </el-button>
          </el-tooltip>
        </el-button-group>
      </div>
      
      <div class="toolbar-right">
        <div class="db-selector-wrapper">
          <el-icon class="db-icon"><DatabaseIcon :size="14" /></el-icon>
          <el-select 
            v-model="selectedDatabase" 
            placeholder="选择数据库" 
            class="hero-select"
            @change="handleDatabaseChange"
          >
            <el-option v-for="db in databaseList" :key="db" :label="db" :value="db" />
          </el-select>
        </div>
      </div>
    </div>
    
    <div class="editor-wrapper">
      <div ref="editorRef" class="editor-content"></div>
    </div>
    
    <div class="status-bar">
      <div class="status-left">
        <div class="status-item">
          <span class="label">LINES</span>
          <span class="value">{{ lineCount }}</span>
        </div>
        <div class="status-item">
          <span class="label">CHARS</span>
          <span class="value">{{ charCount }}</span>
        </div>
      </div>
      
      <div class="status-right">
        <div v-if="executionTime !== null" class="status-item success">
          <el-icon><HistoryIcon :size="12" /></el-icon>
          <span>{{ executionTime }}ms</span>
        </div>
        <div v-if="errorMessage" class="status-item error">
          <el-tooltip :content="errorMessage" placement="top">
            <div class="error-content">
              <el-icon><AlertTriangleIcon :size="12" /></el-icon>
              <span>执行错误</span>
            </div>
          </el-tooltip>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api'
import { format } from 'sql-formatter'
import { ElMessage } from 'element-plus'
import { 
  Play as PlayIcon, 
  Wand2 as Wand2Icon, 
  Eraser as EraserIcon,
  Database as DatabaseIcon,
  History as HistoryIcon,
  AlertTriangle as AlertTriangleIcon
} from 'lucide-vue-next'
import { useConnectionStore } from '@/stores/connection'

const store = useConnectionStore()
const editorRef = ref<HTMLElement>()
let editor: monaco.editor.IStandaloneCodeEditor | null = null

const sql = computed({
  get: () => store.activeSql,
  set: (val) => { store.activeSql = val }
})
const executionTime = ref<number | null>(null)
const isExecuting = ref(false)
const errorMessage = ref('')

// 使用 store 的数据库列表和当前数据库
const databaseList = computed(() => store.databaseList)
const selectedDatabase = computed({
  get: () => store.currentDatabase,
  set: (val) => store.switchDatabase(val)
})

const charCount = computed(() => sql.value.length)
const lineCount = computed(() => sql.value.split('\n').length)

onMounted(() => {
  if (editorRef.value) {
    editor = monaco.editor.create(editorRef.value, {
      value: sql.value,
      language: 'sql',
      theme: 'vs-dark',
      minimap: { enabled: false },
      automaticLayout: true,
      fontSize: 14,
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      tabSize: 2,
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      lineNumbers: 'on',
      folding: true,
      renderLineHighlight: 'all',
      padding: { top: 12, bottom: 12 }
    })
    
    editor.onDidChangeModelContent(() => {
      sql.value = editor?.getValue() || ''
      errorMessage.value = ''
    })
    
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      executeSql()
    })
    
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, () => {
      formatSql()
    })
  }
})

onBeforeUnmount(() => {
  editor?.dispose()
})

watch(sql, (val) => {
  if (editor && editor.getValue() !== val) {
    editor.setValue(val)
  }
})

function handleDatabaseChange(database: string) {
  store.switchDatabase(database)
}

function formatSql() {
  try {
    const formatted = format(sql.value, { language: 'mysql' })
    sql.value = formatted
    ElMessage.success('格式化成功')
  } catch (e) {
    console.error('格式化失败:', e)
    ElMessage.error('格式化失败')
  }
}

function clearEditor() {
  sql.value = ''
  executionTime.value = null
  errorMessage.value = ''
  store.currentResult = null
}

async function executeSql() {
  const sqlText = sql.value.trim()
  if (!sqlText) {
    ElMessage.warning('请输入 SQL 语句')
    return
  }
  
  if (!store.activeConnectionId) {
    ElMessage.warning('请先连接数据库')
    return
  }
  
  if (!selectedDatabase.value) {
    ElMessage.warning('请选择数据库')
    return
  }
  
  try {
    const result = await store.executeQuery(sqlText, selectedDatabase.value)
    executionTime.value = result.executionTime
    ElMessage.success(`查询成功`)
  } catch (error: any) {
    // 错误处理已在 store 中记录，这里只需提示
    ElMessage.error(`执行失败: ${error.toString()}`)
  }
}

// 监听 store 中的状态变化
watch(() => store.isExecuting, (val) => {
  isExecuting.value = val
})

watch(() => store.executionError, (val) => {
  errorMessage.value = val || ''
})

watch(() => store.currentResult, (val) => {
  if (val) {
    executionTime.value = val.executionTime
  }
})

function setSql(newSql: string) {
  sql.value = newSql
}

defineExpose({ setSql })
</script>

<style scoped>
.sql-editor-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-primary);
  border-radius: var(--radius-large);
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.editor-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background-color: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
}

.hero-button-group {
  box-shadow: var(--shadow-sm);
  border-radius: var(--radius-medium);
  overflow: hidden;
}

.run-btn {
  font-weight: 600;
  padding: 0 20px;
}

.icon-only-btn {
  padding: 0 12px;
  background-color: var(--bg-primary);
  border-left: 1px solid var(--border-color);
}

.db-selector-wrapper {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  background-color: var(--bg-primary);
  border-radius: var(--radius-medium);
  border: 1px solid var(--border-color);
}

.db-icon {
  color: var(--text-secondary); /* 提升：从 var(--text-tertiary) 调整 */
}

.hero-select :deep(.el-input__wrapper) {
  box-shadow: none !important;
  background: transparent;
  padding: 0;
  height: 24px;
}

.editor-wrapper {
  flex: 1;
  position: relative;
  overflow: hidden;
}

.editor-content {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
}

.status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 16px;
  background-color: var(--bg-secondary);
  border-top: 1px solid var(--border-color);
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
}

.status-left, .status-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.status-item {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-tertiary);
}

.status-item .label {
  color: var(--text-tertiary);
  opacity: 0.7; /* 提升：从 0.5 调整为 0.7 */
  font-weight: 700;
}

.status-item .value {
  color: var(--text-primary); /* 提升：从 var(--text-secondary) 调整为 var(--text-primary) */
  font-weight: 600;
}

.status-item.success {
  color: var(--color-success);
}

.status-item.error {
  color: var(--color-danger);
  cursor: pointer;
}

.error-content {
  display: flex;
  align-items: center;
  gap: 4px;
}
</style>
