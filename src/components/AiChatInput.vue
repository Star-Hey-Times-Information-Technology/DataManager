<template>
  <div class="ai-chat-input">
    <!-- Suggestions Popup -->
    <div v-if="showSuggestions && filteredTables.length > 0" class="suggestions-popup">
      <div class="suggestions-header">
        <span class="label">数据库表</span>
      </div>
      <ul class="suggestions-list" ref="suggestionsListRef">
        <li
          v-for="(table, index) in filteredTables"
          :key="table.name"
          :class="{ active: index === suggestionIndex }"
          @click="selectSuggestion(table.name)"
          @mouseover="suggestionIndex = index"
        >
          <el-icon class="icon"><DatabaseIcon /></el-icon>
          <span class="name">{{ table.name }}</span>
          <span v-if="table.comment" class="comment">{{ table.comment }}</span>
        </li>
      </ul>
    </div>

    <div class="input-container">
      <textarea
        ref="textareaRef"
        v-model="localValue"
        :placeholder="placeholder"
        :disabled="disabled"
        class="input-textarea"
        @keydown="handleKeydown"
        @input="handleInput"
        @focus="handleFocus"
        @blur="handleBlur"
        @click="checkTrigger"
        @compositionstart="handleCompositionStart"
        @compositionend="handleCompositionEnd"
        :rows="1"
      ></textarea>
      <div class="input-actions">
        <el-button
          class="send-btn"
          type="primary"
          :disabled="!canSend"
          :loading="loading"
          @click="handleSend"
        >
          <el-icon v-if="!loading"><SendIcon :size="18" /></el-icon>
        </el-button>
      </div>
    </div>
    <div class="input-hint">
      Enter 发送 · Shift+Enter 换行 · @ 引用表 · Ctrl+↑↓ 历史记录
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { Send as SendIcon, Database as DatabaseIcon } from 'lucide-vue-next'
import { useAiChatStore } from '@/stores/aiChat'
import { useConnectionStore } from '@/stores/connection'

const props = withDefaults(defineProps<{
  modelValue: string
  disabled?: boolean
  loading?: boolean
}>(), {
  disabled: false,
  loading: false
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'send'): void
  (e: 'keydown', event: KeyboardEvent): void
}>()

const textareaRef = ref<HTMLTextAreaElement>()
const localValue = ref(props.modelValue)
const isComposing = ref(false)
// 标记刚刚完成 IME 输入，用于阻止 compositionend 后紧跟的 Enter 键触发提交
const justFinishedComposing = ref(false)


// AI Chat Store
const aiChatStore = useAiChatStore()
const connectionStore = useConnectionStore()

// Mentions / Suggestions State
const showSuggestions = ref(false)
const suggestionIndex = ref(0)
const mentionQuery = ref('')
const mentionStart = ref(-1)
const suggestionsListRef = ref<HTMLElement>()

// Filter tables based on query
const filteredTables = computed(() => {
  const tables = connectionStore.tableList || []
  if (!mentionQuery.value) return tables.slice(0, 50) // Limit results if no query
  
  const query = mentionQuery.value.toLowerCase()
  return tables.filter(t => 
    t.name.toLowerCase().includes(query) || 
    (t.comment && t.comment.toLowerCase().includes(query))
  ).slice(0, 50) // Limit results for performance
})

// 历史记录索引（-1 表示当前输入，0 表示最新的历史）
const historyIndex = ref(-1)
// 保存当前输入，以便从历史记录返回时恢复
const savedInput = ref('')

// 获取用户历史消息（只取用户发送的消息）
const userHistory = computed(() => {
  return aiChatStore.activeMessages
    .filter(msg => msg.role === 'user')
    .map(msg => msg.content)
    .reverse() // 最新的在前面
})

const placeholder = computed(() => {
  if (props.disabled) return 'AI 正在思考...'
  return '用自然语言描述你想查询的数据...'
})

const canSend = computed(() => {
  return localValue.value.trim().length > 0 && !props.disabled && !props.loading
})

function handleSend() {
  if (canSend.value) {
    emit('update:modelValue', localValue.value)
    emit('send')
    localValue.value = ''
    // 重置历史索引
    historyIndex.value = -1
    savedInput.value = ''
    nextTick(() => autoResize())
  }
}

function handleCompositionStart() {
  isComposing.value = true
  justFinishedComposing.value = false
}


function handleCompositionEnd() {
  isComposing.value = false
  // 标记刚刚完成 composition，阻止紧跟的 Enter 键提交
  justFinishedComposing.value = true
  checkTrigger() // Check for trigger after composition ends (e.g. user typed @ using IME?)
  // 使用 setTimeout 延迟 100ms 重置标志
  // 这个时间足够阻止 compositionend 后紧跟的 Enter keydown 事件
  setTimeout(() => {
    justFinishedComposing.value = false
  }, 100)
}

