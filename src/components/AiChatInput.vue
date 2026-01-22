<template>
  <div class="ai-chat-input">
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
      按 Enter 发送，Shift + Enter 换行
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { Send as SendIcon } from 'lucide-vue-next'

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
    nextTick(() => autoResize())
  }
}

function handleKeydown(e: KeyboardEvent) {
  emit('keydown', e)

  if (isComposing.value) return

  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    handleSend()
  }
}

function handleInput() {
  autoResize()
}

function handleFocus() {
  autoResize()
}

function handleBlur() {
  autoResize()
}

function autoResize() {
  if (textareaRef.value) {
    textareaRef.value.style.height = 'auto'
    textareaRef.value.style.height = Math.min(textareaRef.value.scrollHeight, 150) + 'px'
  }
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
}

.input-container {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  padding: 12px;
  background-color: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-large);
  transition: border-color 0.2s;
}

.input-container:focus-within {
  border-color: var(--color-primary);
}

.input-textarea {
  flex: 1;
  width: 100%;
  min-height: 24px;
  max-height: 150px;
  padding: 0;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-size: 14px;
  line-height: 1.5;
  color: var(--text-primary);
  font-family: inherit;
}

.input-textarea::placeholder {
  color: var(--text-tertiary);
}

.input-textarea:disabled {
  background: transparent;
}

.input-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.send-btn {
  width: 36px;
  height: 36px;
  padding: 0;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.send-btn:disabled {
  opacity: 0.5;
}

.input-hint {
  font-size: 11px;
  color: var(--text-tertiary);
  text-align: center;
}
</style>
