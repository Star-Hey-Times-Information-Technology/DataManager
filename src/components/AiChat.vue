<template>
  <div class="ai-chat-container">
    <div class="chat-layout">
      <!-- 历史侧边栏 -->
      <div class="sidebar-wrapper" :style="{ width: !store.isHistoryOpen ? '0px' : '260px' }">
        <AiChatSidebar
          :conversations="store.filteredConversations"
          :active-id="store.activeConversationId"
          @select="handleSelectConversation"
          @create="handleCreateConversation"
          @delete="handleDeleteConversation"
          @rename="handleRenameConversation"
          @collapse="store.isHistoryOpen = false"
        />
      </div>

      <!-- 主对话区域 -->
      <div class="chat-main">
        <!-- 侧边栏切换按钮 -->
        <!-- 侧边栏切换按钮 -->
        <button
          class="sidebar-toggle"
          :class="{ collapsed: !store.isHistoryOpen }"
          @click="store.toggleHistory()"
          :title="store.isHistoryOpen ? '收起历史' : '展开历史'"
        >
          <component :is="store.isHistoryOpen ? ChevronRightIcon : ChevronLeftIcon" :size="16" />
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

  async function handleSendMessage() {
    const message = inputMessage.value.trim()
    if (!message || store.isLoading) return

    if (!store.settings.apiKey) {
      ElMessage.warning('请先在设置中配置 AI API Key')
      return
    }

    inputMessage.value = ''
    // 传入消息内容以提取引用的表
    await store.sendMessage(message, await getSchemaContext(message))
    
    await nextTick()
    scrollToBottom()
  }

  async function getSchemaContext(message: string): Promise<string> {
    if (!store.settings.autoInjectSchema) return ''

    const connectionId = connectionStore.activeConnectionId
    const database = connectionStore.currentDatabase

    if (!connectionId || !database) {
      return ''
    }

    try {
      // 1. 确保表列表已加载
      await connectionStore.loadTablesAndViews(connectionId, database)
      const allTables = connectionStore.tableList || []

      // 2. 提取消息中 @ 的表名
      // 匹配 @后跟随非空白字符、标点符号的字符串
      // 注意：这里简单的正则可能包含尾部标点，后续通过匹配 table.name 来过滤
      const mentions = new Set<string>()
      const regex = /@([^\s.,;?!'"，。；？！]+)/g
      let match
      while ((match = regex.exec(message)) !== null) {
        mentions.add(match[1])
      }

      const tablesToDetail: typeof allTables = []
      const tablesToSummary: typeof allTables = []

      // 3. 分类表：需要详情的 vs 仅列出名字的
      if (mentions.size > 0) {
        // 如果用户明确引用了表，只获取被引用表的详情
        for (const table of allTables) {
          if (mentions.has(table.name)) {
            tablesToDetail.push(table)
          } else {
            tablesToSummary.push(table)
          }
        }
      } else {
        // 如果没有引用，使用启发式策略
        // 表数量少于 10 个，提供全部详情
        if (allTables.length <= 10) {
          tablesToDetail.push(...allTables)
        } else {
          // 否则只提供表名列表，节省 Token 并提高速度
          tablesToSummary.push(...allTables)
        }
      }

      let context = `当前数据库: ${database}\n`

      // 4. 构建详情部分 (带字段信息)
      if (tablesToDetail.length > 0) {
        context += `\n重点关注的表结构:\n`
        for (const table of tablesToDetail) {
          // 加载列信息
          const columns = await connectionStore.loadTableColumns(table.name)
          
          context += `\n表名: ${table.name}${table.comment ? ` (${table.comment})` : ''}\n`
          context += `字段:\n`
          
          for (const col of columns) {
            const pk = col.isPrimary ? ' [PK]' : ''
            const nullable = col.nullable ? '' : ' NOT NULL'
            const comment = col.comment ? ` -- ${col.comment}` : ''
            context += `  - ${col.name} (${col.type})${pk}${nullable}${comment}\n`
          }
        }
      }

      // 5. 构建摘要部分 (仅表名)
      if (tablesToSummary.length > 0) {
        context += `\n其它可用表 (仅列名): `
        context += tablesToSummary.map(t => t.name).join(', ')
        context += `\n`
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

// 监听流式消息内容变化，持续滚动到底部
watch(
  () => {
    // 获取当前正在流式传输的消息内容
    const messages = store.activeMessages
    if (messages.length === 0) return ''
    const lastMessage = messages[messages.length - 1]
    // 只有当最后一条消息是 AI 且正在流式传输时才触发
    if (lastMessage.role === 'assistant' && lastMessage.isStreaming) {
      return lastMessage.content
    }
    return ''
  },
  () => {
    // 内容变化时滚动到底部
    nextTick(() => scrollToBottom())
  },
  { flush: 'post' }
)

onMounted(async () => {
  await store.loadFromStorage()
  
  // 初始化数据库上下文
  store.switchDatabaseContext(
    connectionStore.activeConnectionId,
    connectionStore.currentDatabase
  )
})

// 监听数据库切换
watch(
  () => [connectionStore.activeConnectionId, connectionStore.currentDatabase],
  ([connectionId, database]) => {
    store.switchDatabaseContext(connectionId, database)
  }
)
</script>

<style scoped>
.ai-chat-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: #F8FAFC; /* Slate 50 */
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}

.chat-layout {
  display: flex;
  flex: 1;
  height: 100%;
  overflow: hidden;
}

.sidebar-wrapper {
  width: 260px; /* Slightly wider for better readability */
  flex-shrink: 0;
  overflow: hidden;
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  border-right: 1px solid #E2E8F0; /* Slate 200 */
  background-color: #FFFFFF;
}

.chat-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
  min-width: 0; /* 防止 flex item 溢出 */
  background-color: #F8FAFC;
}

.sidebar-toggle {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 10;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #FFFFFF;
  border: 1px solid #E2E8F0;
  border-radius: 8px; /* Smooth rounded corners */
  cursor: pointer;
  color: #64748B; /* Slate 500 */
  transition: all 0.2s ease;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.sidebar-toggle:hover {
  background-color: #F1F5F9; /* Slate 100 */
  color: #0F172A; /* Slate 900 */
  border-color: #CBD5E1; /* Slate 300 */
}

.sidebar-toggle.collapsed {
  left: 16px;
}

.messages-container {
  flex: 1;
  overflow: auto; /* Allow both X and Y scrolling */
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  scroll-behavior: smooth;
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
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #2563EB, #4F46E5); /* Professional Blue-Indigo */
  border-radius: 16px;
  margin-bottom: 24px;
  color: white;
  box-shadow: 0 10px 15px -3px rgba(37, 99, 235, 0.2);
}

.welcome-message h2 {
  margin: 0 0 12px 0;
  font-size: 24px;
  font-weight: 600;
  color: #0F172A; /* Slate 900 */
  letter-spacing: -0.025em;
}

.welcome-message p {
  margin: 0 0 40px 0;
  color: #64748B; /* Slate 500 */
  max-width: 480px;
  font-size: 15px;
  line-height: 1.6;
}

.suggestions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 1000px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
}

.suggestion-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 20px;
  background-color: #FFFFFF;
  border: 1px solid #E2E8F0;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  color: #334155; /* Slate 700 */
  font-size: 14px;
  font-weight: 500;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.suggestion-item:hover {
  border-color: #2563EB;
  transform: translateY(-2px);
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  color: #2563EB;
}

.messages-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding-bottom: 24px;
  min-width: 100%;
  width: fit-content;
}

.loading-indicator {
  display: flex;
  justify-content: flex-start;
  padding: 8px 0;
}

.typing-indicator {
  display: flex;
  gap: 6px;
  padding: 12px 16px;
  background-color: #FFFFFF;
  border-radius: 12px 12px 12px 0;
  border: 1px solid #E2E8F0;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.typing-indicator span {
  width: 6px;
  height: 6px;
  background-color: #94A3B8; /* Slate 400 */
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
  padding: 12px 16px; /* Reduced vertical padding further */
  border-top: 1px solid #E2E8F0;
  background-color: #FFFFFF;
  z-index: 100;
  position: relative;
}
</style>