function handleKeydown(e: KeyboardEvent) {
  // Handle Suggestions Navigation
  if (showSuggestions.value && filteredTables.value.length > 0) {
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      suggestionIndex.value = (suggestionIndex.value - 1 + filteredTables.value.length) % filteredTables.value.length
      scrollToSuggestion()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      suggestionIndex.value = (suggestionIndex.value + 1) % filteredTables.value.length
      scrollToSuggestion()
      return
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      const table = filteredTables.value[suggestionIndex.value]
      if (table) {
        selectSuggestion(table.name)
      }
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      showSuggestions.value = false
      return
    }
  }

  emit('keydown', e)

  // 检查是否正在 IME 输入或刚刚完成 IME 输入
  // e.isComposing 是原生属性，作为备用检查
  if (isComposing.value || e.isComposing || justFinishedComposing.value) return

  // Ctrl + 上下键切换历史记录
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    if (e.key === 'ArrowUp') {
      navigateHistory(1) // 往旧的历史
    } else {
      navigateHistory(-1) // 往新的历史
    }
    return
  }

  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    handleSend()
  }
}

// 导航历史记录
function navigateHistory(direction: number) {
  if (userHistory.value.length === 0) return
  
  const newIndex = historyIndex.value + direction
  
  // 保存当前输入（仅在第一次进入历史时）
  if (historyIndex.value === -1 && direction > 0) {
    savedInput.value = localValue.value
  }
  
  // 边界检查
  if (newIndex < -1) {
    return // 已经是最新的输入
  }
  if (newIndex >= userHistory.value.length) {
    return // 已经是最旧的历史
  }
  
  historyIndex.value = newIndex
  
  if (newIndex === -1) {
    // 返回当前输入
    localValue.value = savedInput.value
  } else {
    // 显示历史记录
    localValue.value = userHistory.value[newIndex]
  }
  
  nextTick(() => {
    autoResize()
    // 将光标移到末尾
    if (textareaRef.value) {
      textareaRef.value.selectionStart = textareaRef.value.value.length
      textareaRef.value.selectionEnd = textareaRef.value.value.length
    }
  })
}

function handleInput() {
  autoResize()
  checkTrigger()
}

// Check if we should show suggestions
function checkTrigger() {
  if (!textareaRef.value) return

  const el = textareaRef.value
  const cursor = el.selectionStart
  const text = localValue.value
  const textBeforeCursor = text.slice(0, cursor)

  // Find the last '@'
  const lastAt = textBeforeCursor.lastIndexOf('@')
  
  if (lastAt !== -1) {
    // Check if 'valid' trigger:
    // 1. It's at the start of the line OR preceded by whitespace
    // 2. No whitespace between @ and cursor (allowing for the query itself)
    // Actually, we usually allow " @tabname" or "@tabname" (start)
    
    // Check char before @
    const charBeforeAt = lastAt > 0 ? textBeforeCursor[lastAt - 1] : null
    const isValidPredecessor = !charBeforeAt || /\s/.test(charBeforeAt)
    
    if (isValidPredecessor) {
      // Check char after @ (the query)
      const query = textBeforeCursor.slice(lastAt + 1)
      
      // If query contains whitespace, we assume the user is done typing the mention or just typing a sentence with @
      // Exception: standard naming usually doesn't have spaces, but if it does, this simple logic might fail.
      // For now, assume table names don't have spaces for the trigger to stay open, or we limit the lookahead.
      if (!/\s/.test(query)) {
        mentionStart.value = lastAt
        mentionQuery.value = query
        showSuggestions.value = true
        // If index is out of bounds due to filtering change, reset it
        if (suggestionIndex.value >= filteredTables.value.length) {
          suggestionIndex.value = 0
        }
        return
      }
    }
  }
  
  showSuggestions.value = false
}

function selectSuggestion(tableName: string) {
  if (!textareaRef.value) return
  
  const text = localValue.value
  const preMention = text.slice(0, mentionStart.value)
  const postCursor = text.slice(textareaRef.value.selectionStart)
  
  // Insert table name with a leading @ (already there) or replace the query
  // We want to replace "@query" with "@tableName " (add a space)
  // Actually, usually we replace the whole "@query" part.
  
  // Wait, `mentionStart` is the index of `@`.
  // `mentionQuery` is what follows.
  // We want to replace from `mentionStart` to `mentionStart + 1 + mentionQuery.length`
  // Actually simpler: we know where the cursor is. We replace from `mentionStart` to `cursor` with `@tableName `.
  
  // But wait, do we want to keep the @?
  // User asked "Reference data table".
  // If I convert `@usr` to `users`, the `@` is gone.
  // If I convert to `@users`, the `@` stays. 
  // Usually in chat interfaces, it stays as a "chip" or just text.
  // The user prompt: "Input @, be able to reference data table".
  // I will output `tableName` (without @)? Or ` @tableName`?
  // Let's output `tableName` but maybe keep the @ if it's a "mental model" thing?
  // Usually code completion replaces the prefix.
  // If I type `select * from @use`, I expect `select * from users`.
  // So I should replace the `@` as well if it's meant to be SQL-like.
  // BUT this is natural language chat. "Check statistics for @users". -> "Check statistics for users"?
  // Or "Check statistics for [users]"?
  // I'll stick to just inserting the **Table Name** and **removing the @** if it's meant to be a replacement, 
  // OR keeping the @ if it's a mention style.
  // Given "Reference data table", maintaining the `@` might imply a special object.
  // However, for the AI to understand, plain text table name is best unless we have a structured parser.
  // Let's Insert `tableName` (and remove the @ trigger char to avoid confusion, or keep it if it looks like a tag).
  // Let's decide: **Keep the @** to make it look like a mention, AND it helps the AI know it's a specific reference.
  // So: `@usr` -> `@users `
  
  const newValue = preMention + '@' + tableName + ' ' + postCursor
  
  localValue.value = newValue
  showSuggestions.value = false
  
  nextTick(() => {
    if (textareaRef.value) {
      textareaRef.value.focus()
      // Position cursor after the inserted space
      const newCursorPos = preMention.length + 1 + tableName.length + 1
      textareaRef.value.setSelectionRange(newCursorPos, newCursorPos)
      autoResize()
    }
  })
}

