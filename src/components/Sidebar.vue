<template>
  <div class="sidebar-container" :class="{ collapsed: isCollapsed }">
    <div class="sidebar-header">
      <div class="app-logo">
        <div class="logo-box">
          <DatabaseIcon :size="20" />
        </div>
        <span v-if="!isCollapsed" class="logo-text">DataHandler</span>
      </div>
      <el-button type="primary" class="create-btn" @click="openNewConnectionDialog">
        <el-icon :class="{ 'mr-1': !isCollapsed }"><PlusIcon :size="16" /></el-icon>
        <span v-if="!isCollapsed">新建连接</span>
      </el-button>
    </div>
    
    <div class="connection-list">
      <div class="connection-item" v-for="conn in connections" :key="conn.id"
           :class="{ active: activeConnectionId === conn.id }"
           @click="selectConnection(conn)"
           @contextmenu.prevent="handleContextMenu($event, conn)">
        <el-tooltip :content="conn.name" placement="right" :disabled="!isCollapsed">
          <div class="icon-wrapper" :class="conn.type">
            <component :is="getConnectionIcon(conn.type)" :size="18" />
          </div>
        </el-tooltip>
        
        <div v-if="!isCollapsed" class="connection-info">
          <span class="connection-name">{{ conn.name }}</span>
          <div class="status-indicator">
            <span class="dot" :class="{ connected: isConnected(conn.id!) }"></span>
            <span class="status-text">{{ isConnected(conn.id!) ? '在线' : '离线' }}</span>
          </div>
        </div>
        
      <!-- 侧边栏底部连接控制（如果未连接） -->
      <div v-if="!isCollapsed && !isConnected(conn.id!)" class="connection-action-standalone">
        <el-button 
          type="primary" 
          size="small"
          class="pulse-connect-btn"
          :loading="connectingId === conn.id"
          @click="handleConnect(conn)"
        >
          连接
        </el-button>
      </div>

      <!-- 操作按钮 (具象化断开连接) -->
      <div v-if="!isCollapsed && isConnected(conn.id!)" class="connection-actions active" @click.stop>
        <el-button 
          type="danger" 
          class="disconnect-hero-btn"
          @click="handleDisconnect(conn.id!)"
        >
          <el-icon class="disconnect-icon"><StopCircleIcon :size="16" /></el-icon>
          <span>断开</span>
        </el-button>
      </div>

      <!-- 折叠状态下的简单按钮 -->
      <div v-if="isCollapsed && isConnected(conn.id!)" class="connection-actions-collapsed" @click.stop>
        <el-tooltip content="断开连接" placement="right">
          <div class="mini-disconnect-btn" @click="handleDisconnect(conn.id!)">
            <StopCircleIcon :size="16" />
          </div>
        </el-tooltip>
      </div>
      </div>
      
      <div v-if="connections.length === 0" class="empty-state">
        <el-icon class="empty-icon"><DatabaseIcon :size="isCollapsed ? 24 : 48" /></el-icon>
        <p v-if="!isCollapsed">暂无连接配置</p>
      </div>
    </div>

    <!-- 右键菜单 -->
    <Teleport to="body">
      <div 
        v-if="showContextMenu" 
        class="connection-context-menu" 
        :style="contextMenuStyle"
        @click.stop
        @contextmenu.stop
      >
        <div class="context-menu-item" @click="menuEditConnection">
          <el-icon class="context-menu-item-icon"><EditIcon :size="14" /></el-icon>
          <span>编辑连接</span>
        </div>
        <div class="context-menu-divider"></div>
        <div class="context-menu-item danger" @click="menuDeleteConnection">
          <el-icon class="context-menu-item-icon"><Trash2Icon :size="14" /></el-icon>
          <span>删除连接</span>
        </div>
      </div>
    </Teleport>

    <ConnectionDialog 
      v-model="showConnectionDialog" 
      :edit-data="editingConnection"
      @save="handleSaveConnection" 
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { 
  Plus as PlusIcon, 
  Database as DatabaseIcon, 
  StopCircle as StopCircleIcon,
  LayoutGrid as MySQLIcon,
  Cpu as PostgreSQLIcon,
  Layers as SQLiteIcon,
  Edit as EditIcon,
  Trash2 as Trash2Icon
} from 'lucide-vue-next'
import { useConnectionStore } from '@/stores/connection'
import ConnectionDialog from './ConnectionDialog.vue'
import type { ConnectionConfig } from '@/types/database'

const props = defineProps<{
  isCollapsed: boolean
}>()

const store = useConnectionStore()
const showConnectionDialog = ref(false)
const connectingId = ref<string | null>(null)
const editingConnection = ref<ConnectionConfig | undefined>(undefined)

// 右键菜单状态
const showContextMenu = ref(false)
const menuPosX = ref(0)
const menuPosY = ref(0)
const contextMenuConnection = ref<ConnectionConfig | null>(null)

const contextMenuStyle = computed(() => ({
  left: `${menuPosX.value}px`,
  top: `${menuPosY.value}px`
}))

