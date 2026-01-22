import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { AiConversation, AiMessage, AiSettings } from '@/types/ai'
import { invoke } from '@tauri-apps/api/core'

const MAX_CONVERSATIONS = 100

const defaultSettings: AiSettings = {
  provider: 'minimax',
  apiKey: '',
  model: 'MiniMax-M2.1',
  endpoint: 'https://api.minimaxi.com/v1/chat/completions',
  temperature: 0.3,
  maxTokens: 2048,
  enableStreaming: false,
  autoInjectSchema: true
}

export const useAiChatStore = defineStore('aiChat', () => {
  const conversations = ref<AiConversation[]>([])
  const activeConversationId = ref<string | null>(null)
  const settings = ref<AiSettings>({ ...defaultSettings })
  const isLoading = ref(false)
  const currentStreamingId = ref<string | null>(null)

  const activeConversation = computed(() => {
    if (!activeConversationId.value) return null
    return conversations.value.find(c => c.id === activeConversationId.value) || null
  })

  const activeMessages = computed(() => {
    return activeConversation.value?.messages || []
  })

  async function loadFromStorage() {
    try {
      const storedConversations = await invoke('load_ai_conversations')
      if (storedConversations && Array.isArray(storedConversations)) {
        conversations.value = storedConversations as AiConversation[]
      }

      const storedSettings = await invoke('get_ai_settings')
      if (storedSettings && typeof storedSettings === 'object') {
        settings.value = { ...defaultSettings, ...storedSettings }
      }
    } catch (error) {
      console.error('Failed to load AI data:', error)
    }
  }

  async function saveToStorage() {
    try {
      await invoke('store_ai_conversations', { conversations: conversations.value })
      await invoke('store_ai_settings', { settings: settings.value })
    } catch (error) {
      console.error('Failed to save AI data:', error)
    }
  }

  function createConversation(title?: string): AiConversation {
    const id = `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const now = Date.now()

    const conversation: AiConversation = {
      id,
      title: title || '新对话',
      messages: [],
      createdAt: now,
      updatedAt: now
    }

    conversations.value.unshift(conversation)
    activeConversationId.value = id

    pruneConversations()
    saveToStorage()

    return conversation
  }

  function deleteConversation(id: string) {
    const index = conversations.value.findIndex(c => c.id === id)
    if (index === -1) return

    conversations.value.splice(index, 1)

    if (activeConversationId.value === id) {
      activeConversationId.value = conversations.value[0]?.id || null
    }

    saveToStorage()
  }

  function switchConversation(id: string) {
    activeConversationId.value = id
  }

  function renameConversation(id: string, newTitle: string) {
    const conversation = conversations.value.find(c => c.id === id)
    if (conversation) {
      conversation.title = newTitle
      conversation.updatedAt = Date.now()
      saveToStorage()
    }
  }

  function addMessage(message: Omit<AiMessage, 'id' | 'timestamp'>) {
    if (!activeConversation.value) {
      createConversation()
    }

    const conversation = activeConversation.value
    if (!conversation) return

    const newMessage: AiMessage = {
      ...message,
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now()
    }

    conversation.messages.push(newMessage)
    conversation.updatedAt = Date.now()

    saveToStorage()

    return newMessage.id
  }

  function updateMessage(messageId: string, updates: Partial<AiMessage>) {
    if (!activeConversation.value) return

    const message = activeConversation.value.messages.find(m => m.id === messageId)
    if (message) {
      Object.assign(message, updates)
      saveToStorage()
    }
  }

  function pruneConversations() {
    if (conversations.value.length > MAX_CONVERSATIONS) {
      conversations.value = conversations.value
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_CONVERSATIONS)
    }
  }

  async function clearAllConversations() {
    conversations.value = []
    activeConversationId.value = null
    await saveToStorage()
  }

  async function updateSettings(newSettings: Partial<AiSettings>) {
    settings.value = { ...settings.value, ...newSettings }
    await saveToStorage()
  }

  async function testConnection(customSettings?: AiSettings): Promise<{ success: boolean; error?: string }> {
    try {
      const settingsToUse = customSettings || settings.value
      const result = await invoke('test_ai_connection', { settings: settingsToUse })
      return { success: result as boolean }
    } catch (error: any) {
      return { success: false, error: error.message || error.toString() || '未知错误' }
    }
  }

  async function sendMessage(content: string, schemaContext?: string): Promise<string | null> {
    isLoading.value = true

    const messageId = addMessage({
      role: 'user',
      content
    })

    if (!messageId) {
      isLoading.value = false
      return null
    }

    const aiMessageId = addMessage({
      role: 'assistant',
      content: '',
      isStreaming: true
    })

    if (!aiMessageId) {
      isLoading.value = false
      return null
    }

    currentStreamingId.value = aiMessageId

    try {
      const response = await invoke('ai_chat', {
        message: content,
        conversationId: activeConversationId.value,
        schemaContext: schemaContext || '',
        settings: settings.value
      }) as string

      updateMessage(aiMessageId, {
        content: response,
        isStreaming: false,
        sqlCode: extractSqlFromMarkdown(response)
      })

      return aiMessageId
    } catch (error) {
      console.error('Failed to send message:', error)

      updateMessage(aiMessageId, {
        content: '抱歉，发生了错误。请检查 API 配置后重试。',
        isStreaming: false
      })

      return null
    } finally {
      isLoading.value = false
      currentStreamingId.value = null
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

  function getConversationTitle(firstMessage: string): string {
    const maxLength = 30
    const title = firstMessage.replace(/[#*`]/g, '').trim()
    return title.length > maxLength ? title.substring(0, maxLength) + '...' : title
  }

  return {
    conversations,
    activeConversationId,
    activeConversation,
    activeMessages,
    settings,
    isLoading,
    currentStreamingId,
    loadFromStorage,
    createConversation,
    deleteConversation,
    switchConversation,
    renameConversation,
    addMessage,
    updateMessage,
    clearAllConversations,
    updateSettings,
    testConnection,
    sendMessage,
    getConversationTitle
  }
})