function handleFocus() {
  autoResize()
}

function handleBlur() {
  // Delay hiding to allow click event on suggestion to fire
  setTimeout(() => {
    showSuggestions.value = false
  }, 200)
  autoResize()
}

function autoResize() {
  if (textareaRef.value) {
    textareaRef.value.style.height = 'auto'
    textareaRef.value.style.height = Math.min(textareaRef.value.scrollHeight, 150) + 'px'
  }
}

function scrollToSuggestion() {
  nextTick(() => {
    if (!suggestionsListRef.value) return
    const activeEl = suggestionsListRef.value.querySelector('li.active') as HTMLElement
    if (activeEl) {
      // 简单的 scrollIntoView，或者手动计算 scrollTop
      // block: 'nearest' 确保只有在需要时才滚动
      activeEl.scrollIntoView({ block: 'nearest' })
    }
  })
}

watch(() => props.modelValue, (newValue) => {
  if (newValue !== localValue.value) {
    localValue.value = newValue
    nextTick(() => autoResize())
  }
})

watch(localValue, () => {
  emit('update:modelValue', localValue.value)
})
</script>

<style scoped>
.ai-chat-input {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 100%;
  margin: 0 auto;
  width: 100%;
  position: relative; /* For popup positioning */
}

/* Suggestions Popup */
.suggestions-popup {
  position: absolute;
  bottom: 100%;
  left: 0;
  width: 100%; /* Or auto/max-width */
  max-width: 400px;
  max-height: 240px;
  overflow-y: auto;
  background-color: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  box-shadow: 0 -4px 6px -1px rgba(0, 0, 0, 0.05), 0 -2px 4px -1px rgba(0, 0, 0, 0.02);
  margin-bottom: 8px;
  z-index: 50;
  display: flex;
  flex-direction: column;
}

.suggestions-header {
  padding: 6px 12px;
  background-color: #f8fafc;
  border-bottom: 1px solid #f1f5f9;
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  flex-shrink: 0;
}

.suggestions-list {
  list-style: none;
  padding: 4px 0;
  margin: 0;
  flex: 1;
}

.suggestions-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
  color: #334155;
  transition: all 0.1s ease;
}

.suggestions-list li:hover,
.suggestions-list li.active {
  background-color: #eff6ff; /* blue-50 */
  color: #2563eb; /* blue-600 */
}

.suggestions-list li .icon {
  display: flex;
  align-items: center;
  color: #94a3b8;
}

.suggestions-list li.active .icon {
  color: #3b82f6;
}

.suggestions-list li .name {
  font-weight: 500;
}

.suggestions-list li .comment {
  margin-left: auto;
  font-size: 11px;
  color: #94a3b8;
  max-width: 120px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.input-container {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 8px 12px; /* Very compact padding */
  background-color: #FFFFFF;
  border: 1px solid #E2E8F0;
  border-radius: 8px; /* Refined radius */
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.input-container:focus-within {
  border-color: #2563EB;
  box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.1), 0 2px 4px -1px rgba(37, 99, 235, 0.06);
  transform: translateY(-0.5px);
}

.input-textarea {
  flex: 1;
  width: 100%;
  min-height: 24px;
  max-height: 200px;
  padding: 2px 0; /* Minimal vertical padding */
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-size: 14px;
  line-height: 24px; /* Align perfectly with button height */
  color: #1E293B; /* Slate 800 */
  font-family: inherit;
}

.input-textarea::placeholder {
  color: #94A3B8; /* Slate 400 */
}

.input-textarea:disabled {
  background: transparent;
  color: #CBD5E1;
}

.input-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-bottom: 0; /* Remove extra padding */
  height: 28px; /* Fixed height container for alignment */
}

.send-btn {
  width: 28px; /* Even smaller button */
  height: 28px;
  padding: 0;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  background-color: transparent;
  color: #94A3B8; /* Slate 400 */
  border: none;
}

.send-btn:hover:not(:disabled) {
  background-color: #EFF6FF; /* Blue 50 */
  color: #2563EB;
}

.send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  color: #CBD5E1;
}

.input-hint {
  font-size: 11px;
  color: #94A3B8;
  text-align: center;
  margin-top: 2px;
  opacity: 0.8;
}
</style>
