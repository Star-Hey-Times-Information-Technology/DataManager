<template>
  <el-config-provider>
    <el-container class="app-container">
      <el-aside :width="isCollapsed ? '64px' : '280px'" class="sidebar">
        <Sidebar :is-collapsed="isCollapsed" />
        <div class="collapse-toggle" @click="isCollapsed = !isCollapsed">
          <el-icon>
            <component :is="isCollapsed ? ChevronRightIcon : ChevronLeftIcon" />
          </el-icon>
        </div>
      </el-aside>
      <el-container>
        <el-header class="header no-padding">
          <Header class="header-content" />
        </el-header>
        <el-main class="main-content">
          <MainView />
        </el-main>
      </el-container>
    </el-container>
  </el-config-provider>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Sidebar from './components/Sidebar.vue'
import Header from './components/Header.vue'
import MainView from './views/MainView.vue'
import { useConnectionStore } from '@/stores/connection'
import { useAiChatStore } from '@/stores/aiChat'
import { ChevronLeft as ChevronLeftIcon, ChevronRight as ChevronRightIcon } from 'lucide-vue-next'
import { getCurrentWindow } from '@tauri-apps/api/window'

const connectionStore = useConnectionStore()
const aiChatStore = useAiChatStore()
const isCollapsed = ref(false)

// 应用启动时加载保存的连接配置和AI设置
onMounted(async () => {
  const appWindow = getCurrentWindow()
  try {
    await appWindow.ready()
  } catch (e) {
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  await connectionStore.loadSavedConnections()
  await aiChatStore.loadFromStorage()
})
</script>

<style scoped>
.app-container {
  width: 100%;
  height: 100vh;
  background-color: var(--bg-primary);
}

.sidebar {
  position: relative;
  background-color: var(--bg-secondary);
  border-right: 1px solid var(--border-color);
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: visible; /* Allow toggle button to hang out if needed, but here it's inside */
}

.collapse-toggle {
  position: absolute;
  right: -12px;
  top: 32px;
  width: 24px;
  height: 24px;
  background-color: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 1000;
  color: var(--text-secondary);
  transition: all 0.2s;
  box-shadow: var(--shadow-sm);
}

.collapse-toggle:hover {
  color: var(--color-primary);
  border-color: var(--color-primary);
  transform: scale(1.1);
}

.header.no-padding {
  height: 64px !important;
  padding: 0 !important;
  margin: 0 !important;
  display: flex;
  align-items: stretch; /* 确保子元素高度拉满 */
  z-index: 100;
  overflow: hidden;
}

.header-content {
  width: 100% !important;
  height: 100% !important;
}

.main-content {
  padding: 16px;
  background-color: var(--bg-primary);
  overflow: hidden;
}
</style>