const connections = computed(() => store.connections)
const activeConnectionId = computed(() => store.activeConnectionId)

function isConnected(id: string) {
  return store.connectionStates.get(id)?.connected
}

function getConnectionIcon(type: string) {
  const icons: Record<string, any> = {
    mysql: MySQLIcon,
    postgresql: PostgreSQLIcon,
    sqlite: SQLiteIcon
  }
  return icons[type] || DatabaseIcon
}

function selectConnection(conn: ConnectionConfig) {
  store.setActiveConnection(conn.id!)
}

// 新建连接
function openNewConnectionDialog() {
  editingConnection.value = undefined
  showConnectionDialog.value = true
}

// 右键菜单处理
function handleContextMenu(event: MouseEvent, conn: ConnectionConfig) {
  event.preventDefault()
  event.stopPropagation()
  
  contextMenuConnection.value = conn
  menuPosX.value = event.clientX
  menuPosY.value = event.clientY
  showContextMenu.value = true
  
  nextTick(() => {
    window.addEventListener('click', closeContextMenu)
    window.addEventListener('contextmenu', closeContextMenu)
  })
}

function closeContextMenu() {
  showContextMenu.value = false
  window.removeEventListener('click', closeContextMenu)
  window.removeEventListener('contextmenu', closeContextMenu)
}

// 编辑连接
function menuEditConnection() {
  if (!contextMenuConnection.value) return
  closeContextMenu()
  
  editingConnection.value = { ...contextMenuConnection.value }
  showConnectionDialog.value = true
}

// 删除连接
async function menuDeleteConnection() {
  if (!contextMenuConnection.value) return
  const conn = contextMenuConnection.value
  closeContextMenu()
  
  try {
    await ElMessageBox.confirm(
      `确定要删除 "${conn.name}" 的连接配置吗？`,
      '删除确认',
      {
        confirmButtonText: '立即删除',
        cancelButtonText: '取消',
        type: 'warning',
        buttonSize: 'default',
        draggable: true,
        closeOnClickModal: false,
        customClass: 'hero-message-box'
      }
    )
    
    // 如果已连接，先断开
    if (isConnected(conn.id!)) {
      await store.disconnectFromDatabase(conn.id!)
    }
    
    store.removeConnection(conn.id!)
    ElMessage.success('连接已删除')
  } catch {
    // 用户取消
  }
}

onUnmounted(() => {
  window.removeEventListener('click', closeContextMenu)
  window.removeEventListener('contextmenu', closeContextMenu)
})

async function handleConnect(conn: ConnectionConfig) {
  try {
    connectingId.value = conn.id!
    await store.connectToDatabase(conn)
    store.setActiveConnection(conn.id!)
    ElMessage.success(`已连接到 ${conn.name}`)
  } catch (error: any) {
    ElMessage.error(`连接失败: ${error}`)
  } finally {
    connectingId.value = null
  }
}

async function handleDisconnect(id: string) {
  try {
    await store.disconnectFromDatabase(id)
    ElMessage.success('已断开连接')
  } catch (error: any) {
    ElMessage.error(`断开失败: ${error}`)
  }
}

async function handleSaveConnection(config: ConnectionConfig) {
  if (config.id) {
    store.updateConnection(config.id, config)
  } else {
    const newId = store.addConnection(config)
    config.id = newId
    
    // 显示连接中的 Loading 状态
    connectingId.value = newId
    
    try {
      await store.connectToDatabase(config)
      store.setActiveConnection(newId)
      ElMessage.success(`已连接到 ${config.name}`)
    } catch (error: any) {
      // 错误已在 store 中处理，此处只需停止 loading
    } finally {
      connectingId.value = null
    }
  }
}
</script>

<style scoped>
.sidebar-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 16px;
  background-color: var(--bg-secondary);
  transition: padding 0.3s;
}

.sidebar-container.collapsed {
  padding: 16px 8px;
}

.sidebar-header {
  margin-bottom: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.sidebar-container.collapsed .sidebar-header {
  align-items: center;
}

.app-logo {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px;
}

.logo-box {
  width: 32px;
  height: 32px;
  background: var(--color-primary);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  box-shadow: 0 4px 10px rgba(82, 102, 255, 0.3);
  flex-shrink: 0;
}

.logo-text {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.5px;
  color: var(--text-primary);
  white-space: nowrap;
}

.create-btn {
  width: 100%;
  height: 44px;
  border-radius: var(--radius-medium);
  font-weight: 600;
  box-shadow: var(--shadow-sm);
  transition: var(--transition-normal);
  padding: 0;
}

.sidebar-container.collapsed .create-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
}

.create-btn:hover {
  transform: translateY(-1px);
  box-shadow: var(--shadow-md);
}

.connection-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.connection-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: var(--radius-medium);
  cursor: pointer;
  transition: var(--transition-normal);
  border: 1px solid transparent;
}

.sidebar-container.collapsed .connection-item {
  padding: 8px;
  justify-content: center;
}

