import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue()],
  // 防止 Vite 遮蔽 Rust 错误
  clearScreen: false,
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  server: {
    // Tauri 期望固定端口，如果端口被占用则报错
    port: 3000,
    strictPort: true,
    // 如果在 macOS 上遇到 HMR 问题，显式设置 host
    host: '0.0.0.0',
    hmr: {
      protocol: 'ws',
      host: 'localhost',
      port: 3001
    }
  },
  build: {
    // 为 Chrome 105+ 优化，Tauri 使用系统 webview
    target: 'esnext'
  }
})
