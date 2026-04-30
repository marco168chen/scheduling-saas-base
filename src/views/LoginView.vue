<template>
  <div class="login-page">
    <!-- Left Brand Panel -->
    <div class="login-brand">
      <div class="brand-content">
        <div class="brand-icon">🚗</div>
        <h1 class="brand-title">{{ settingsStore.companyName }}</h1>
        <p class="brand-sub">內部排班系統・Internal Use Only</p>
        <div class="brand-features">
          <div class="brand-feature">✔ 業務部排班管理</div>
          <div class="brand-feature">✔ 清潔 & 電瓶胎壓排班</div>
          <div class="brand-feature">✔ 中華民國假日日曆</div>
          <div class="brand-feature">✔ 匯出 Excel 功能</div>
          <div class="brand-feature">✔ 手機平板支援</div>
        </div>
      </div>
    </div>

    <!-- Right Form Panel -->
    <div class="login-form-panel">
      <div class="login-form-content">
        <div class="login-form-header">
          <h2 class="login-form-title">登入系統</h2>
          <p class="login-form-sub">{{ settingsStore.companyName }}・內部排班系統</p>
        </div>

        <div v-if="error" class="alert alert-danger">
          🚫 {{ error }}
        </div>

        <form @submit.prevent="handleLogin">
          <div class="form-group">
            <label class="form-label">帳號</label>
            <input
              id="email"
              v-model="form.email"
              type="text"
              class="form-control"
              placeholder="輸入帳號（例：admin）"
              autocomplete="username"
              :disabled="loading"
            />
          </div>
          <div class="form-group">
            <label class="form-label">密碼</label>
            <div class="password-wrapper">
              <input
                id="password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                class="form-control"
                placeholder="輸入密碼"
                autocomplete="current-password"
                :disabled="loading"
              />
              <button type="button" class="password-toggle" @click="showPassword = !showPassword">
                {{ showPassword ? '🙈' : '👁' }}
              </button>
            </div>
          </div>
          <button
            id="login-btn"
            type="submit"
            class="btn btn-primary btn-lg"
            style="width: 100%; justify-content: center;"
            :disabled="loading"
          >
            <span v-if="loading" class="spinner" style="width:16px;height:16px;"></span>
            <span v-else>登入</span>
          </button>
        </form>

        <p class="login-footer">{{ settingsStore.companyName }}・如有問題請聯繫管理員</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore, useSettingsStore } from '../stores/index.js'

const router = useRouter()
const authStore = useAuthStore()
const settingsStore = useSettingsStore()

onMounted(() => settingsStore.fetchSettings())

const form = ref({ email: '', password: '' })
const loading = ref(false)
const error = ref('')
const showPassword = ref(false)

// 若帳號不含 @ 則自動補 @company.com（讓使用者只需輸入帳號名稱）
function resolveEmail(account) {
  const trimmed = account.trim()
  return trimmed.includes('@') ? trimmed : `${trimmed}@company.com`
}

async function handleLogin() {
  loading.value = true
  error.value = ''
  try {
    const email = resolveEmail(form.value.email)
    await authStore.login(email, form.value.password)
    router.push('/')
  } catch (e) {
    const codeMap = {
      'auth/user-not-found': '找不到此帳號，請確認帳號是否正確',
      'auth/wrong-password': '密碼錯誤',
      'auth/invalid-email': '帳號格式不正確',
      'auth/too-many-requests': '登入次數過多，請稍後再試',
      'auth/network-request-failed': '網路連線失敗',
      'auth/invalid-credential': '帳號或密碼錯誤',
      'auth/configuration-not-found': 'Firebase Authentication 尚未啟用，請聯繫 IT 管理員',
    }
    error.value = codeMap[e.code] || `登入失敗：${e.message}`
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
}

/* Left Brand Panel */
.login-brand {
  width: 420px;
  flex-shrink: 0;
  background: linear-gradient(160deg, #00A7AF 0%, #007f86 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px;
  position: relative;
  overflow: hidden;
}
.login-brand::before {
  content: '';
  position: absolute;
  width: 420px; height: 420px;
  border-radius: 50%;
  background: rgba(255,255,255,0.07);
  top: -120px; right: -120px;
}
.login-brand::after {
  content: '';
  position: absolute;
  width: 300px; height: 300px;
  border-radius: 50%;
  background: rgba(255,255,255,0.05);
  bottom: -80px; left: -60px;
}
.brand-content { position: relative; z-index: 1; color: white; }
.brand-icon { font-size: 54px; margin-bottom: 20px; display: block; }
.brand-title { font-size: 28px; font-weight: 800; color: white; margin-bottom: 8px; }
.brand-sub { font-size: 13px; color: rgba(255,255,255,0.7); margin-bottom: 36px; }
.brand-features { display: flex; flex-direction: column; gap: 12px; }
.brand-feature {
  font-size: 14px; color: rgba(255,255,255,0.88);
  display: flex; align-items: center; gap: 8px;
}

/* Right Form Panel */
.login-form-panel {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #F2F4F7;
  padding: 40px 24px;
}
.login-form-content { width: 100%; max-width: 380px; }

/* Form header */
.login-form-header { margin-bottom: 28px; }
.login-form-title { font-size: 22px; font-weight: 700; color: #1A2332; margin-bottom: 6px; }
.login-form-sub { font-size: 13px; color: #8A97A8; }

/* Form card wrapping */
form {
  background: white;
  border: 1px solid #E2E8F0;
  border-radius: 14px;
  padding: 24px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.08);
  margin-bottom: 0;
}

.password-wrapper { position: relative; }
.password-toggle {
  position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
  background: none; border: none; cursor: pointer; font-size: 15px; color: #8A97A8;
  padding: 4px;
}
.password-toggle:hover { color: #4A5568; }

.login-footer { text-align: center; margin-top: 20px; font-size: 12px; color: #8A97A8; }


@media (max-width: 768px) {
  .login-brand { display: none; }
  .login-form-panel { padding: 24px 16px; }
}
</style>
