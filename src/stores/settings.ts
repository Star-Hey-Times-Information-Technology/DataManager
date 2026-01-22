import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { AppSettings } from '@/types/settings'
import { invoke } from '@tauri-apps/api/core'

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<AppSettings>({
    ai: {
      enabled: true,
      defaultProvider: 'minimax'
    },
    editor: {
      fontSize: 14,
      tabSize: 2,
      wordWrap: true
    },
    appearance: {
      theme: 'light'
    }
  })

  async function loadFromStorage() {
    try {
      const stored = await invoke('get_app_settings')
      if (stored && typeof stored === 'object') {
        settings.value = { ...settings.value, ...stored }
      }
    } catch (error) {
      console.error('Failed to load settings:', error)
    }
  }

  async function saveToStorage() {
    try {
      await invoke('store_app_settings', { settings: settings.value })
    } catch (error) {
      console.error('Failed to save settings:', error)
    }
  }

  async function updateSettings(updates: Partial<AppSettings>) {
    settings.value = { ...settings.value, ...updates }
    await saveToStorage()
  }

  async function resetToDefaults() {
    settings.value = {
      ai: {
        enabled: true,
        defaultProvider: 'minimax'
      },
      editor: {
        fontSize: 14,
        tabSize: 2,
        wordWrap: true
      },
      appearance: {
        theme: 'light'
      }
    }
    await saveToStorage()
  }

  return {
    settings,
    loadFromStorage,
    saveToStorage,
    updateSettings,
    resetToDefaults
  }
})
