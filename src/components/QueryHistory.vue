<template>
  <div class="history-container">
    <div
      v-for="item in queryHistory"
      :key="item.id"
      class="history-card"
      @click="selectHistory(item)"
    >
      <div class="history-card-header">
        <div class="history-status" :class="{ success: item.success }">
          <el-icon v-if="item.success"><CheckCircleIcon :size="14" /></el-icon>
          <el-icon v-else><AlertCircleIcon :size="14" /></el-icon>
          <span>{{ item.success ? '成功' : '失败' }}</span>
        </div>
        <span class="history-time">{{ formatTime(item.executedAt) }}</span>
        <span class="history-duration">{{ item.duration }}ms</span>
      </div>
      <div class="history-sql-preview">{{ item.sql }}</div>
    </div>
    
    <div v-if="queryHistory.length === 0" class="empty-state mini">
      <el-icon class="empty-icon"><SearchIcon :size="48" /></el-icon>
      <p>暂无查询历史记录</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ElMessage } from 'element-plus'
import { 
  CheckCircle as CheckCircleIcon,
  AlertCircle as AlertCircleIcon,
  Search as SearchIcon
} from 'lucide-vue-next'
import { useConnectionStore } from '@/stores/connection'
import type { QueryHistory } from '@/types/database'

const store = useConnectionStore()
const queryHistory = computed(() => store.queryHistory)

function formatTime(date: Date) {
  return new Date(date).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function selectHistory(item: QueryHistory) {
  store.activeSql = item.sql
  ElMessage.success('SQL 已加载回编辑器')
}
</script>

<style scoped>
.history-container {
  height: 100%;
  padding: 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.history-card {
  background-color: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-medium);
  padding: 12px 16px;
  cursor: pointer;
  transition: var(--transition-normal);
}

.history-card:hover {
  border-color: var(--color-primary);
  transform: translateY(-1px);
  box-shadow: var(--shadow-sm);
}

.history-card-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.history-status {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-danger);
}

.history-status.success {
  color: var(--color-success);
}

.history-time, .history-duration {
  font-size: 11px;
  color: var(--text-tertiary);
}

.history-sql-preview {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: var(--text-primary);
  background: var(--bg-primary);
  padding: 6px 10px;
  border-radius: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.empty-state {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-tertiary);
}

.empty-icon {
  opacity: 0.2;
}
</style>
