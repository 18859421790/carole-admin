<template>
  <div class="app-container">
    <el-row :gutter="16">
      <el-col :xs="24" :lg="10">
        <el-card>
          <template #header>
            <span>抓取配置</span>
          </template>
          <el-form ref="crawlerRef" :model="form" :rules="rules" label-width="92px">
            <el-form-item label="目标地址" prop="url">
              <el-input v-model="form.url" placeholder="请输入 http 或 https 地址" clearable />
            </el-form-item>
            <el-form-item label="请求方式" prop="method">
              <el-radio-group v-model="form.method">
                <el-radio-button label="GET" />
                <el-radio-button label="POST" />
              </el-radio-group>
            </el-form-item>
            <el-form-item label="超时时间" prop="timeout">
              <el-input-number v-model="form.timeout" :min="1000" :max="30000" :step="1000" controls-position="right" />
            </el-form-item>
            <el-form-item label="提取信息">
              <el-checkbox v-model="form.extractCommon">标题、Meta、链接、图片</el-checkbox>
              <el-checkbox v-model="form.includeBody">返回正文</el-checkbox>
            </el-form-item>
            <el-form-item label="返回长度" prop="maxBodyLength">
              <el-input-number v-model="form.maxBodyLength" :min="1000" :max="200000" :step="5000" controls-position="right" />
            </el-form-item>
            <el-form-item label="请求头">
              <el-input v-model="headersText" type="textarea" :rows="5" placeholder='{"accept-language":"zh-CN,zh;q=0.9"}' />
            </el-form-item>
            <el-form-item v-if="form.method === 'POST'" label="请求体">
              <el-input v-model="bodyText" type="textarea" :rows="5" placeholder="请输入 JSON 或文本请求体" />
            </el-form-item>
          </el-form>
        </el-card>

        <el-card class="mt16">
          <template #header>
            <div class="card-header">
              <span>正则提取</span>
              <el-button type="primary" link icon="Plus" @click="addRule">新增</el-button>
            </div>
          </template>
          <el-table :data="form.regexRules" border>
            <el-table-column label="字段" width="120">
              <template #default="scope">
                <el-input v-model="scope.row.name" placeholder="字段名" />
              </template>
            </el-table-column>
            <el-table-column label="正则">
              <template #default="scope">
                <el-input v-model="scope.row.pattern" placeholder="<h1[^>]*>([\\s\\S]*?)</h1>" />
              </template>
            </el-table-column>
            <el-table-column label="全部" width="72" align="center">
              <template #default="scope">
                <el-checkbox v-model="scope.row.multiple" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="72" align="center">
              <template #default="scope">
                <el-button link type="danger" icon="Delete" @click="removeRule(scope.$index)" />
              </template>
            </el-table-column>
          </el-table>
        </el-card>

        <div class="crawler-actions">
          <el-button type="primary" icon="Position" :loading="loading" @click="handleRun">开始抓取</el-button>
          <el-button icon="Refresh" @click="reset">重置</el-button>
        </div>
      </el-col>

      <el-col :xs="24" :lg="14">
        <el-card>
          <template #header>
            <span>抓取结果</span>
          </template>
          <el-empty v-if="!result" description="暂无结果" />
          <template v-else>
            <el-descriptions :column="2" border>
              <el-descriptions-item label="状态">{{ result.status }} {{ result.statusText }}</el-descriptions-item>
              <el-descriptions-item label="耗时">{{ result.duration }} ms</el-descriptions-item>
              <el-descriptions-item label="大小">{{ formatSize(result.size) }}</el-descriptions-item>
              <el-descriptions-item label="类型">{{ result.contentType || '-' }}</el-descriptions-item>
              <el-descriptions-item label="最终地址" :span="2">{{ result.finalUrl }}</el-descriptions-item>
            </el-descriptions>

            <el-tabs v-model="activeTab" class="result-tabs">
              <el-tab-pane label="提取结果" name="extract">
                <el-input :model-value="formatJson(result.extracted || {})" type="textarea" :rows="18" readonly />
              </el-tab-pane>
              <el-tab-pane label="响应正文" name="body">
                <el-input :model-value="result.body || ''" type="textarea" :rows="18" readonly />
              </el-tab-pane>
              <el-tab-pane label="响应头" name="headers">
                <el-input :model-value="formatJson(result.headers || {})" type="textarea" :rows="18" readonly />
              </el-tab-pane>
            </el-tabs>
          </template>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup name="Crawler">
import { runCrawler } from '@/api/tool/crawler'

const { proxy } = getCurrentInstance()

const loading = ref(false)
const result = ref(null)
const activeTab = ref('extract')
const headersText = ref('')
const bodyText = ref('')

const data = reactive({
  form: {
    url: '',
    method: 'GET',
    timeout: 10000,
    includeBody: true,
    maxBodyLength: 50000,
    extractCommon: true,
    regexRules: []
  },
  rules: {
    url: [{ required: true, message: '目标地址不能为空', trigger: 'blur' }],
    method: [{ required: true, message: '请求方式不能为空', trigger: 'change' }]
  }
})

const { form, rules } = toRefs(data)

function parseJsonText(text, fieldName) {
  if (!text || !text.trim()) return undefined
  try {
    return JSON.parse(text)
  } catch (error) {
    proxy.$modal.msgError(fieldName + '必须是合法 JSON')
    throw error
  }
}

function buildBody() {
  if (form.value.method !== 'POST' || !bodyText.value.trim()) return undefined
  try {
    return JSON.parse(bodyText.value)
  } catch (error) {
    return bodyText.value
  }
}

function handleRun() {
  proxy.$refs['crawlerRef'].validate(valid => {
    if (!valid) return
    let headers
    try {
      headers = parseJsonText(headersText.value, '请求头')
    } catch (error) {
      return
    }
    loading.value = true
    runCrawler({
      ...form.value,
      headers,
      body: buildBody(),
      regexRules: form.value.regexRules.filter(item => item.pattern)
    }).then(response => {
      result.value = response.data
      activeTab.value = response.data?.extracted ? 'extract' : 'body'
      proxy.$modal.msgSuccess('抓取完成')
    }).finally(() => {
      loading.value = false
    })
  })
}

function addRule() {
  form.value.regexRules.push({
    name: '',
    pattern: '',
    group: 1,
    multiple: false
  })
}

function removeRule(index) {
  form.value.regexRules.splice(index, 1)
}

function reset() {
  form.value = {
    url: '',
    method: 'GET',
    timeout: 10000,
    includeBody: true,
    maxBodyLength: 50000,
    extractCommon: true,
    regexRules: []
  }
  headersText.value = ''
  bodyText.value = ''
  result.value = null
  proxy.resetForm('crawlerRef')
}

function formatJson(value) {
  return JSON.stringify(value || {}, null, 2)
}

function formatSize(size) {
  if (size < 1024) return size + ' B'
  if (size < 1024 * 1024) return (size / 1024).toFixed(2) + ' KB'
  return (size / 1024 / 1024).toFixed(2) + ' MB'
}
</script>

<style scoped>
.mt16 {
  margin-top: 16px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.crawler-actions {
  margin: 16px 0;
  display: flex;
  gap: 8px;
}

.result-tabs {
  margin-top: 16px;
}
</style>
