<template>
  <div class="ai-chat-container">
    <div class="chat-layout">
      <!-- 历史侧边栏 -->
      <div class="sidebar-wrapper" :style="{ width: sidebarCollapsed ? '0px' : '240px' }">
        <AiChatSidebar
          :conversations="store.conversations"
          :active-id="store.activeConversationId"
          @select="handleSelectConversation"
          @create="handleCreateConversation"
          @delete="handleDeleteConversation"
          @rename="handleRenameConversation"
          @collapse="sidebarCollapsed = true"
        />
      </div>

      <!-- 主对话区域 -->
      <div class="chat-main" :style="{ marginLeft: sidebarCollapsed ? '0' : '0' }">
        <!-- 侧边栏切换按钮 -->
        <button
          v-if="!sidebarCollapsed"
          class="sidebar-toggle"
          @click="sidebarCollapsed = true"
          title="收起历史"
        >
          <ChevronLeftIcon :size="16" />
        </button>
        <button
          v-else
          class="sidebar-toggle collapsed"
          @click="sidebarCollapsed = false"
          title="展开历史"
        >
          <ChevronRightIcon :size="16" />
        </button>

        <!-- 消息列表 -->
        <div class="messages-container" ref="messagesContainerRef">
          <!-- 欢迎信息 -->
          <div v-if="store.activeMessages.length === 0" class="welcome-message">
            <div class="welcome-icon">
              <SparklesIcon :size="48" />
            </div>
            <h2>AI SQL 助手</h2>
            <p>用自然语言描述你想查询的数据，我会帮你生成 SQL 语句</p>
            
            <div class="suggestions">
              <div class="suggestion-item" @click="sendSuggestion('查询所有用户信息')">
                <DatabaseIcon :size="16" />
                <span>查询所有用户信息</span>
              </div>
              <div class="suggestion-item" @click="sendSuggestion('统计每个部门的平均工资')">
                <BarChartIcon :size="16" />
                <span>统计每个部门的平均工资</span>
              </div>
              <div class="suggestion-item" @click="sendSuggestion('查询最近7天的订单')">
                <ClockIcon :size="16" />
                <span>查询最近7天的订单</span>
              </div>
            </div>
          </div>

          <!-- 消息列表 -->
          <div v-else class="messages-list">
            <AiChatMessage
              v-for="message in store.activeMessages"
              :key="message.id"
              :message="message"
              :is-streaming="message.isStreaming && store.currentStreamingId === message.id"
              @insert="handleInsertSql"
              @execute="handleExecuteSql"
              @copy="handleCopySql"
            />
          </div>

          <!-- 加载指示器 -->
          <div v-if="store.isLoading" class="loading-indicator">
            <div class="typing-indicator">
              <span></span>
              <span></span>
              <span></span>
            </div>
          </div>
        </div>

        <!-- 输入区域 -->
        <div class="input-area">
          <AiChatInput
            v-model="inputMessage"
            :disabled="store.isLoading"
            :loading="store.isLoading"
            @send="handleSendMessage"
            @keydown="handleKeydown"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, nextTick, watch } from 'vue'
import {
  Sparkles as SparklesIcon,
  Database as DatabaseIcon,
  BarChart as BarChartIcon,
  Clock as ClockIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon
} from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import { useAiChatStore } from '@/stores/aiChat'
import { useConnectionStore } from '@/stores/connection'
import AiChatSidebar from './AiChatSidebar.vue'
import AiChatMessage from './AiChatMessage.vue'
import AiChatInput from './AiChatInput.vue'

const store = useAiChatStore()
const connectionStore = useConnectionStore()

const inputMessage = ref('')
const messagesContainerRef = ref<HTMLElement>()
const sidebarCollapsed = ref(false)

async function handleSendMessage() {
  const message = inputMessage.value.trim()
  if (!message || store.isLoading) return

  if (!store.settings.apiKey) {
    ElMessage.warning('请先在设置中配置 AI API Key')
    return
  }

  inputMessage.value = ''
  await store.sendMessage(message, await getSchemaContext())
  
  await nextTick()
  scrollToBottom()
}

async function getSchemaContext(): Promise<string> {
  if (!store.settings.autoInjectSchema) return ''

  const connectionId = connectionStore.activeConnectionId
  const database = connectionStore.currentDatabase

  if (!connectionId || !database) {
    return ''
  }

  try {
    const tables = await connectionStore.loadTables(connectionId, database)
    let context = `当前数据库: ${database}\n\n可用表:\n`

    for (const table of tables) {
      const columns = await connectionStore.loadColumns(connectionId, database, table.name)
      
      context += `\n${table.name}${table.comment ? ` (${table.comment})` : ''}:\n`
      
      for (const col of columns) {
        const pk = col.is_primary ? ' (主键)' : ''
        const nullable = col.nullable ? '' : ' NOT NULL'
        context += `  - ${col.name} ${col.col_type}${pk}${nullable}\n`
      }
    }

    return context
  } catch (error) {
    console.error('Failed to load schema context:', error)
    return ''
  }
}

