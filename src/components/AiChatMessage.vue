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
          <!-- 思考过程（可折叠） -->
          <div v-if="showThinkBlock" class="think-block" :class="{ expanded: shouldShowThinkContent, thinking: isCurrentlyThinking }">
            <div class="think-header" @click="toggleThink">
              <BrainIcon :size="14" :class="{ 'thinking-icon': isCurrentlyThinking }" />
              <span>{{ isCurrentlyThinking ? '正在思考...' : '思考过程' }}</span>
              <ChevronDownIcon v-if="!isCurrentlyThinking" :size="14" class="think-toggle" :class="{ rotated: isThinkExpanded }" />
              <span v-else class="thinking-dots"></span>
            </div>
            <div v-show="shouldShowThinkContent" class="think-content">
              <div v-html="renderedThinkContent" class="markdown-content think-markdown"></div>
            </div>
          </div>
          
          <!-- 结论（主要显示）- 使用分块渲染 -->
          <div v-if="showMainContent" class="message-text">
            <template v-for="(block, index) in contentBlocks" :key="index">
              <!-- 普通文本块 -->
              <div v-if="block.type === 'text'" v-html="block.html" class="markdown-content"></div>
              
              <!-- 代码块 -->
              <div v-else-if="block.type === 'code'" class="code-block-wrapper">
                <div class="code-block-header">
                  <span class="code-language">{{ block.language || 'code' }}</span>
                </div>
                <pre class="code-block"><code>{{ block.code }}</code></pre>
                <div class="code-actions">
                  <el-button
                    type="primary"
                    size="small"
                    @click="$emit('insert', block.code || '')"
                  >
                    <el-icon><ArrowDownToLineIcon :size="14" /></el-icon>
                    插入到编辑器
                  </el-button>
                  <el-button
                    size="small"
                    @click="$emit('execute', block.code || '')"
                  >
                    <el-icon><PlayIcon :size="14" /></el-icon>
                    执行
                  </el-button>
                  <el-button
                    size="small"
                    @click="$emit('copy', block.code || '')"
                  >
                    <el-icon><CopyIcon :size="14" /></el-icon>
                    复制
                  </el-button>
                </div>
              </div>
            </template>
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
import { computed, ref, watch } from 'vue'
import {
  Sparkles as SparklesIcon,
  ArrowDownToLine as ArrowDownToLineIcon,
  Play as PlayIcon,
  Copy as CopyIcon,
  Brain as BrainIcon,
  ChevronDown as ChevronDownIcon
} from 'lucide-vue-next'
import type { AiMessage } from '@/types/ai'
import MarkdownIt from 'markdown-it'

const props = defineProps<{
  message: AiMessage
  isStreaming?: boolean
}>()

const emit = defineEmits<{
  (e: 'insert', sql: string): void
  (e: 'execute', sql: string): void
  (e: 'copy', sql: string): void
}>()

const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  typographer: true
})

// 将内容拆分为文本块和代码块
interface ContentBlock {
  type: 'text' | 'code'
  content?: string
  html?: string
  code?: string
  language?: string
}

const contentBlocks = computed((): ContentBlock[] => {
  const main = parsedContent.value.mainContent
  if (!main) {
    if (isCurrentlyThinking.value) return []
    return [{ type: 'text', html: md.render('（AI 正在生成回复...）') }]
  }

  const blocks: ContentBlock[] = []
  // 匹配代码块: ```language\ncode\n```
  // 优化正则：
  // 1. ([^\n]*) 允许语言标识符后有空格，或者是除了换行符以外的任何字符
  // 2. \n[ \t]*``` 允许结束符 ``` 前面有缩进（空格或制表符）
  const codeBlockRegex = /```([^\n]*)\n([\s\S]*?)\n[ \t]*```/g
  let lastIndex = 0
  let match

  while ((match = codeBlockRegex.exec(main)) !== null) {
    // 添加代码块之前的文本
    if (match.index > lastIndex) {
      const textBefore = main.slice(lastIndex, match.index)
      if (textBefore.trim()) {
        blocks.push({ type: 'text', html: md.render(textBefore) })
      }
    }

    // 添加代码块
    blocks.push({
      type: 'code',
      language: match[1] || 'code',
      code: match[2].trim()
    })

    lastIndex = match.index + match[0].length
  }

  // 添加最后的文本
  if (lastIndex < main.length) {
    const textAfter = main.slice(lastIndex)
    if (textAfter.trim()) {
      blocks.push({ type: 'text', html: md.render(textAfter) })
    }
  }

  // 如果没有代码块，返回整个内容作为文本
  if (blocks.length === 0) {
    blocks.push({ type: 'text', html: md.render(main) })
  }

  return blocks
})

