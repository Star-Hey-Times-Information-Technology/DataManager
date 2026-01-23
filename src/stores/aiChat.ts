import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { AiConversation, AiMessage, AiSettings } from '@/types/ai'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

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
  const isSidebarOpen = ref(false)
  const isHistoryOpen = ref(false)

  // 当前数据库上下文
  const currentConnectionId = ref<string | null>(null)
  const currentDatabaseName = ref<string | null>(null)

  // 过滤当前数据库的对话
  const filteredConversations = computed(() => {
    if (!currentConnectionId.value || !currentDatabaseName.value) {
      return conversations.value
    }
    return conversations.value.filter(c =>
      c.connectionId === currentConnectionId.value &&
      c.databaseName === currentDatabaseName.value
    )
  })

  const activeConversation = computed(() => {
    if (!activeConversationId.value) return null
    return conversations.value.find(c => c.id === activeConversationId.value) || null
  })

  const activeMessages = computed(() => {
    return activeConversation.value?.messages || []
  })

  async function loadFromStorage() {
    try {
      const storedConversations = await invoke('get_ai_conversations')
      if (storedConversations && Array.isArray(storedConversations)) {
        conversations.value = storedConversations as AiConversation[]
        console.log('AI conversations loaded:', conversations.value.length)
      }

      const storedSettings = await invoke('get_ai_settings')
      console.log('AI settings loaded:', storedSettings)
      if (storedSettings && typeof storedSettings === 'object') {
        settings.value = { ...defaultSettings, ...storedSettings }
      }
      console.log('Current AI settings:', settings.value)
    } catch (error) {
      console.error('Failed to load AI data:', error)
    }
  }

  async function saveToStorage() {
    try {
      console.log('Saving AI settings:', settings.value)
      await invoke('store_ai_settings', { settings: settings.value })
      console.log('AI settings saved successfully')
      await invoke('store_ai_conversations', { conversations: conversations.value })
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
      updatedAt: now,
      connectionId: currentConnectionId.value || undefined,
      databaseName: currentDatabaseName.value || undefined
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

  function toggleSidebar() {
    isSidebarOpen.value = !isSidebarOpen.value
  }

  function toggleHistory() {
    isHistoryOpen.value = !isHistoryOpen.value
  }

  /**
   * 切换数据库上下文 - 当切换数据库时调用
   */
  function switchDatabaseContext(connectionId: string | null, databaseName: string | null) {
    // 如果上下文没变，不做任何操作
    if (currentConnectionId.value === connectionId && currentDatabaseName.value === databaseName) {
      return
    }

    currentConnectionId.value = connectionId
    currentDatabaseName.value = databaseName

    // 如果没有连接或数据库，清空激活的对话
    if (!connectionId || !databaseName) {
      activeConversationId.value = null
      return
    }

    // 查找当前数据库的对话
    const dbConversations = filteredConversations.value

    if (dbConversations.length > 0) {
      // 切换到该数据库最后活跃的对话
      activeConversationId.value = dbConversations[0].id
    } else {
      // 该数据库没有对话，创建新对话
      createConversation()
    }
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


  // ... (existing code)

  async function sendMessage(content: string, schemaContext?: string): Promise<string | null> {
    isLoading.value = true

    const messageId = addMessage({
      role: 'user',
      content
    })

    // 自动重命名对话：如果是默认标题 '新对话'，则使用用户第一条消息作为标题
    if (activeConversation.value && activeConversation.value.title === '新对话') {
      const newTitle = getConversationTitle(content)
      renameConversation(activeConversation.value.id, newTitle)
    }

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

    // Setup listener before sending request
    let unlisten: (() => void) | null = null;

    try {
      unlisten = await listen<string>('ai-response', (event) => {
        updateMessage(aiMessageId, {
          content: (activeConversation.value?.messages.find(m => m.id === aiMessageId)?.content || '') + event.payload,
          isStreaming: true
        })
      });

      const response = await invoke('ai_chat', {
        message: content,
        conversationId: activeConversationId.value,
        schemaContext: schemaContext || '',
        settings: settings.value
      }) as string

      // Final update to ensure everything is captured and formatting is correct
      updateMessage(aiMessageId, {
        content: response, // Use the full response returned by the backend as the source of truth
        isStreaming: false,
        sqlCode: extractSqlFromMarkdown(response)
      })

      return aiMessageId
    } catch (error) {
      console.error('Failed to send message:', error)

      updateMessage(aiMessageId, {
        content: activeConversation.value?.messages.find(m => m.id === aiMessageId)?.content || '抱歉，发生了错误。请检查 API 配置后重试。',
        isStreaming: false
      })

      return null
    } finally {
      if (unlisten) {
        unlisten();
      }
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
    // 移除 markdown 符号，将换行和多余空格替换为单个空格
    const title = firstMessage.replace(/[#*`]/g, '').replace(/\s+/g, ' ').trim()
    return title.length > maxLength ? title.substring(0, maxLength) + '...' : title
  }

  return {
    conversations,
    filteredConversations,
    activeConversationId,
    activeConversation,
    activeMessages,
    settings,
    isLoading,
    currentStreamingId,
    isSidebarOpen,
    isHistoryOpen,
    currentConnectionId,
    currentDatabaseName,
    toggleSidebar,
    toggleHistory,
    switchDatabaseContext,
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
