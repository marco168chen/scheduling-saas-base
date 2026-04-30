<template>
  <div class="punch-page">

    <!-- Branding -->
    <div class="punch-brand">
      <div class="punch-brand-icon">🏢</div>
      <div class="punch-brand-name">{{ companyName }}</div>
      <div class="punch-brand-sub">員工打卡</div>
    </div>

    <!-- Loading -->
    <div v-if="!ready" class="punch-loading">
      <div class="punch-spinner"></div>
    </div>

    <!-- 未登入：顯示登入表單 -->
    <template v-else-if="!authStore.user">
      <div class="punch-card">
        <div class="punch-login-title">請輸入打卡帳號</div>
        <div class="form-group">
          <label class="punch-label">員工編號</label>
          <input
            v-model="empNo" type="text" class="punch-input"
            placeholder="例：A0001"
            autocomplete="username"
            @keyup.enter="handleLogin"
            @input="empNo = empNo.toUpperCase()"
            style="text-transform:uppercase;font-family:monospace;font-size:20px;font-weight:700;letter-spacing:3px;"
          />
        </div>
        <div class="form-group" style="margin-bottom:6px;">
          <label class="punch-label">打卡 PIN</label>
          <input
            v-model="pin" type="password" inputmode="numeric" maxlength="6"
            class="punch-input" placeholder="••••"
            autocomplete="current-password"
            @keyup.enter="handleLogin"
            style="font-size:24px;letter-spacing:8px;"
          />
        </div>
        <div v-if="loginError" class="punch-error">{{ loginError }}</div>
        <button class="punch-login-btn" @click="handleLogin" :disabled="loggingIn">
          <span v-if="loggingIn" class="punch-spinner punch-spinner-sm"></span>
          {{ loggingIn ? '登入中...' : '登入打卡' }}
        </button>
      </div>
    </template>

    <!-- 已登入：打卡介面 -->
    <template v-else>
      <div class="punch-card">

        <!-- 員工資訊 -->
        <div class="punch-user-info">
          <div class="punch-date">{{ todayFormatted }}</div>
          <div class="punch-name">{{ authStore.userProfile?.name || '載入中...' }}</div>
          <div class="punch-dept">{{ deptName }}</div>
        </div>

        <!-- 即時時鐘 -->
        <div class="punch-clock">{{ currentTime }}</div>

        <!-- 打卡記錄 -->
        <div v-if="record" class="punch-records">
          <div class="punch-rec-row">
            <span class="punch-dot punch-dot-in"></span>
            <span class="punch-rec-label">上班</span>
            <span class="punch-rec-value">{{ formatTs(record.clockIn) || record.clockInManual || '—' }}</span>
          </div>
          <div v-if="record.clockOut || record.clockOutManual" class="punch-rec-row">
            <span class="punch-dot punch-dot-out"></span>
            <span class="punch-rec-label">下班</span>
            <span class="punch-rec-value">{{ formatTs(record.clockOut) || record.clockOutManual || '—' }}</span>
          </div>
          <div v-if="paidMinutes > 0" class="punch-rec-row" style="opacity:0.5;font-size:12px;">
            <span class="punch-dot" style="background:transparent;"></span>
            <span class="punch-rec-label">時數</span>
            <span class="punch-rec-value">{{ Math.floor(paidMinutes / 60) }}h {{ paidMinutes % 60 }}m</span>
          </div>
        </div>

        <!-- 大圓形按鈕 -->
        <div class="punch-btn-wrap">
          <button
            v-if="clockState !== 'done'"
            class="punch-big-btn"
            :class="clockState === 'idle' ? 'punch-big-btn-in' : 'punch-big-btn-out'"
            @click="handleClock"
            :disabled="punching || !canClock"
          >
            <div v-if="punching" class="punch-spinner" style="width:36px;height:36px;border-width:4px;"></div>
            <template v-else>
              <span style="font-size:32px;">{{ clockState === 'idle' ? '☀️' : '🌙' }}</span>
              <span class="punch-big-btn-label">{{ clockState === 'idle' ? '上班打卡' : '下班打卡' }}</span>
            </template>
          </button>

          <div v-else class="punch-done-state">
            <div style="font-size:56px;">✅</div>
            <div class="punch-done-text">今日打卡完成</div>
          </div>
        </div>

        <div v-if="!canClock && !punching" class="punch-no-dept">
          帳號未設定部門，請聯絡管理員
        </div>
      </div>

      <button class="punch-logout-btn" @click="handleLogout">登出</button>
    </template>

    <!-- Toast -->
    <div class="toast-container">
      <div v-for="t in toasts" :key="t.id" :class="'toast toast-' + t.type">{{ t.message }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useAuthStore, useSettingsStore, useDepartmentStore, useAttendanceStore } from '../stores/index.js'