const userInitial = computed(() => {
  return '你'
})

// 思考过程展开状态（手动控制）
const isThinkExpanded = ref(false)
// 是否由于思考完成而自动折叠
const wasAutoCollapsed = ref(false)

// 解析 <think> 标签内容
const parsedContent = computed(() => {
  const content = props.message.content
  
  // 检测是否有未闭合的 <think> 标签（正在思考中）
  const hasOpenThink = /<think>/i.test(content)
  const hasCloseThink = /<\/think>/i.test(content)
  const isThinking = hasOpenThink && !hasCloseThink
  
  // 匹配已完成的 <think>...</think> 标签
  const closedThinkRegex = /<think>([\s\S]*?)<\/think>/gi
  const closedMatches = content.match(closedThinkRegex)
  
  let thinkParts: string[] = []
  let mainContent = content
  
  if (closedMatches) {
    // 提取所有已完成的思考内容
    closedMatches.forEach(match => {
      const innerContent = match.replace(/<\/?think>/gi, '').trim()
      if (innerContent) {
        thinkParts.push(innerContent)
      }
    })
    // 移除已完成的 think 标签
    mainContent = content.replace(closedThinkRegex, '')
  }
  
  // 处理未闭合的 <think> 标签（正在思考中）
  if (isThinking) {
    const openThinkMatch = mainContent.match(/<think>([\s\S]*)$/i)
    if (openThinkMatch) {
      const thinkingContent = openThinkMatch[1].trim()
      if (thinkingContent) {
        thinkParts.push(thinkingContent)
      }
      // 移除未闭合的 think 标签
      mainContent = mainContent.replace(/<think>[\s\S]*$/i, '')
    }
  }
  
  mainContent = mainContent.trim()
  
  return {
    thinkContent: thinkParts.join('\n\n'),
    mainContent: mainContent,
    isThinking: isThinking
  }
})

// 是否正在思考（有未闭合的 think 标签）
const isCurrentlyThinking = computed(() => parsedContent.value.isThinking)

// 思考过程内容
const thinkContent = computed(() => parsedContent.value.thinkContent)

// 是否显示思考区块
const showThinkBlock = computed(() => !!thinkContent.value || isCurrentlyThinking.value)

// 是否显示思考内容（正在思考时始终展开，否则根据用户操作）
const shouldShowThinkContent = computed(() => {
  if (isCurrentlyThinking.value) return true // 正在思考时始终展开
  return isThinkExpanded.value // 思考完成后由用户控制
})

// 是否显示主要内容（结论）
const showMainContent = computed(() => {
  const main = parsedContent.value.mainContent
  // 如果正在思考且没有主要内容，不显示结论区域
  if (isCurrentlyThinking.value && !main) return false
  return true
})

// 渲染后的思考内容
const renderedThinkContent = computed(() => {
  if (!thinkContent.value) return ''
  return md.render(thinkContent.value)
})

// 切换思考过程展开/折叠
function toggleThink() {
  if (!isCurrentlyThinking.value) {
    isThinkExpanded.value = !isThinkExpanded.value
  }
}

