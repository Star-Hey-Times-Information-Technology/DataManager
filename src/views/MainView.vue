<template>
  <div class="main-view">
    <el-container v-if="activeConnectionId" class="editor-container">
      <el-aside :width="isDbExplorerCollapsed ? '48px' : '280px'" class="database-panel">
        <div class="db-panel-header" :class="{ collapsed: isDbExplorerCollapsed }">
          <span v-if="!isDbExplorerCollapsed" class="panel-title">数据库</span>
          <el-button 
            class="collapse-btn" 
            text 
            @click="isDbExplorerCollapsed = !isDbExplorerCollapsed"
          >
            <el-icon>
              <component :is="isDbExplorerCollapsed ? ChevronRightIcon : ChevronLeftIcon" />
            </el-icon>
          </el-button>
        </div>
        <div class="db-explorer-wrapper" v-show="!isDbExplorerCollapsed">
          <DatabaseExplorer />
        </div>
      </el-aside>
      
      <el-container direction="vertical" class="main-workspace">
        <div class="results-workspace-container" :style="{ height: topPanelHeight + 'px' }">
          <!-- 标签栏 -->
          <div v-if="openedTabs.length > 0" class="tabs-bar">
            <div class="tabs-scroll">
              <div 
                v-for="tab in openedTabs" 
                :key="tab.id"
                :class="['tab-item', { active: tab.id === activeTabId }]"
                @click="handleTabClick(tab.id)"
              >
                <div class="tab-content">
                  <el-icon class="tab-icon">
                    <GridIcon v-if="tab.type === 'table'" :size="14" />
                    <EyeIcon v-else :size="14" />
                  </el-icon>
                  <div class="tab-text">
                    <template v-if="shouldShowDbPrefix(tab.title)">
                      <span class="tab-db">{{ tab.databaseName }}</span>
                      <span class="tab-sep">.</span>
                    </template>
                    <span class="tab-title">{{ tab.title }}</span>
                  </div>
                  <span v-if="tab.result" class="tab-count">{{ tab.result.rowCount }}</span>
                </div>
                <div class="tab-close-wrapper" @click.stop="handleTabClose(tab.id)">
                  <el-icon class="tab-close">
                    <XIcon :size="14" />
                  </el-icon>
                </div>
              </div>
            </div>
            <div class="tabs-actions">
              <el-tooltip content="关闭所有标签" placement="bottom">
                <el-button 
                  v-if="openedTabs.length > 1"
                  class="close-all-btn" 
                  text 
                  @click="handleCloseAllTabs"
                >
                  <el-icon><XIcon :size="14" /></el-icon>
                </el-button>
              </el-tooltip>
            </div>
          </div>
          
          <el-main class="results-panel-main">
            <ResultsPanel />
          </el-main>
        </div>
        
        <!-- 可拖拽分隔条 -->
        <div 
          class="resize-handle"
          @mousedown="startResize"
        >
          <div class="resize-line"></div>
        </div>
        
        <div class="console-footer" :style="{ height: bottomPanelHeight + 'px' }">
          <div class="console-tabs-wrapper glass-effect">
            <el-tabs v-model="activeConsoleTab" class="console-tabs">
              <el-tab-pane name="editor">
                <template #label>
                  <div class="tab-label">
                    <el-icon><CodeIcon :size="16" /></el-icon>
                    <span>SQL 编辑器</span>
                  </div>
                </template>
                <SqlEditor />
              </el-tab-pane>
              
              <el-tab-pane name="history">
                <template #label>
                  <div class="tab-label">
                    <el-icon><HistoryIcon :size="16" /></el-icon>
                    <span>查询历史</span>
                  </div>
                </template>
                <QueryHistory />
              </el-tab-pane>
              
              <el-tab-pane name="messages">
                <template #label>
                  <div class="tab-label">
                    <el-icon><MessageSquareIcon :size="16" /></el-icon>
                    <span>系统消息</span>
                    <el-badge 
                      v-if="store.hasUnreadErrors" 
                      is-dot 
                      class="message-dot"
                    />
                  </div>
                </template>
                <div class="messages-container">
                  <div v-if="store.errorLogs.length === 0" class="empty-messages">
                    <el-empty description="暂无系统消息" :image-size="80" />
                  </div>
                  <div v-else class="messages-list">
                    <div 
                      v-for="log in store.errorLogs" 
                      :key="log.id" 
                      class="message-item error"
                    >
                      <div class="message-header">
                        <span class="message-time">{{ formatTime(log.timestamp) }}</span>
                        <span v-if="log.connectionName" class="message-conn">{{ log.connectionName }}</span>
                      </div>
                      <div class="message-content">
                        <span class="message-type-tag">ERROR</span>
                        {{ log.message }}
                      </div>
                      <div v-if="log.sql" class="message-sql">
                        <code>{{ log.sql }}</code>
                      </div>
                    </div>
                  </div>
                </div>
              </el-tab-pane>
            </el-tabs>
          </div>
        </div>
      </el-container>

      <!-- 右侧 AI 助手侧边栏 -->
      <div 
        class="ai-sidebar-panel" 
        :style="{ width: aiStore.isSidebarOpen ? aiSidebarWidth + 'px' : '0' }"
        :class="{ open: aiStore.isSidebarOpen }"
      >
        <div class="resize-handle-vertical" @mousedown="startAiResize"></div>
        <div class="ai-panel-content">
          <div class="ai-header">
            <span class="ai-title">
              <el-icon><SparklesIcon :size="16" /></el-icon>
              AI 智能助手
            </span>
            <el-button text class="close-btn" @click="aiStore.toggleSidebar">
              <el-icon><XIcon :size="16" /></el-icon>
            </el-button>
          </div>
          <div class="ai-body">
            <AiChat />
          </div>
        </div>
      </div>
    </el-container>
    
    <div v-else class="welcome-screen">
      <el-empty description="请选择或新建数据库连接">
        <el-button type="primary" @click="openNewConnection">
          新建连接
        </el-button>
      </el-empty>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { ChevronLeft as ChevronLeftIcon, ChevronRight as ChevronRightIcon, Code as CodeIcon, History as HistoryIcon, MessageSquare as MessageSquareIcon, Grid as GridIcon, Eye as EyeIcon, X as XIcon, Sparkles as SparklesIcon } from 'lucide-vue-next'