.connection-item:hover {
  background-color: var(--bg-tertiary);
  box-shadow: var(--shadow-sm);
}

.connection-item.active {
  background-color: var(--bg-primary);
  border-color: var(--color-primary);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
}

.icon-wrapper {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-small);
  background-color: var(--bg-tertiary);
  color: var(--text-secondary);
  transition: var(--transition-normal);
}

.connection-item.active .icon-wrapper {
  background-color: var(--color-primary);
  color: white;
}

.connection-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.connection-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--text-tertiary);
}

.dot.connected {
  background-color: var(--color-primary);
  box-shadow: 0 0 10px rgba(var(--color-primary-rgb), 0.5);
  animation: pulse-border 2s infinite;
}

@keyframes pulse-border {
  0% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.2); opacity: 0.8; }
  100% { transform: scale(1); opacity: 1; }
}

.status-text {
  font-size: 11px;
  color: var(--text-secondary);
  font-weight: 500;
}

.connection-action-standalone {
  margin-left: auto;
}

.pulse-connect-btn {
  background: var(--color-primary) !important;
  border: none !important;
  color: white !important;
  font-weight: 600 !important;
  padding: 4px 12px !important;
  border-radius: var(--radius-small) !important;
  box-shadow: 0 0 0 0 rgba(82, 102, 255, 0.4);
  animation: pulse-button 2s infinite;
}

@keyframes pulse-button {
  0% {
    box-shadow: 0 0 0 0 rgba(82, 102, 255, 0.4);
  }
  70% {
    box-shadow: 0 0 0 10px rgba(82, 102, 255, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(82, 102, 255, 0);
  }
}

.connection-actions {
  margin-left: auto;
  opacity: 0;
  transition: var(--transition-normal);
  display: flex;
  align-items: center;
}

.connection-item:hover .connection-actions,
.connection-item.active .connection-actions {
  opacity: 1;
}

.disconnect-hero-btn {
  background: rgba(244, 63, 94, 0.1) !important;
  border: 1px solid rgba(244, 63, 94, 0.2) !important;
  color: #f43f5e !important;
  font-weight: 600 !important;
  padding: 4px 10px !important;
  height: 28px !important;
  border-radius: var(--radius-small) !important;
  display: flex !important;
  align-items: center !important;
  gap: 4px !important;
  font-size: 12px !important;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
}

.disconnect-hero-btn:hover {
  background: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%) !important;
  border-color: transparent !important;
  color: white !important;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(244, 63, 94, 0.4);
}

.disconnect-icon {
  animation: disconnect-pulse 2s infinite ease-in-out;
}

@keyframes disconnect-pulse {
  0% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.15); opacity: 0.8; }
  100% { transform: scale(1); opacity: 1; }
}

.connection-actions-collapsed {
  position: absolute;
  top: 0;
  right: 0;
  transform: translate(25%, -25%);
  z-index: 10;
}

.mini-disconnect-btn {
  width: 20px;
  height: 20px;
  background: #f43f5e;
  color: white;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(244, 63, 94, 0.4);
  transition: all 0.2s;
}

.mini-disconnect-btn:hover {
  transform: scale(1.2);
  background: #e11d48;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  color: var(--text-tertiary);
  gap: 12px;
}

.empty-icon {
  opacity: 0.2;
}

.mr-2 {
  margin-right: 8px;
}

/* 右键菜单样式 */
.connection-context-menu {
  position: fixed;
  z-index: 9999;
  min-width: 180px;
  padding: 6px;
  background: var(--card-bg);
  backdrop-filter: blur(var(--blur-amount));
  -webkit-backdrop-filter: blur(var(--blur-amount));
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: var(--radius-medium);
  box-shadow: 
    0 10px 15px -3px rgba(0, 0, 0, 0.1),
    0 4px 6px -4px rgba(0, 0, 0, 0.1),
    0 0 0 1px rgba(0, 0, 0, 0.05);
}

.dark-theme .connection-context-menu,
[data-theme='dark'] .connection-context-menu {
  border: 1px solid var(--border-color);
  box-shadow: 
    0 10px 15px -3px rgba(0, 0, 0, 0.4),
    0 4px 6px -4px rgba(0, 0, 0, 0.4),
    0 0 0 1px rgba(255, 255, 255, 0.05);
}

.context-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-radius: var(--radius-small);
  cursor: pointer;
  font-size: 13px;
  color: var(--text-secondary);
  transition: var(--transition-fast);
}

.context-menu-item:hover {
  background-color: var(--bg-tertiary);
  color: var(--color-primary);
}

.context-menu-item.danger {
  color: var(--color-danger);
}

.context-menu-item.danger:hover {
  background-color: rgba(244, 63, 94, 0.08);
  color: var(--color-danger);
}

.context-menu-item-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.context-menu-item:hover .context-menu-item-icon {
  color: var(--color-primary);
}

.context-menu-item.danger .context-menu-item-icon {
  color: currentColor;
}

.context-menu-divider {
  height: 1px;
  background-color: var(--divider-color);
  margin: 4px;
}
</style>
