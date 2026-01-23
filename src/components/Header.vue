<template>
  <div class="header-container glass-effect">
    <div class="header-left">
      <div v-if="activeConnectionId" class="connection-status-chip" :class="{ connected: isConnected }">
        <el-icon class="status-icon">
          <component :is="isConnected ? LinkIcon : Link2OffIcon" :size="14" />
        </el-icon>
        <span class="status-label">{{ isConnected ? '已连接' : '待连接' }}</span>
      </div>
    </div>
    
    <div class="header-right fill-remaining">
      <!-- 填充宽度的背景条，但不可交互 -->
      <div class="full-width-bar"></div>
      
      <!-- AI 助手开关 -->
      <el-tooltip :content="aiStore.isSidebarOpen ? '收起 AI 助手' : '展开 AI 助手'" placement="bottom">
        <div 
          class="ai-toggle-btn"
          :class="{ active: aiStore.isSidebarOpen }"
          @click="aiStore.toggleSidebar"
        >
          <el-icon><SparklesIcon :size="18" /></el-icon>
        </div>
      </el-tooltip>
      
      <!-- 实际可交互的设置菜单 -->
      <el-dropdown trigger="click" @command="handleCommand" placement="bottom-end">
        <div class="settings-action-trigger">
          <el-icon class="settings-icon"><SettingsIcon :size="18" /></el-icon>
        </div>
        <template #dropdown>
          <el-dropdown-menu class="settings-dropdown-menu">
            <el-dropdown-item command="settings">
              <el-icon><SettingsIcon :size="14" /></el-icon>
              <span>应用设置</span>
            </el-dropdown-item>
            <el-dropdown-item command="about">
              <el-icon><InfoIcon :size="14" /></el-icon>
              <span>关于</span>
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>

    <!-- 关于对话框 -->
    <el-dialog
      v-model="aboutDialogVisible"
      title="关于"
      width="380px"
      center
      align-center
      append-to-body
      class="custom-about-dialog"
    >
      <div class="about-content">
        <div class="about-logo">
          <img src="/logo_transparent100.png" alt="Logo" />
        </div>
        <h3 class="app-name">DataHandler</h3>
        <p class="app-version">版本号: v0.1.0</p>
        <p class="app-desc">基于 Tauri + Vue3 + Rust 的现代化数据库管理专家</p>
        <div class="copyright">© 2026 星赫时代(上海)信息科技有限公司</div>
      </div>
    </el-dialog>

    <!-- 设置对话框 -->
    <SettingsDialog
      v-model="settingsDialogVisible"
      ref="settingsDialogRef"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { 
  Settings as SettingsIcon,
  Link as LinkIcon,
  Link2Off as Link2OffIcon,
  Info as InfoIcon,
  Sparkles as SparklesIcon
} from 'lucide-vue-next'
import { useConnectionStore } from '@/stores/connection'
import { useAiChatStore } from '@/stores/aiChat'
import { ref } from 'vue'
import SettingsDialog from './SettingsDialog.vue'

const store = useConnectionStore()
const aiStore = useAiChatStore()

const activeConnectionId = computed(() => store.activeConnectionId)
const isConnected = computed(() => 
  activeConnectionId.value ? store.connectionStates.get(activeConnectionId.value)?.connected : false
)

const aboutDialogVisible = ref(false)
const settingsDialogVisible = ref(false)
const settingsDialogRef = ref()

const handleCommand = (command: string) => {
  if (command === 'about') {
    aboutDialogVisible.value = true
  } else if (command === 'settings') {
    settingsDialogVisible.value = true
  }
}
</script>

<style scoped>
.header-container {
  display: flex;
  align-items: stretch; /* 子元素垂直拉满 */
  height: 100%;
  width: 100%; /* 宽度拉满 */
  padding-left: 24px;
  padding-right: 24px;
  border-bottom: 1px solid var(--border-color);
  background-color: var(--bg-secondary);
}

