import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'
import App from './App.vue'
import './style.css'

const app = createApp(App)

for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component)
}

const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

app.use(pinia)
app.use(ElementPlus)

// 全局错误处理，捕获非预期错误
app.config.errorHandler = (err, _instance, _info) => {
  // 忽略剪贴板相关错误（可能来自第三方库）
  if (err instanceof Error) {
    const msg = err.message.toLowerCase()
    if (msg.includes('clipboard') || msg.includes('image') || msg.includes('model')) {
      console.warn('错误已忽略:', err.message)
      return
    }
  }
  console.error('Vue 错误:', err)
}

// 捕获 WebView 中的未处理错误
window.addEventListener('error', (event) => {
  if (event.error instanceof Error) {
    const msg = event.error.message.toLowerCase()
    // 忽略剪贴板、AI 模型等相关的错误
    if (msg.includes('clipboard') || 
        msg.includes('image') || 
        msg.includes('model') ||
        msg.includes('cannot read')) {
      event.preventDefault()
      console.warn('错误已忽略:', event.error.message)
    }
  }
})

// 捕获未处理的 Promise  rejection
window.addEventListener('unhandledrejection', (event) => {
  if (event.reason instanceof Error) {
    const msg = event.reason.message.toLowerCase()
    if (msg.includes('clipboard') || 
        msg.includes('image') || 
        msg.includes('model') ||
        msg.includes('cannot read')) {
      event.preventDefault()
      console.warn('Promise 错误已忽略:', event.reason.message)
    }
  }
})

app.mount('#app')
