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
      <el-button type="primary" @click="handleTest">测试连接</el-button>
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

async function handleTest() {
  try {
    const result = await invoke('test_connection', { config: form.value })
    ElMessage.success('连接成功')
  } catch (error: any) {
    ElMessage.error(`连接失败: ${error}`)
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