function handleInsertSql(sql: string) {
  connectionStore.activeSql = sql
  ElMessage.success('已插入到编辑器')
}

async function handleExecuteSql(sql: string) {
  try {
    await connectionStore.executeQuery(sql, connectionStore.currentDatabase)
    ElMessage.success('执行成功')
  } catch (error: any) {
    ElMessage.error(error.message || '执行失败')
  }
}

async function handleCopySql(sql: string) {
  try {
    await navigator.clipboard.writeText(sql)
    ElMessage.success('已复制到剪贴板')
  } catch (error) {
    ElMessage.error('复制失败')
  }
}

function handleSelectConversation(id: string) {
  store.switchConversation(id)
}

function handleCreateConversation() {
  store.createConversation()
}

function handleDeleteConversation(id: string) {
  store.deleteConversation(id)
}

function handleRenameConversation(id: string, newTitle: string) {
  store.renameConversation(id, newTitle)
}

function sendSuggestion(suggestion: string) {
  inputMessage.value = suggestion
  handleSendMessage()
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    handleSendMessage()
  }
}

function scrollToBottom() {
  if (messagesContainerRef.value) {
    messagesContainerRef.value.scrollTop = messagesContainerRef.value.scrollHeight
  }
}

function extractSqlFromMarkdown(content: string): string {
  const sqlBlockMatch = content.match(/```sql\n([\s\S]*?)\n```/)
  if (sqlBlockMatch) {
    return sqlBlockMatch[1].trim()
  }

  const codeBlockMatch = content.match(/```\n?([\s\S]*?)\n?```/)
  if (codeBlockMatch) {
    const code = codeBlockMatch[1].trim()
    if (code.toUpperCase().startsWith('SELECT') ||
        code.toUpperCase().startsWith('INSERT') ||
        code.toUpperCase().startsWith('UPDATE') ||
        code.toUpperCase().startsWith('DELETE')) {
      return code
    }
  }

  return ''
}

watch(() => store.activeMessages.length, () => {
  nextTick(() => scrollToBottom())
})

onMounted(async () => {
  await store.loadFromStorage()
  
  if (store.conversations.length === 0) {
    store.createConversation()
  }
})
</script>

<style scoped>
.ai-chat-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-primary);
}

.chat-layout {
  display: flex;
  flex: 1;
  height: 100%;
  overflow: hidden;
}

.sidebar-wrapper {
  width: 240px;
  flex-shrink: 0;
  overflow: hidden;
  transition: width 0.3s ease;
  border-right: 1px solid var(--divider-color);
}

.chat-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
  min-width: 0;
}

.sidebar-toggle {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 10;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-small);
  cursor: pointer;
  color: var(--text-secondary);
  transition: all 0.2s;
}

.sidebar-toggle:hover {
  background-color: var(--bg-tertiary);
  color: var(--text-primary);
}

.sidebar-toggle.collapsed {
  left: 12px;
}

.messages-container {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.welcome-message {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 40px;
}

.welcome-icon {
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--color-primary), #8b5cf6);
  border-radius: 50%;
  margin-bottom: 24px;
  color: white;
}

.welcome-message h2 {
  margin: 0 0 12px 0;
  font-size: 24px;
  font-weight: 600;
  color: var(--text-primary);
}

.welcome-message p {
  margin: 0 0 32px 0;
  color: var(--text-secondary);
  max-width: 400px;
}

.suggestions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 320px;
}

.suggestion-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background-color: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-medium);
  cursor: pointer;
  transition: all 0.2s;
  color: var(--text-primary);
  font-size: 14px;
}

.suggestion-item:hover {
  background-color: var(--bg-tertiary);
  border-color: var(--color-primary);
  transform: translateX(4px);
}

.messages-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.loading-indicator {
  display: flex;
  justify-content: flex-start;
  padding: 8px 0;
}

.typing-indicator {
  display: flex;
  gap: 4px;
  padding: 12px 16px;
  background-color: var(--bg-secondary);
  border-radius: var(--radius-medium);
}

.typing-indicator span {
  width: 8px;
  height: 8px;
  background-color: var(--text-tertiary);
  border-radius: 50%;
  animation: typing 1.4s infinite ease-in-out;
}

.typing-indicator span:nth-child(1) {
  animation-delay: 0s;
}

.typing-indicator span:nth-child(2) {
  animation-delay: 0.2s;
}

.typing-indicator span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes typing {
  0%, 80%, 100% {
    transform: scale(0.8);
    opacity: 0.5;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
}

.input-area {
  padding: 16px;
  border-top: 1px solid var(--divider-color);
  background-color: var(--bg-secondary);
}
</style>