import { useConnectionStore } from '@/stores/connection'
import DatabaseExplorer from '../components/DatabaseExplorer.vue'
import SqlEditor from '../components/SqlEditor.vue'
import ResultsPanel from '../components/ResultsPanel.vue'
import QueryHistory from '../components/QueryHistory.vue'
import AiChat from '../components/AiChat.vue'
import { useAiChatStore } from '@/stores/aiChat'

const store = useConnectionStore()
const aiStore = useAiChatStore()
const activeConsoleTab = ref('editor')
const isDbExplorerCollapsed = ref(false)
const aiSidebarWidth = ref(400)

const activeConnectionId = computed(() => store.activeConnectionId)
const openedTabs = computed(() => store.openedTabs)
const activeTabId = computed(() => store.activeTabId)

// 判断是否需要显示数据库前缀（当打开的标签中存在同名表时显示）
const duplicateTitles = computed(() => {
  const titles = openedTabs.value.map(t => t.title)
  const duplicates = new Set<string>()
  const seen = new Set<string>()
  
  for (const title of titles) {
    if (seen.has(title)) {
      duplicates.add(title)
    }
    seen.add(title)
  }
  return duplicates
})

function shouldShowDbPrefix(title: string) {
  return duplicateTitles.value.has(title)
}

const formatTime = (date: Date) => {
  const timeStr = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(date)
  const ms = String(date.getMilliseconds()).padStart(3, '0')
  return `${timeStr}.${ms}`
}

// ============================================================================
// 可拖拽分隔条逻辑
// ============================================================================

const topPanelHeight = ref(500)
const bottomPanelHeight = ref(300)
const isResizing = ref(false)

const MIN_TOP_HEIGHT = 200
const MIN_BOTTOM_HEIGHT = 300

function initPanelHeights() {
  const container = document.querySelector('.main-workspace')
  if (container) {
    const totalHeight = container.clientHeight - 12
    topPanelHeight.value = Math.floor(totalHeight * 0.7)
    bottomPanelHeight.value = totalHeight - topPanelHeight.value
  }
}

