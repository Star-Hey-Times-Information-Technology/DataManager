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
  background-color: #FFFFFF;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid #E2E8F0;
}

.sidebar-title {
  font-size: 14px;
  font-weight: 600;
  color: #0F172A; /* Slate 900 */
}

.sidebar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.add-btn,
.collapse-btn {
  padding: 6px;
  color: #64748B; /* Slate 500 */
  border-radius: 6px;
  transition: all 0.2s;
}

.add-btn:hover,
.collapse-btn:hover {
  color: #2563EB;
  background-color: #EFF6FF; /* Blue 50 */
}

.conversations-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}

.conversation-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  margin-bottom: 4px;
  border: 1px solid transparent;
}

.conversation-item:hover {
  background-color: #F8FAFC; /* Slate 50 */
  border-color: #E2E8F0;
}

.conversation-item.active {
  background-color: #EFF6FF; /* Blue 50 */
  border-color: #BFDBFE; /* Blue 200 */
}

.conversation-content {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.conversation-icon {
  color: #94A3B8; /* Slate 400 */
  flex-shrink: 0;
  transition: color 0.2s;
}

.conversation-item.active .conversation-icon {
  color: #2563EB;
}

.conversation-title {
  font-size: 13px;
  color: #334155; /* Slate 700 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
}

.conversation-item.active .conversation-title {
  color: #1D4ED8; /* Blue 700 */
  font-weight: 600;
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
  color: #94A3B8;
}

.action-btn:hover {
  color: #334155;
  background-color: rgba(0,0,0,0.05);
  border-radius: 4px;
}

.empty-state {
  padding: 40px 20px;
  display: flex;
  justify-content: center;
}

.sidebar-footer {
  padding: 12px 20px;
  border-top: 1px solid #E2E8F0;
  background-color: #F8FAFC;
}

.conversation-count {
  font-size: 12px;
  color: #64748B;
  text-align: center;
}
</style>
