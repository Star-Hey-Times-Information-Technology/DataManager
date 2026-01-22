export interface AppSettings {
  ai: {
    enabled: boolean
    defaultProvider: string
  }
  editor: {
    fontSize: number
    tabSize: number
    wordWrap: boolean
  }
  appearance: {
    theme: 'light' | 'dark' | 'auto'
  }
}

export const defaultAppSettings: AppSettings = {
  ai: {
    enabled: true,
    defaultProvider: 'dashscope'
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