function startResize() {
  isResizing.value = true
  document.addEventListener('mousemove', onResize)
  document.addEventListener('mouseup', stopResize)
  document.body.style.cursor = 'row-resize'
  document.body.style.userSelect = 'none'
}

function onResize(e: MouseEvent) {
  if (!isResizing.value) return
  const container = document.querySelector('.main-workspace')
  if (!container) return
  const containerRect = container.getBoundingClientRect()
  const totalHeight = containerRect.height - 12
  const mouseY = e.clientY - containerRect.top
  let newTopHeight = mouseY
  let newBottomHeight = totalHeight - newTopHeight
  if (newTopHeight < MIN_TOP_HEIGHT) {
    newTopHeight = MIN_TOP_HEIGHT
    newBottomHeight = totalHeight - newTopHeight
  }
  if (newBottomHeight < MIN_BOTTOM_HEIGHT) {
    newBottomHeight = MIN_BOTTOM_HEIGHT
    newTopHeight = totalHeight - newBottomHeight
  }
  topPanelHeight.value = newTopHeight
  bottomPanelHeight.value = newBottomHeight
}

function stopResize() {
  isResizing.value = false
  document.removeEventListener('mousemove', onResize)
  document.removeEventListener('mouseup', stopResize)
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
}

// ============================================================================
// AI 侧边栏调整大小
// ============================================================================

const isAiResizing = ref(false)
const MAX_AI_WIDTH = 1200
const MIN_AI_WIDTH = 300

function startAiResize() {
  isAiResizing.value = true
  document.addEventListener('mousemove', onAiResize)
  document.addEventListener('mouseup', stopAiResize)
  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
}

function onAiResize(e: MouseEvent) {
  if (!isAiResizing.value) return
  const container = document.querySelector('.editor-container')
  if (!container) return
  
  const containerRect = container.getBoundingClientRect()
  // 计算新宽度：容器右侧 - 鼠标X位置
  let newWidth = containerRect.right - e.clientX
  
  if (newWidth < MIN_AI_WIDTH) newWidth = MIN_AI_WIDTH
  if (newWidth > MAX_AI_WIDTH) newWidth = MAX_AI_WIDTH
  
  aiSidebarWidth.value = newWidth
}

function stopAiResize() {
  isAiResizing.value = false
  document.removeEventListener('mousemove', onAiResize)
  document.removeEventListener('mouseup', stopAiResize)
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
}

function onWindowResize() {
  initPanelHeights()
}

// ============================================================================
// 标签页操作
// ============================================================================

function handleTabClick(tabId: string) {
  store.switchTab(tabId)
}

function handleTabClose(tabId: string) {
  store.closeTab(tabId)
}

function handleCloseAllTabs() {
  store.closeAllTabs()
}

function openNewConnection() {
  const sidebar = document.querySelector('.sidebar-container')
  if (sidebar) {
    (sidebar as any).__vue_app__?.config?.globalProperties?.$el?.querySelector('.create-btn')?.click()
  }
}

watch(() => store.isExecuting, (executing) => {
  if (executing) {
    activeConsoleTab.value = 'editor'
  }
})

// 当有新错误产生时，仅显示红点提示，不自动切换页面
// （红点已通过 store.hasUnreadErrors 绑定，无需额外操作）

// 监听 Tab 切换，进入消息页时清除红点
// 监听 Tab 切换，进入消息页时清除红点
watch(activeConsoleTab, (newTab) => {
  if (newTab === 'messages') {
    store.markErrorsAsRead()
  }
})

// 监听 AI 历史侧边栏展开，自动调整宽度以防止压缩
watch(() => aiStore.isHistoryOpen, (isOpen) => {
  const historyWidth = 260
  if (isOpen) {
    aiSidebarWidth.value += historyWidth
  } else {
    aiSidebarWidth.value -= historyWidth
  }
})

