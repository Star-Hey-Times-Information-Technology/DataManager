<template>
  <el-dialog
    v-model="visible"
    title="应用设置"
    width="680px"
    :close-on-click-modal="false"
    append-to-body
    destroy-on-close
    class="settings-dialog-wrapper"
  >
    <div class="settings-container">
      <div class="settings-sidebar">
        <el-menu
          v-model="activeTab"
          class="settings-menu"
          @select="handleMenuSelect"
        >
          <el-menu-item index="ai">
            <el-icon><SparklesIcon :size="18" /></el-icon>
            <span>AI 配置</span>
          </el-menu-item>
          <el-menu-item index="editor">
            <el-icon><CodeIcon :size="18" /></el-icon>
            <span>编辑器</span>
          </el-menu-item>
          <el-menu-item index="about">
            <el-icon><InfoIcon :size="18" /></el-icon>
            <span>关于</span>
          </el-menu-item>
        </el-menu>
      </div>
      
      <div class="settings-content">
        <!-- AI 配置 -->
        <div v-show="activeTab === 'ai'" class="settings-panel">
          <div class="panel-header">
            <h3>AI 模型设置</h3>
            <p class="panel-desc">配置 AI 助手使用的模型参数和连接信息</p>
          </div>
          
          <el-form label-position="top" :model="formData" class="settings-form">
            <el-form-item label="模型提供商">
              <el-radio-group v-model="formData.provider" class="provider-radio-group">
                <el-radio-button label="minimax">MiniMax</el-radio-button>
              </el-radio-group>
            </el-form-item>

            <el-form-item label="API Key">
              <el-input
                v-model="formData.apiKey"
                :type="showApiKey ? 'text' : 'password'"
                placeholder="请输入 API Key"
                class="api-key-input"
              >
                <template #append>
                  <el-button @click="showApiKey = !showApiKey" tabindex="-1">
                    <el-icon>
                      <EyeIcon v-if="!showApiKey" />
                      <EyeOffIcon v-else />
                    </el-icon>
                  </el-button>
                </template>
              </el-input>
            </el-form-item>

            <el-form-item label="模型名称">
              <el-select v-model="formData.model" placeholder="选择模型" style="width: 100%;">
                <el-option
                  v-for="model in availableModels"
                  :key="model.value"
                  :label="model.label"
                  :value="model.value"
                />
              </el-select>
            </el-form-item>

            <el-form-item>
              <template #label>
                <div class="flex-label">
                  <span>温度 (0-1)</span>
                  <span class="value-display">{{ formData.temperature }}</span>
                </div>
              </template>
              <el-slider
                v-model="formData.temperature"
                :min="0"
                :max="1"
                :step="0.1"
                :show-tooltip="false"
              />
            </el-form-item>

            <el-form-item>
              <el-checkbox v-model="formData.autoInjectSchema">自动注入数据库 Schema</el-checkbox>
            </el-form-item>

            <div class="form-actions">
              <el-button type="primary" plain @click="testConnection" :loading="testing">
                测试连接
              </el-button>
            </div>
          </el-form>
        </div>

        <!-- 编辑器设置 -->
        <div v-show="activeTab === 'editor'" class="settings-panel">
          <div class="panel-header">
            <h3>编辑器设置</h3>
            <p class="panel-desc">自定义 SQL 编辑器的显示和行为</p>
          </div>
          
          <el-form label-position="top" :model="editorSettings" class="settings-form">
            <el-form-item>
              <template #label>
                <div class="flex-label">
                  <span>字体大小</span>
                  <span class="value-display">{{ editorSettings.fontSize }}px</span>
                </div>
              </template>
              <el-slider
                v-model="editorSettings.fontSize"
                :min="10"
                :max="24"
                :step="1"
                :show-tooltip="false"
              />
            </el-form-item>

            <el-form-item label="Tab 大小">
              <el-select v-model="editorSettings.tabSize" style="width: 100%;">
                <el-option label="2 空格" :value="2" />
                <el-option label="4 空格" :value="4" />
                <el-option label="8 空格" :value="8" />
              </el-select>
            </el-form-item>

            <el-form-item>
              <el-checkbox v-model="editorSettings.wordWrap">自动换行</el-checkbox>
            </el-form-item>
          </el-form>
        </div>

        <!-- 关于 -->
        <div v-show="activeTab === 'about'" class="settings-panel">
          <div class="about-content">
            <div class="about-logo">
              <img src="/logo_transparent100.png" alt="Logo" />
            </div>
            <h3 class="app-name">DataHandler</h3>
            <p class="app-version">版本号: v0.1.0</p>
            <p class="app-desc">基于 Tauri + Vue3 + Rust 的现代化数据库管理专家</p>
            <div class="copyright">© 2026 星赫时代(上海)信息科技有限公司</div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="handleCancel">取消</el-button>
        <el-button type="primary" @click="handleSave" :loading="saving">
          保存
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Eye as EyeIcon,
  EyeOff as EyeOffIcon,
  Sparkles as SparklesIcon,
  Code as CodeIcon,
  Info as InfoIcon
} from 'lucide-vue-next'
import { useAiChatStore } from '@/stores/aiChat'
import { useSettingsStore } from '@/stores/settings'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const aiStore = useAiChatStore()
const settingsStore = useSettingsStore()

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const activeTab = ref('ai')
const showApiKey = ref(false)
const testing = ref(false)
const saving = ref(false)

