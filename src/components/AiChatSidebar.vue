<template>
  <div class="ai-chat-sidebar">
    <div class="sidebar-header">
      <span class="sidebar-title">对话历史</span>
      <div class="sidebar-actions">
        <el-button class="add-btn" text @click="$emit('create')">
          <el-icon><PlusIcon :size="16" /></el-icon>
        </el-button>
        <el-button class="collapse-btn" text @click="$emit('collapse')">
          <el-icon><PanelLeftCloseIcon :size="16" /></el-icon>
        </el-button>
      </div>
    </div>

    <div class="conversations-list">
      <div
        v-for="conv in sortedConversations"
        :key="conv.id"
        :class="['conversation-item', { active: conv.id === activeId }]"
        @click="$emit('select', conv.id)"
      >
        <div class="conversation-content">
          <el-icon class="conversation-icon">
            <MessageSquareIcon :size="14" />
          </el-icon>
          <span class="conversation-title">{{ conv.title }}</span>
        </div>
        <div class="conversation-actions">
          <el-dropdown trigger="click" @command="(cmd: string) => handleCommand(cmd, conv.id)">
            <el-button class="action-btn" text size="small">
              <el-icon><MoreHorizontalIcon :size="14" /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="rename">
                  <el-icon><Edit2Icon :size="14" /></el-icon>
                  重命名
                </el-dropdown-item>
                <el-dropdown-item command="delete" divided>
                  <el-icon><Trash2Icon :size="14" /></el-icon>
                  删除
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>

      <div v-if="conversations.length === 0" class="empty-state">
        <el-empty description="暂无对话" :image-size="60" />
      </div>
    </div>

    <div class="sidebar-footer">
      <div class="conversation-count">
        共 {{ conversations.length }} 条对话
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  Plus as PlusIcon,
  PanelLeftClose as PanelLeftCloseIcon,
  MessageSquare as MessageSquareIcon,
  MoreHorizontal as MoreHorizontalIcon,
  Edit2 as Edit2Icon,
  Trash2 as Trash2Icon
} from 'lucide-vue-next'
import type { AiConversation } from '@/types/ai'

const props = defineProps<{
  conversations: AiConversation[]
  activeId: string | null
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'create'): void
  (e: 'delete', id: string): void
  (e: 'rename', id: string, newTitle: string): void
  (e: 'collapse'): void
}>()

const sortedConversations = computed(() => {
  return [...props.conversations].sort((a, b) => b.updatedAt - a.updatedAt)
})

function handleCommand(command: string, id: string) {
  switch (command) {
    case 'rename':
      handleRename(id)
      break
    case 'delete':
      emit('delete', id)
      break
  }
}

function handleRename(id: string) {
  const conv = props.conversations.find(c => c.id === id)
  if (!conv) return

  const { ElMessageBox } = window as any
  
  ElMessageBox.prompt('输入新的对话名称', '重命名', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    inputValue: conv.title,
    inputPattern: /\S+/,
    inputErrorMessage: '名称不能为空'
  }).then(({ value }: { value: string }) => {
    emit('rename', id, value)
  }).catch(() => {})
}
</script>

<style scoped>
.ai-chat-sidebar {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-secondary);
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--divider-color);
}

.sidebar-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.sidebar-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.add-btn,
.collapse-btn {
  padding: 4px;
  color: var(--text-tertiary);
}

.add-btn:hover,
.collapse-btn:hover {
  color: var(--color-primary);
}

.conversations-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.conversation-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: var(--radius-small);
  cursor: pointer;
  transition: all 0.2s;
  margin-bottom: 2px;
}

.conversation-item:hover {
  background-color: var(--bg-tertiary);
}

.conversation-item.active {
  background-color: rgba(var(--color-primary-rgb), 0.1);
}

.conversation-content {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
}

.conversation-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.conversation-item.active .conversation-icon {
  color: var(--color-primary);
}

.conversation-title {
  font-size: 13px;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.conversation-item.active .conversation-title {
  color: var(--color-primary);
  font-weight: 500;
}

.conversation-actions {
  opacity: 0;
  transition: opacity 0.2s;
}

.conversation-item:hover .conversation-actions {
  opacity: 1;
}

.action-btn {
  padding: 4px;
  color: var(--text-tertiary);
}

.action-btn:hover {
  color: var(--text-primary);
}

.empty-state {
  padding: 32px 16px;
}

.sidebar-footer {
  padding: 12px 16px;
  border-top: 1px solid var(--divider-color);
}

.conversation-count {
  font-size: 11px;
  color: var(--text-tertiary);
}
</style>