onMounted(async () => {
  setTimeout(initPanelHeights, 100)
  window.addEventListener('resize', onWindowResize)
  
  if (store.activeConnectionId) {
    const config = store.getConnection(store.activeConnectionId)
    if (config) {
      try {
        await store.connectToDatabase(config)
      } catch (error) {
        console.error('自动连接失败:', error)
      }
    }
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', onWindowResize)
})
</script>

<style scoped>
.main-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.editor-container {
  height: 100%;
  gap: 0; 
  /* Removed gap:16px to handle spacing manually for cleaner resize areas */
}

.database-panel {
  background-color: var(--bg-secondary);
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
  z-index: 10;
}

.db-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--divider-color);
  flex-shrink: 0;
}

.db-panel-header.collapsed {
  justify-content: center;
  padding: 4px 0;
  border-bottom: none;
}

.panel-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.collapse-btn {
  padding: 4px !important;
  height: auto !important;
}

.db-explorer-wrapper {
  flex: 1;
  overflow: hidden;
}

.main-workspace {
  gap: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
}

.results-panel-main {
  padding: 0;
  height: auto;
  overflow: hidden;
}

.resize-handle {
  height: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: row-resize;
  flex-shrink: 0;
  position: relative;
  z-index: 10;
}

.resize-handle:hover .resize-line,
.resize-handle:active .resize-line {
  background-color: var(--color-primary);
  height: 4px;
}

.resize-line {
  width: 60px;
  height: 3px;
  background-color: var(--border-color);
  border-radius: 2px;
  transition: all 0.2s;
}

.console-footer {
  padding: 0;
  flex-shrink: 0;
}

.console-tabs-wrapper {
  height: 100%;
  background-color: var(--bg-secondary);
  border-top: 1px solid var(--border-color);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.console-tabs {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.console-tabs :deep(.el-tabs__header) {
  margin: 0;
  padding: 0 16px;
  background-color: var(--bg-secondary);
  border-bottom: 1px solid var(--divider-color);
}

.console-tabs :deep(.el-tabs__item.is-active) {
  color: var(--color-primary);
  font-weight: 700;
}

.console-tabs :deep(.el-tabs__active-bar) {
  background-color: var(--color-primary);
  height: 3px;
  border-radius: 3px;
}

.console-tabs :deep(.el-tabs__content) {
  flex: 1;
  padding: 0;
  overflow: hidden;
}

.console-tabs :deep(.el-tab-pane) {
  height: 100%;
}

.tab-label {
  display: flex;
  align-items: center;
  gap: 8px;
}

.messages-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.empty-messages {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.messages-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.message-item {
  padding: 12px;
  border-radius: var(--radius-medium);
  background-color: var(--bg-tertiary);
  border: 1px solid var(--border-color);
  transition: all 0.2s;
}

.message-item.error {
  border-left: 4px solid var(--color-danger);
}

.message-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 11px;
}

.message-time {
  color: var(--text-tertiary);
}

.message-conn {
  background-color: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
  padding: 0px 6px;
  border-radius: 4px;
}

.message-content {
  font-size: 13px;
  color: var(--text-primary);
  line-height: 1.5;
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.message-type-tag {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 3px;
  background-color: var(--color-danger);
  color: white;
  flex-shrink: 0;
}

.message-sql {
  margin-top: 8px;
  padding: 8px;
  background-color: rgba(0, 0, 0, 0.05);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-secondary);
  white-space: pre-wrap;
  word-break: break-all;
}

.message-dot :deep(.el-badge__content.is-fixed.is-dot) {
  right: -2px;
  top: 4px;
}

.welcome-screen {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.results-workspace-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
  overflow: hidden;
  min-height: 0;
}

/* ========== 标签栏样式优化 ========== */
.tabs-bar {
  display: flex;
  align-items: center;
  background-color: var(--bg-tertiary);
  padding: 0 12px;
  gap: 4px;
  flex-shrink: 0;
  height: 48px;
  border-bottom: 1px solid var(--divider-color);
}

.tabs-scroll {
  display: flex;
  flex: 1;
  height: 100%;
  overflow-x: auto;
  gap: 0;
  scrollbar-width: thin;
}

.tabs-scroll::-webkit-scrollbar {
  height: 2px;
}

.tab-item {
  display: flex;
  align-items: center;
  height: 100%;
  padding: 0 4px 0 16px;
  background-color: transparent;
  border-right: 1px solid var(--divider-color);
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  white-space: nowrap;
  position: relative;
  min-width: 120px;
  max-width: 240px;
}

.tab-item:last-child {
  border-right: none;
}

.tab-item:hover {
  background-color: rgba(var(--color-primary-rgb), 0.05);
}

.tab-item.active {
  background-color: var(--bg-secondary);
  box-shadow: none;
}

.tab-item.active::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background-color: var(--color-primary);
}

.tab-content {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.tab-text {
  display: flex;
  align-items: center;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-secondary);
}

.tab-item.active .tab-text {
  color: var(--color-primary);
  font-weight: 600;
}

.tab-db {
  color: var(--text-tertiary);
  font-size: 11px;
  opacity: 0.8;
}

.tab-sep {
  color: var(--text-tertiary);
  margin: 0 2px;
}

.tab-title {
  overflow: hidden;
  text-overflow: ellipsis;
}

.tab-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.tab-item.active .tab-icon {
  color: var(--color-primary);
}

.tab-count {
  font-size: 10px;
  background-color: var(--bg-tertiary);
  color: var(--text-tertiary);
  padding: 1px 6px;
  border-radius: 10px;
  font-weight: 600;
  flex-shrink: 0;
}

.tab-item.active .tab-count {
  background-color: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
}

.tab-close-wrapper {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  margin-left: 8px;
  transition: all 0.2s;
  opacity: 0.6;
}

.tab-close-wrapper:hover {
  background-color: var(--bg-tertiary);
  opacity: 1;
}

.tab-item.active .tab-close-wrapper:hover {
  background-color: rgba(var(--color-primary-rgb), 0.1);
}

.tab-close {
  color: var(--text-tertiary);
  transition: all 0.2s;
}

.tab-close-wrapper:hover .tab-close {
  color: var(--color-danger);
  transform: scale(1.1);
}

.tab-item.active .tab-close {
  color: var(--text-secondary);
}

.tabs-actions {
  display: flex;
  align-items: center;
  padding: 0 8px;
  height: 100%;
}

.close-all-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  color: var(--text-tertiary);
  border-radius: var(--radius-small);
}