const authStore = useAuthStore()
const settingsStore = useSettingsStore()
const deptStore = useDepartmentStore()
const attendanceStore = useAttendanceStore()

const ready = ref(false)
const empNo = ref('')
const pin = ref('')
const loginError = ref('')
const loggingIn = ref(false)
const punching = ref(false)
const record = ref(null)
const toasts = ref([])
const currentTime = ref('')
let timer = null

const companyName = computed(() => settingsStore.companyName || '排班系統')
const uid = computed(() => authStore.user?.uid)
const department = computed(() => authStore.userProfile?.department || '')
const canClock = computed(() => !!department.value)

const deptName = computed(() =>
  deptStore.departments.find(d => d.id === department.value)?.name || department.value || '未設定部門'
)

const clockState = computed(() => {
  if (!record.value) return 'idle'
  const ci = record.value.clockIn || record.value.clockInManual
  const co = record.value.clockOut || record.value.clockOutManual
  if (ci && co) return 'done'
  if (ci) return 'clocked_in'
  return 'idle'
})

const paidMinutes = computed(() =>
  attendanceStore.calcPaidMinutes(record.value?.clockIn, record.value?.clockOut, record.value?.breakMinutes)
)

const todayFormatted = computed(() =>
  new Date().toLocaleDateString('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  })
)

function formatTs(ts) { return attendanceStore.formatTs(ts) }

function updateTime() {
  currentTime.value = new Date().toLocaleTimeString('zh-TW', {
    timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  })
}

async function loadRecord() {
  if (!uid.value || !department.value) return
  record.value = await attendanceStore.fetchTodayRecord(uid.value, department.value)
}

async function handleLogin() {
  if (!empNo.value || !pin.value) return
  loggingIn.value = true
  loginError.value = ''
  try {
    await authStore.loginByEmpNo(empNo.value.trim(), pin.value)
    await Promise.all([settingsStore.fetchSettings(), deptStore.fetchDepartments()])
    await loadRecord()
  } catch (e) {
    loginError.value = (e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password')
      ? '員工編號或 PIN 錯誤'
      : e.message
  } finally {
    loggingIn.value = false
  }
}

async function handleClock() {
  if (!uid.value || !department.value) return
  punching.value = true
  try {
    if (clockState.value === 'idle') {
      await attendanceStore.clockIn(uid.value, authStore.userProfile?.name || '', department.value)
      showToast('✅ 上班打卡成功', 'success')
    } else {
      await attendanceStore.clockOut(uid.value, department.value)
      showToast('🌙 下班打卡成功', 'success')
    }
    record.value = await attendanceStore.fetchTodayRecord(uid.value, department.value)
  } catch (e) {
    showToast('❌ ' + e.message, 'error')
  } finally {
    punching.value = false
  }
}

async function handleLogout() {
  await authStore.logout()
  record.value = null
  empNo.value = ''
  pin.value = ''
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3000)
}

onMounted(async () => {
  updateTime()
  timer = setInterval(updateTime, 1000)
  await authStore.initAuth()
  if (authStore.user) {
    await Promise.all([settingsStore.fetchSettings(), deptStore.fetchDepartments()])
    await loadRecord()
  }
  ready.value = true
})

onUnmounted(() => { if (timer) clearInterval(timer) })
</script>

<style scoped>
.punch-page {
  min-height: 100vh;
  background: linear-gradient(160deg, #eef2ff 0%, #f0fdf4 50%, #fefce8 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding: 40px 16px 60px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang TC', sans-serif;
}

.punch-brand {
  text-align: center;
  margin-bottom: 32px;
}
.punch-brand-icon { font-size: 40px; margin-bottom: 8px; }
.punch-brand-name { font-size: 22px; font-weight: 800; color: #1e1b4b; letter-spacing: -0.5px; }
.punch-brand-sub { font-size: 13px; color: #6b7280; margin-top: 3px; }

.punch-loading {
  display: flex; align-items: center; justify-content: center;
  padding: 80px;
}

.punch-card {
  background: #ffffff;
  border: 1px solid rgba(0,0,0,0.06);
  border-radius: 24px;
  padding: 32px 28px;
  width: 100%;
  max-width: 380px;
  box-shadow: 0 8px 40px rgba(0,0,0,0.10), 0 2px 8px rgba(0,0,0,0.06);
}

/* Login form */
.punch-login-title {
  font-size: 17px;
  font-weight: 700;
  color: #111827;
  margin-bottom: 20px;
  text-align: center;
}
.punch-label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: #6b7280;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  margin-bottom: 7px;
}
.punch-input {
  width: 100%;
  background: #f9fafb;
  border: 1.5px solid #e5e7eb;
  border-radius: 10px;
  padding: 12px 16px;
  color: #111827;
  font-size: 17px;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.punch-input:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
  background: #fff;
}
.punch-input::placeholder { color: #d1d5db; }
.punch-error {
  font-size: 13px;
  color: #ef4444;
  margin: 6px 0 10px;
  font-weight: 500;
}
.punch-login-btn {
  width: 100%;
  padding: 14px;
  background: linear-gradient(135deg, #6366f1, #4f46e5);
  color: #fff;
  border: none;
  border-radius: 12px;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: opacity 0.15s, transform 0.1s;
  margin-top: 18px;
  box-shadow: 0 4px 16px rgba(99,102,241,0.35);
}
.punch-login-btn:hover:not(:disabled) { opacity: 0.92; transform: translateY(-1px); }
.punch-login-btn:active:not(:disabled) { transform: translateY(0); }
.punch-login-btn:disabled { opacity: 0.6; cursor: not-allowed; }

/* Clock-in interface */
.punch-user-info { text-align: center; margin-bottom: 4px; }
.punch-date { font-size: 12px; color: #9ca3af; margin-bottom: 6px; }
.punch-name { font-size: 24px; font-weight: 800; color: #111827; letter-spacing: -0.5px; }
.punch-dept { font-size: 13px; color: #6b7280; margin-top: 3px; }

.punch-clock {
  font-size: 52px;
  font-weight: 200;
  color: #111827;
  text-align: center;
  letter-spacing: 1px;
  font-variant-numeric: tabular-nums;
  margin: 16px 0;
  line-height: 1;
}

.punch-records {
  background: #f9fafb;
  border: 1px solid #f3f4f6;
  border-radius: 12px;
  padding: 12px 16px;
  margin-bottom: 24px;
}
.punch-rec-row {
  display: flex; align-items: center; gap: 10px; padding: 4px 0;
}
.punch-dot {
  width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
}
.punch-dot-in { background: #10B981; }
.punch-dot-out { background: #F59E0B; }
.punch-rec-label { font-size: 13px; color: #9ca3af; width: 32px; }
.punch-rec-value {
  font-size: 16px; font-weight: 700; color: #111827;
  font-variant-numeric: tabular-nums;
}

.punch-btn-wrap {
  display: flex; justify-content: center; align-items: center;
  min-height: 176px;
}

.punch-big-btn {
  width: 168px; height: 168px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 10px;
  transition: transform 0.15s, box-shadow 0.15s;
  outline: none;
}
.punch-big-btn:hover:not(:disabled) { transform: scale(1.04); }
.punch-big-btn:active:not(:disabled) { transform: scale(0.96); }
.punch-big-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.punch-big-btn-in {
  background: linear-gradient(135deg, #10B981, #059669);
  box-shadow: 0 12px 48px rgba(16,185,129,0.40);
}
.punch-big-btn-out {
  background: linear-gradient(135deg, #F59E0B, #D97706);
  box-shadow: 0 12px 48px rgba(245,158,11,0.40);
}
.punch-big-btn-label { font-size: 17px; font-weight: 800; color: #fff; }

.punch-done-state { text-align: center; }
.punch-done-text { font-size: 18px; font-weight: 700; color: #059669; margin-top: 12px; }

.punch-no-dept {
  text-align: center; font-size: 12px;
  color: #9ca3af; margin-top: 10px;
}

.punch-logout-btn {
  margin-top: 24px;
  background: transparent;
  border: 1.5px solid #e5e7eb;
  border-radius: 10px;
  color: #9ca3af;
  font-size: 14px;
  padding: 9px 24px;
  cursor: pointer;
  transition: all 0.15s;
}
.punch-logout-btn:hover {
  border-color: #d1d5db;
  color: #6b7280;
}

/* Spinner */
.punch-spinner {
  width: 28px; height: 28px;
  border: 3px solid rgba(0,0,0,0.1);
  border-top-color: #6366f1;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
.punch-spinner-sm {
  width: 16px; height: 16px;
  border-width: 2px;
  border-top-color: #fff;
}
@keyframes spin { to { transform: rotate(360deg); } }
</style>
