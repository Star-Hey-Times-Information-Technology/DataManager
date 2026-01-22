<template>
  <div :class="['chat-message', message.role]">
    <div class="message-avatar">
      <el-avatar v-if="message.role === 'user'" :size="32" class="user-avatar">
        {{ userInitial }}
      </el-avatar>
      <div v-else class="ai-avatar">
        <SparklesIcon :size="18" />
      </div>
    </div>

    <div class="message-content">
      <div class="message-role">
        {{ message.role === 'user' ? '你' : 'AI 助手' }}
      </div>
      
      <div class="message-bubble">
        <!-- 用户消息 -->
        <template v-if="message.role === 'user'">
          <div class="message-text">{{ message.content }}</div>
        </template>

        <!-- AI 消息 -->
        <template v-else>
          <div class="message-text">
            <div v-html="renderedContent" class="markdown-content"></div>
          </div>

          <!-- SQL 操作按钮 -->
          <div v-if="sqlCode" class="sql-actions">
            <el-button
              type="primary"
              size="small"
              @click="$emit('insert', sqlCode)"
            >
              <el-icon><ArrowDownToLineIcon :size="14" /></el-icon>
              插入到编辑器
            </el-button>
            <el-button
              size="small"
              @click="$emit('execute', sqlCode)"
            >
              <el-icon><PlayIcon :size="14" /></el-icon>
              执行
            </el-button>
            <el-button
              size="small"
              @click="$emit('copy', sqlCode)"
            >
              <el-icon><CopyIcon :size="14" /></el-icon>
              复制
            </el-button>
          </div>

          <!-- 加载状态 -->
          <div v-if="isStreaming" class="streaming-indicator">
            <span class="typing-dots">AI 正在输入</span>
          </div>
        </template>
      </div>

      <div class="message-time">
        {{ formatTime(message.timestamp) }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  Sparkles as SparklesIcon,
  ArrowDownToLine as ArrowDownToLineIcon,
  Play as PlayIcon,
  Copy as CopyIcon
} from 'lucide-vue-next'
import type { AiMessage } from '@/types/ai'

const props = defineProps<{
  message: AiMessage
  isStreaming?: boolean
}>()

const emit = defineEmits<{
  (e: 'insert', sql: string): void
  (e: 'execute', sql: string): void
  (e: 'copy', sql: string): void
}>()

const sqlCode = computed(() => {
  return props.message.sqlCode || extractSqlFromMarkdown(props.message.content)
})

const userInitial = computed(() => {
  return '你'
})

const renderedContent = computed(() => {
  let content = props.message.content

  content = content.replace(/```sql\n([\s\S]*?)```/g, (_, code) => {
    return `<pre class="sql-code-block"><code>${escapeHtml(code.trim())}</code></pre>`
  })

  content = content.replace(/```\n?([\s\S]*?)\n?```/g, (_, code) => {
    return `<pre class="code-block"><code>${escapeHtml(code.trim())}</code></pre>`
  })

  content = content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
  content = content.replace(/\*(.*?)\*/g, '<em>$1</em>')
  content = content.replace(/`([^`]+)`/g, '<code>$1</code>')

  content = content.replace(/\n/g, '<br>')

  return content
})

function extractSqlFromMarkdown(content: string): string {
  const sqlBlockMatch = content.match(/```sql\n([\s\S]*?)\n```/)
  if (sqlBlockMatch) {
    return sqlBlockMatch[1].trim()
  }

  const codeBlockMatch = content.match(/```\n?([\s\S]*?)\n?```/)
  if (codeBlockMatch) {
    const code = codeBlockMatch[1].trim()
    const upperCode = code.toUpperCase()
    if (upperCode.startsWith('SELECT') ||
        upperCode.startsWith('INSERT') ||
        upperCode.startsWith('UPDATE') ||
        upperCode.startsWith('DELETE') ||
        upperCode.startsWith('CREATE') ||
        upperCode.startsWith('ALTER') ||
        upperCode.startsWith('DROP')) {
      return code
    }
  }

  return ''
}

function escapeHtml(text: string): string {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60000) {
    return '刚刚'
  } else if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000)
    return `${minutes} 分钟前`
  } else if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000)
    return `${hours} 小时前`
  } else {
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }
}
</script>

<style scoped>
.chat-message {
  display: flex;
  gap: 12px;
  max-width: 85%;
}

.chat-message.user {
  align-self: flex-end;
  flex-direction: row-reverse;
}

.chat-message.assistant {
  align-self: flex-start;
}

.message-avatar {
  flex-shrink: 0;
}

.user-avatar {
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: white;
  font-size: 12px;
  font-weight: 600;
}

.ai-avatar {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--color-primary), #8b5cf6);
  border-radius: 50%;
  color: white;
}

.message-content {
  flex: 1;
  min-width: 0;
}

.message-role {
  font-size: 11px;
  color: var(--text-tertiary);
  margin-bottom: 4px;
}

.chat-message.user .message-role {
  text-align: right;
}

.message-bubble {
  padding: 12px 16px;
  border-radius: var(--radius-large);
  background-color: var(--bg-secondary);
  border: 1px solid var(--border-color);
}

.chat-message.user .message-bubble {
  background-color: var(--color-primary);
  color: white;
  border: none;
}

.message-text {
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}

.markdown-content :deep(pre) {
  margin: 12px 0;
  padding: 12px 16px;
  background-color: rgba(0, 0, 0, 0.1);
  border-radius: var(--radius-small);
  overflow-x: auto;
}

.chat-message.user .markdown-content :deep(pre) {
  background-color: rgba(255, 255, 255, 0.1);
}

.markdown-content :deep(code) {
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 13px;
}

.markdown-content :deep(.sql-code-block) {
  background-color: rgba(0, 0, 0, 0.15);
  color: #a5d6ff;
}

.sql-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--divider-color);
}

.chat-message.user .sql-actions {
  border-top-color: rgba(255, 255, 255, 0.1);
}

.streaming-indicator {
  margin-top: 8px;
}

.typing-dots {
  font-size: 12px;
  color: var(--text-tertiary);
}

.chat-message.user .typing-dots {
  color: rgba(255, 255, 255, 0.7);
}

.message-time {
  font-size: 11px;
  color: var(--text-tertiary);
  margin-top: 4px;
}

.chat-message.user .message-time {
  text-align: right;
}
</style>
