<template>
  <el-dialog v-model="visible" :title="isEdit ? '编辑连接' : '新建连接'" width="500px">
    <el-form :model="form" label-width="100px">
      <el-form-item label="连接名称">
        <el-input v-model="form.name" placeholder="请输入连接名称" />
      </el-form-item>
      
      <el-form-item label="数据库类型">
        <el-select v-model="form.type" placeholder="选择数据库类型" style="width: 100%">
          <el-option label="MySQL" value="mysql" />
          <el-option label="PostgreSQL" value="postgresql" />
          <el-option label="SQLite" value="sqlite" />
        </el-select>
      </el-form-item>
      
      <template v-if="form.type !== 'sqlite'">
        <el-form-item label="主机">
          <el-input v-model="form.host" placeholder="localhost" />
        </el-form-item>
        
        <el-form-item label="端口">
          <el-input-number v-model="form.port" :min="1" :max="65535" />
        </el-form-item>
      </template>
      
      <el-form-item label="数据库名">
        <el-input v-model="form.database" placeholder="请输入数据库名" />
      </el-form-item>
      
      <el-form-item label="用户名">
        <el-input v-model="form.username" placeholder="请输入用户名" />
      </el-form-item>
      
      <el-form-item label="密码">
        <el-input v-model="form.password" type="password" placeholder="请输入密码" show-password />
      </el-form-item>
      
      <el-form-item label="SSL 连接">
        <el-switch v-model="form.ssl" />
      </el-form-item>
    </el-form>
    
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="loading" @click="handleTest">测试连接</el-button>
      <el-button type="primary" @click="handleSave">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { invoke } from '@tauri-apps/api/core'
import type { ConnectionConfig } from '@/types/database'

const props = defineProps<{
  modelValue: boolean
  editData?: ConnectionConfig
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'save', config: ConnectionConfig): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const isEdit = computed(() => !!props.editData?.id)

const form = ref({
  id: '',
  name: '',
  type: 'mysql' as 'mysql' | 'postgresql' | 'sqlite',
  host: 'localhost',
  port: 3306,
  database: '',
  username: 'root',
  password: '',
  ssl: false
})

const defaultPorts: Record<string, number> = {
  mysql: 3306,
  postgresql: 5432,
  sqlite: 0
}

watch(() => props.editData, (data) => {
  if (data) {
    form.value = { ...form.value, ...data }
  } else {
    form.value = {
      id: '',
      name: '',
      type: 'mysql',
      host: 'localhost',
      port: 3306,
      database: '',
      username: 'root',
      password: '',
      ssl: false
    }
  }
}, { immediate: true })

watch(() => form.value.type, (type) => {
  if (type !== 'sqlite') {
    form.value.port = defaultPorts[type] || 3306
  }
})

const loading = ref(false)

async function handleTest() {
  loading.value = true
  try {
    await invoke('test_connection', { config: form.value })
    ElMessage.success('连接成功')
  } catch (error: any) {
    ElMessage.error(`连接失败: ${error}`)
  } finally {
    loading.value = false
  }
}

function handleSave() {
  if (!form.value.name || !form.value.database) {
    ElMessage.warning('请填写必填项')
    return
  }
  emit('save', { ...form.value })
  visible.value = false
}
</script>

<style scoped>
/* 标签样式 - 保持清晰易读 - 微调配色 */
:deep(.el-form-item__label) {
  color: #374151 !important; /* Cool gray 700 */
  font-weight: 600;
}

/* 输入框容器 - 精致化处理 */
:deep(.el-input__wrapper) {
  background-color: #ffffff;
  box-shadow: 0 0 0 1px #e5e7eb inset !important; /* 默认浅灰色边框 */
  border-radius: 8px;
  padding: 4px 11px;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

/* 输入框 Hover - 稍微加深边框 */
:deep(.el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px #cfd2d8 inset !important;
  background-color: #f9fafb;
}

/* 输入框 Focus - 核心主题蓝 */
:deep(.el-input__wrapper.is-focus),
:deep(.el-input__wrapper:focus-within) {
  box-shadow: 0 0 0 2px var(--color-primary) inset !important; /* 2px 主题色边框 */
  background-color: #ffffff;
}

/* 输入内容字体颜色 */
:deep(.el-input__inner) {
  color: #111827 !important; /* Cool gray 900 */
  font-weight: 500;
  height: 32px;
}

:deep(.el-input__inner::placeholder) {
  color: #9ca3af;
}

/* 下拉选择框样式同步 */
:deep(.el-select .el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 2px var(--color-primary) inset !important;
}

/* Switch 开关样式优化 - 解决看不清的问题 */
:deep(.el-switch) {
  --el-switch-on-color: var(--color-primary);
  height: 24px;
}

:deep(.el-switch__core) {
  border: 1px solid #d1d5db; /* 增加边框使其在白色背景更明显 */
  background-color: #e5e7eb;
  min-width: 44px;
  height: 24px;
  border-radius: 12px;
}

:deep(.el-switch__core .el-switch__action) {
  width: 20px;
  height: 20px;
  top: 1px;
  left: 2px;
  background-color: #ffffff;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

:deep(.el-switch.is-checked .el-switch__core) {
  border-color: var(--color-primary);
  background-color: var(--color-primary);
}

:deep(.el-switch.is-checked .el-switch__core .el-switch__action) {
  left: 100%;
  margin-left: -22px;
}
</style>