.close-all-btn:hover {
  color: var(--color-danger);
  background-color: rgba(var(--color-danger-rgb, 244, 63, 94), 0.1) !important;
}
.action-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  color: var(--text-tertiary);
  border-radius: var(--radius-small);
  transition: all 0.2s;
}

.action-btn:hover {
  background-color: var(--bg-primary);
  color: var(--color-primary);
}

.action-btn.active {
  color: var(--color-primary);
  background-color: rgba(var(--color-primary-rgb), 0.1);
}

.divider-vertical {
  width: 1px;
  height: 16px;
  background-color: var(--divider-color);
  margin: 0 4px;
}

/* AI Sidebar Styles */
.ai-sidebar-panel {
  position: relative;
  height: 100%;
  background-color: var(--bg-secondary);
  border-left: 1px solid var(--border-color);
  display: flex;
  flex-direction: row;
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: visible;
  flex-shrink: 0;
  min-width: 420px;
  width: 0;
}

.ai-sidebar-panel.open {
  min-width: 420px;
}

.resize-handle-vertical {
  position: absolute;
  left: -4px;
  top: 0;
  bottom: 0;
  width: 8px;
  cursor: col-resize;
  z-index: 100;
  display: flex;
  justify-content: center;
}

.resize-handle-vertical:hover::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 3px;
  width: 2px;
  background-color: var(--color-primary);
  opacity: 0.5;
}

.ai-panel-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
  width: 100%;
}

.ai-header {
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid var(--divider-color);
  background-color: var(--bg-tertiary);
  flex-shrink: 0;
}

.ai-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: 8px;
}

.ai-title .el-icon {
  color: var(--color-primary);
}

.ai-body {
  flex: 1;
  overflow: hidden;
  background-color: var(--bg-primary);
  min-width: 0;
  width: 100%;
}

.close-btn {
  padding: 4px;
  height: auto;
  color: var(--text-tertiary);
}

.close-btn:hover {
  color: var(--text-primary);
}
</style>