// 监听思考状态变化，思考完成后自动折叠
watch(isCurrentlyThinking, (newVal, oldVal) => {
  if (oldVal === true && newVal === false) {
    // 思考刚完成，自动折叠
    isThinkExpanded.value = false
    wasAutoCollapsed.value = true
  }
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
  max-width: none;
  min-width: 0;
}

.chat-message.user {
  align-self: flex-end;
  flex-direction: row-reverse;
}

.chat-message.assistant {
  align-self: flex-start;
}

.message-content {
  flex: 1;
  min-width: 0;
  max-width: none;
  display: flex;
  flex-direction: column;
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
  margin-top: 2px;
}

.user-avatar {
  background: linear-gradient(135deg, #2563EB, #4F46E5);
  color: white;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.2);
  border: 2px solid #FFFFFF;
}

.ai-avatar {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: white;
  border: 1px solid #E2E8F0;
  border-radius: 50%;
  color: #2563EB;
  box-shadow: 0 2px 4px rgba(0,0,0,0.05);
}

.message-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.message-role {
  font-size: 12px;
  color: #64748B; /* Slate 500 */
  margin-bottom: 6px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 4px;
}

.chat-message.user .message-role {
  justify-content: flex-end;
  margin-right: 4px;
}

.chat-message.assistant .message-role {
  margin-left: 4px;
}

.message-bubble {
  padding: 10px 14px;
  border-radius: 12px;
  position: relative;
  font-size: 13px;
  line-height: 1.55;
  min-width: 0;
  max-width: none;
  overflow: visible;
}

.markdown-content {
  width: 100%;
  min-width: 0;
  max-width: none;
  overflow: visible;
}

.chat-message.assistant .message-bubble {
  background-color: #FFFFFF;
  border: 1px solid #E2E8F0;
  color: #334155; /* Slate 700 */
  border-top-left-radius: 4px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.05);
}

.chat-message.user .message-bubble {
  background: linear-gradient(135deg, #2563EB, #1D4ED8);
  color: white;
  border: none;
  border-top-right-radius: 4px;
  box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.2);
}

.message-text {
  word-break: break-word; /* Ensure compatibility */
  overflow-wrap: break-word;
}

/* Markdown Styles */
.markdown-content :deep(h1),
.markdown-content :deep(h2),
.markdown-content :deep(h3),
.markdown-content :deep(h4) {
  margin: 16px 0 8px 0;
  font-weight: 600;
  line-height: 1.4;
  color: #0F172A; /* Slate 900 */
}

.markdown-content :deep(h1):first-child,
.markdown-content :deep(h2):first-child,
.markdown-content :deep(h3):first-child {
  margin-top: 0;
}

.markdown-content :deep(p) {
  margin: 0 0 12px 0;
}

.markdown-content :deep(p:last-child) {
  margin: 0;
}

.markdown-content :deep(ul),
.markdown-content :deep(ol) {
  padding-left: 20px;
  margin: 0 0 12px 0;
}

.markdown-content :deep(li) {
  margin-bottom: 4px;
}

.markdown-content :deep(strong) {
  font-weight: 600;
  color: #0F172A; /* Slate 900 */
}

/* User Bubble Overrides - Keep text white */
.chat-message.user .markdown-content :deep(p),
.chat-message.user .markdown-content :deep(h1),
.chat-message.user .markdown-content :deep(h2),
.chat-message.user .markdown-content :deep(h3),
.chat-message.user .markdown-content :deep(li),
.chat-message.user .markdown-content :deep(strong) {
  color: white;
}

/* Code Blocks & Inline Code */
.markdown-content :deep(code) {
  font-family: 'JetBrains Mono', 'Menlo', 'Monaco', 'Courier New', monospace;
  font-size: 0.9em;
  padding: 2px 4px;
  background-color: #F1F5F9; /* Slate 100 */
  color: #0F172A; /* Slate 900 */
  border-radius: 4px;
}

.chat-message.user .markdown-content :deep(code) {
  background-color: rgba(255, 255, 255, 0.2);
  color: white;
}

.markdown-content :deep(pre) {
  margin: 12px 0;
  padding: 16px;
  background-color: #1E293B; /* Slate 800 - Good contrast backdrop */
  border-radius: 8px;
  overflow-x: auto;
  border: 1px solid #334155;
}

.markdown-content :deep(pre code) {
  background-color: transparent;
  color: #E2E8F0; /* Slate 200 - Light text on dark bg */
  padding: 0;
  font-size: 13px;
  line-height: 1.5;
  display: block;
}

/* Custom User Bubble Code Block */
.chat-message.user .markdown-content :deep(pre) {
  background-color: rgba(0, 0, 0, 0.2);
  border-color: rgba(255, 255, 255, 0.1);
}

.chat-message.user .markdown-content :deep(pre code) {
  color: #E2E8F0;
}

/* 代码块包装器 */
.code-block-wrapper {
  margin: 12px 0;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #E2E8F0;
  background-color: #F8FAFC;
  min-width: 100%;
  max-width: none;
  width: fit-content;
  width: -moz-fit-content;
}

