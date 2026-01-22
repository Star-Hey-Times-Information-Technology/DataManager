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
      <el-row :gutter="20">
        <el-col :span="6">
          <el-menu
            v-model="activeTab"
            class="settings-menu"
            @select="handleMenuSelect"
          >
            <el-menu-item index="ai">
              <el-icon><SparklesIcon :size="16" /></el-icon>
              <span>AI 配置</span>
            </el-menu-item>
            <el-menu-item index="editor">
              <el-icon><CodeIcon :size="16" /></el-icon>
              <span>编辑器</span>
            </el-menu-item>
            <el-menu-item index="appearance">
              <el-icon><PaletteIcon :size="16" /></el-icon>
              <span>外观</span>
            </el-menu-item>
            <el-menu-item index="about">
              <el-icon><InfoIcon :size="16" /></el-icon>
              <span>关于</span>
            </el-menu-item>
          </el-menu>
        </el-col>
        
        <el-col :span="18">
          <div class="settings-content">
            <!-- AI 配置 -->
            <div v-show="activeTab === 'ai'" class="settings-panel">
              <h3>AI 模型设置</h3>
              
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
                      <el-button @click="showApiKey = !showApiKey">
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

                <el-form-item label="温度 (0-1)">
                  <el-slider
                    v-model="formData.temperature"
                    :min="0"
                    :max="1"
                    :step="0.1"
                    :format-tooltip="(val: number) => val.toFixed(1)"
                  />
                </el-form-item>

                <el-form-item>
                  <el-checkbox v-model="formData.autoInjectSchema">自动注入数据库 Schema</el-checkbox>
                </el-form-item>

                <div class="form-actions">
                  <el-button type="primary" @click="testConnection" :loading="testing">
                    测试连接
                  </el-button>
                </div>
              </el-form>
            </div>

            <!-- 编辑器设置 -->
            <div v-show="activeTab === 'editor'" class="settings-panel">
              <h3>编辑器设置</h3>
              
              <el-form label-position="top" :model="editorSettings" class="settings-form">
                <el-form-item label="字体大小">
                  <el-slider
                    v-model="editorSettings.fontSize"
                    :min="10"
                    :max="24"
                    :step="1"
                  />
                </el-form-item>

                <el-form-item label="Tab 大小">
                  <el-select v-model="editorSettings.tabSize" style="width: 100%;">
                    <el-option label="2 空格" :value="2" />
                    <el-option label="4 空格" :value="4" />
                    <el-option label="8 空格" :value="8" />
                  </el-select>
                </el-form-item>
              </el-form>
            </div>

            <!-- 外观设置 -->
            <div v-show="activeTab === 'appearance'" class="settings-panel">
              <h3>外观设置</h3>
              
              <el-form label-position="top" class="settings-form">
                <el-form-item label="主题">
                  <el-radio-group v-model="appearanceSettings.theme">
                    <el-radio-button label="light">浅色</el-radio-button>
                    <el-radio-button label="dark">深色</el-radio-button>
                  </el-radio-group>
                </el-form-item>
              </el-form>
            </div>

            <!-- 关于 -->
            <div v-show="activeTab === 'about'" class="settings-panel">
              <h3>关于应用</h3>
              <div class="about-info">
                <div class="about-logo">
                  <img src="/logo_transparent100.png" alt="Logo" />
                </div>
                <h4>星赫系列 - 数据管理工具</h4>
                <p class="version">版本 0.1.0</p>
                <p class="desc">基于 Tauri + Vue3 的现代化数据库管理专家</p>
                <p class="copyright">© 2026 星赫时代</p>
              </div>
            </div>
          </div>
        </el-col>
      </el-row>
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
import { ref, computed, watch, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Eye as EyeIcon,
  EyeOff as EyeOffIcon,
  Sparkles as SparklesIcon,
  Code as CodeIcon,
  Palette as PaletteIcon,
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
  tabSize: 2
})

const appearanceSettings = ref({
  theme: 'light' as const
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
  appearanceSettings.value = { ...appSettings.appearance }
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
      editor: { ...editorSettings.value },
      appearance: { ...appearanceSettings.value }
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
.settings-container {
  min-height: 400px;
}

.settings-menu {
  border-right: 1px solid var(--divider-color);
  background: transparent;
}

.settings-menu .el-menu-item {
  border-radius: var(--radius-small);
  margin: 2px 4px;
  height: 40px;
  line-height: 40px;
}

.settings-menu .el-menu-item.is-active {
  background-color: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
}

.settings-content {
  padding-left: 16px;
  min-height: 400px;
}

.settings-panel h3 {
  margin: 0 0 20px 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  padding-bottom: 12px;
  border-bottom: 1px solid var(--divider-color);
}

.settings-form {
  max-width: 400px;
}

.provider-radio-group {
  display: flex;
  gap: 8px;
}

.provider-radio-group .el-radio-button {
  --el-radio-button-checked-bg-color: var(--color-primary);
  --el-radio-button-checked-input-border-color: var(--color-primary);
}

.api-key-input {
  width: 100%;
}

.form-actions {
  display: flex;
  gap: 12px;
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--divider-color);
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

.about-info {
  text-align: center;
  padding: 20px 0;
}

.about-logo {
  width: 80px;
  height: 80px;
  margin: 0 auto 16px;
  background-color: var(--bg-primary);
  border-radius: 16px;
  padding: 8px;
  box-shadow: var(--shadow-sm);
}

.about-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.about-info h4 {
  margin: 0 0 8px;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.about-info .version {
  display: inline-block;
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--color-primary);
  background-color: rgba(var(--color-primary-rgb), 0.1);
  padding: 2px 8px;
  border-radius: var(--radius-full);
}

.about-info .desc {
  margin: 0 0 16px;
  font-size: 13px;
  color: var(--text-secondary);
}

.about-info .copyright {
  margin: 0;
  font-size: 11px;
  color: var(--text-tertiary);
}
</style>