const formData = ref({
  provider: 'minimax' as const,
  apiKey: '',
  model: 'MiniMax-M2.1',
  temperature: 0.3,
  autoInjectSchema: true
})

const editorSettings = ref({
  fontSize: 14,
  tabSize: 2,
  wordWrap: true
})

const availableModels = computed(() => {
  return [
    { label: 'MiniMax-M2.1', value: 'MiniMax-M2.1' }
  ]
})

function handleMenuSelect(index: string) {
  activeTab.value = index
}

function loadSettings() {
  const aiSettings = aiStore.settings
  formData.value = {
    provider: aiSettings.provider as any,
    apiKey: aiSettings.apiKey,
    model: aiSettings.model,
    temperature: aiSettings.temperature,
    autoInjectSchema: aiSettings.autoInjectSchema
  }

  const appSettings = settingsStore.settings
  editorSettings.value = { ...appSettings.editor }
}

async function testConnection() {
  if (!formData.value.apiKey.trim()) {
    ElMessage.warning('请输入 API Key')
    return
  }

  testing.value = true
  try {
    const currentSettings = {
      ...aiStore.settings,
      provider: formData.value.provider,
      apiKey: formData.value.apiKey,
      model: formData.value.model,
      temperature: formData.value.temperature,
      autoInjectSchema: formData.value.autoInjectSchema
    }
    const result = await aiStore.testConnection(currentSettings)
    if (result.success) {
      ElMessage.success('连接成功')
    } else {
      console.error('AI 连接错误:', result.error)
      const errorMsg = result.error || 'API 返回错误'
      ElMessageBox.alert(
        `连接失败详细信息:\n\n${errorMsg}\n\n请检查:\n1. API Key 是否正确\n2. 网络连接是否正常\n3. 模型名称是否正确`,
        '连接失败',
        {
          confirmButtonText: '确定',
          type: 'error',
          center: true,
          showClose: true
        }
      )
    }
  } catch (error: any) {
    console.error('AI 连接异常:', error)
    ElMessageBox.alert(
      `连接异常:\n\n${error.message || error.toString()}\n\n请检查控制台日志获取更多详情`,
      '连接失败',
      {
        confirmButtonText: '确定',
        type: 'error',
        center: true,
        showClose: true
      }
    )
  } finally {
    testing.value = false
  }
}

async function handleSave() {
  saving.value = true
  try {
    await aiStore.updateSettings({
      provider: formData.value.provider,
      apiKey: formData.value.apiKey,
      model: formData.value.model,
      temperature: formData.value.temperature,
      autoInjectSchema: formData.value.autoInjectSchema
    })

    await settingsStore.updateSettings({
      editor: { ...editorSettings.value }
    })

    ElMessage.success('设置已保存')
    visible.value = false
  } catch (error: any) {
    ElMessage.error(error.message || '保存失败')
  } finally {
    saving.value = false
  }
}

function handleCancel() {
  visible.value = false
}

watch(visible, (newVal) => {
  if (newVal) {
    loadSettings()
  }
})
</script>

<style scoped>
/* Dialog Override */
:global(.settings-dialog-wrapper .el-dialog__body) {
  padding: 0 !important;
}

:global(.settings-dialog-wrapper .el-dialog__header) {
  margin-right: 0;
  padding: 16px 20px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.settings-container {
  display: flex;
  min-height: 520px;
}

/* Sidebar Styling */
.settings-sidebar {
  width: 200px;
  background-color: var(--el-fill-color-light);
  border-right: 1px solid var(--el-border-color-lighter);
  padding: 12px 8px;
  display: flex;
  flex-direction: column;
}

.settings-menu {
  border-right: none;
  background: transparent;
  width: 100%;
}

.settings-menu .el-menu-item {
  border-radius: 8px;
  margin: 4px 0;
  height: 40px;
  line-height: 40px;
  color: var(--el-text-color-regular);
}

.settings-menu .el-menu-item:hover {
  background-color: var(--el-fill-color);
}

.settings-menu .el-menu-item.is-active {
  background-color: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 500;
}

.settings-menu .el-menu-item .el-icon {
  margin-right: 8px;
}

/* Content Area Styling */
.settings-content {
  flex: 1;
  padding: 24px 32px;
  background-color: var(--el-bg-color);
}

.panel-header {
  margin-bottom: 24px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding-bottom: 16px;
}

.panel-header h3 {
  margin: 0 0 8px 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.panel-desc {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.settings-form {
  max-width: 480px;
}

.flex-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.value-display {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-weight: normal;
}

.api-key-input {
  width: 100%;
}

.form-actions {
  display: flex;
  justify-content: flex-start;
  margin-top: 24px;
  padding-top: 24px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.dialog-footer {
  padding-top: 8px;
}

/* About Section */
.about-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 40px 20px;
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
</style>