.code-block-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background-color: #F1F5F9;
  border-bottom: 1px solid #E2E8F0;
}

.code-language {
  font-size: 12px;
  font-weight: 500;
  color: #64748B;
  text-transform: uppercase;
}

.code-block {
  margin: 0;
  padding: 14px 16px;
  background-color: #1E293B;
  overflow-x: auto;
  font-family: 'JetBrains Mono', 'Menlo', 'Monaco', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.5;
  color: #E2E8F0;
  white-space: pre-wrap; /* 让代码自动换行 */
  word-break: break-word; /* 防止长单词溢出 */
}

.code-block code {
  background: transparent;
  padding: 0;
  color: inherit;
}

.code-actions {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  padding: 10px 12px;
  background-color: #F8FAFC;
  border-top: 1px solid #E2E8F0;
  min-width: max-content;
  width: 100%;
}

.sql-actions {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid #E2E8F0;
}

.chat-message.user .sql-actions {
  border-top-color: rgba(255, 255, 255, 0.2);
}

.streaming-indicator {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.typing-dots {
  font-size: 13px;
  color: #64748B;
  display: flex;
  align-items: center;
}

.typing-dots::after {
  content: '...';
  animation: typing 2s infinite;
  display: inline-block;
  width: 1em;
  text-align: left;
}

.message-time {
  font-size: 11px;
  color: #94A3B8;
  margin-top: 6px;
  padding: 0 4px;
}

.chat-message.user .message-time {
  text-align: right;
  color: #CBD5E1;
}

@keyframes typing {
  0% { content: '.'; }
  33% { content: '..'; }
  66% { content: '...'; }
}

/* 思考过程区块样式 */
.think-block {
  margin-bottom: 12px;
  border: 1px solid #E2E8F0;
  border-radius: 8px;
  background-color: #F8FAFC;
  overflow: hidden;
}

.think-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  cursor: pointer;
  color: #64748B;
  font-size: 13px;
  font-weight: 500;
  transition: all 0.2s ease;
  user-select: none;
}

.think-header:hover {
  background-color: #F1F5F9;
  color: #475569;
}

.think-toggle {
  margin-left: auto;
  transition: transform 0.3s ease;
}

.think-toggle.rotated {
  transform: rotate(180deg);
}

/* 正在思考状态样式 */
.think-block.thinking {
  border-color: #A78BFA;
  background: linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 100%);
}

.think-block.thinking .think-header {
  color: #7C3AED;
  cursor: default;
}

.thinking-icon {
  animation: pulse 1.5s ease-in-out infinite;
  color: #7C3AED;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.6;
    transform: scale(1.1);
  }
}

.thinking-dots {
  margin-left: auto;
  display: inline-flex;
  gap: 2px;
}

.thinking-dots::after {
  content: '...';
  animation: dots 1.5s steps(4, end) infinite;
  display: inline-block;
  width: 1.5em;
  text-align: left;
  color: #7C3AED;
  font-weight: 600;
}

@keyframes dots {
  0% { content: ''; }
  25% { content: '.'; }
  50% { content: '..'; }
  75% { content: '...'; }
}

.think-content {
  padding: 12px 14px;
  border-top: 1px solid #E2E8F0;
  background-color: #FFFFFF;
  animation: fadeIn 0.2s ease;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 思考内容的 Markdown 样式 - 次要显示 */
.think-markdown {
  color: #64748B !important;
  font-size: 13px;
}

.think-markdown :deep(p) {
  color: #64748B;
  margin: 0 0 8px 0;
}

.think-markdown :deep(p:last-child) {
  margin: 0;
}

.think-markdown :deep(h1),
.think-markdown :deep(h2),
.think-markdown :deep(h3),
.think-markdown :deep(h4) {
  color: #475569;
  font-size: 14px;
  margin: 8px 0 4px 0;
}

.think-markdown :deep(code) {
  font-size: 12px;
  background-color: #F1F5F9;
  color: #475569;
}

.think-markdown :deep(pre) {
  margin: 8px 0;
  padding: 10px;
  background-color: #1E293B;
  font-size: 12px;
}

.think-markdown :deep(ul),
.think-markdown :deep(ol) {
  padding-left: 16px;
  margin: 0 0 8px 0;
}

.think-markdown :deep(li) {
  color: #64748B;
  margin-bottom: 2px;
}
</style>