.header-left {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.header-right.fill-remaining {
  flex: 1;
  display: flex;
  align-items: stretch; /* 垂直拉满 */
  margin-left: 20px;
}

.connection-status-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  background-color: var(--bg-tertiary);
  border-radius: var(--radius-full);
  border: 1px solid var(--divider-color);
  transition: var(--transition-normal);
}

.connection-status-chip.connected {
  background-color: rgba(var(--color-primary-rgb), 0.1);
  border-color: rgba(var(--color-primary-rgb), 0.2);
  color: var(--color-primary);
}

.status-label {
  font-size: 12px;
  font-weight: 600;
}

.search-wrapper {
  position: relative;
  width: 400px;
}

.custom-search :deep(.el-input__wrapper) {
  background-color: var(--bg-secondary);
  border-radius: var(--radius-medium);
  box-shadow: none;
  border: 1px solid transparent;
  transition: var(--transition-normal);
  padding: 4px 12px;
}

.custom-search :deep(.el-input__wrapper.is-focus) {
  background-color: var(--bg-primary);
  border-color: var(--color-primary);
  box-shadow: 0 4px 12px rgba(82, 102, 255, 0.1);
}

.header-right.fill-remaining {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: flex-end; /* 按钮整体靠右 */
  margin-left: 20px;
  position: relative; /* 为背景条定位 */
}

.full-width-bar {
  position: absolute;
  left: 0;
  right: 0;
  top: 14px; /* 上下留一点空隙，形成胶囊感 */
  bottom: 14px;
  background-color: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-medium);
  z-index: 1;
  pointer-events: none; /* 仅作为背景装饰，不响应点击 */
}

.settings-action-trigger {
  position: relative;
  z-index: 2;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 12px;
  color: var(--text-secondary);
  cursor: pointer;
  border-radius: var(--radius-small);
  transition: all 0.2s;
}

.settings-action-trigger:hover {
  background-color: var(--bg-tertiary); /* 仅在该按钮区域高亮 */
  color: var(--color-primary);
}

.settings-icon {
  transition: transform 0.3s;
}

.settings-action-trigger:hover .settings-icon {
  transform: rotate(30deg);
}

.user-avatar {
  background-color: var(--bg-secondary);
  color: var(--text-secondary);
  cursor: pointer;
  border: 1px solid var(--border-color);
  transition: var(--transition-normal);
}

.user-avatar:hover {
  border-color: var(--color-primary);
}

.ai-toggle-btn {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 12px;
  color: var(--text-secondary);
  border-radius: var(--radius-small);
  cursor: pointer;
  z-index: 2;
  transition: all 0.2s;
}

.ai-toggle-btn:hover,
.ai-toggle-btn.active {
  background-color: var(--bg-tertiary);
  color: var(--color-primary) !important;
}

.custom-dropdown {
  border-radius: var(--radius-medium);
  padding: 8px;
  box-shadow: var(--shadow-lg);
}

.mr-2 {
  margin-right: 8px;
}

/* 关于对话框样式 */
.about-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 20px 0;
}

.about-logo {
  width: 80px;
  height: 80px;
  margin-bottom: 20px;
  background-color: var(--bg-primary);
  border-radius: 16px;
  padding: 12px;
  box-shadow: var(--shadow-sm);
}

.about-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.app-name {
  margin: 0 0 12px 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.app-version {
  margin: 0 0 16px 0;
  font-size: 13px;
  color: var(--color-primary);
  font-weight: 600;
  background-color: rgba(var(--color-primary-rgb), 0.1);
  padding: 4px 12px;
  border-radius: var(--radius-full);
}

.app-desc {
  font-size: 14px;
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 24px;
  max-width: 320px;
}

.copyright {
  font-size: 12px;
  color: var(--text-tertiary);
}

:deep(.settings-dropdown-menu) {
  min-width: 120px;
  border-radius: var(--radius-medium);
}

:global(.el-popper.is-light.settings-dropdown-popper) {
  margin-right: 16px !important;
}
</style>
