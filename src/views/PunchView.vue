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

    <!-- 未登入：登入表單 -->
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

        <!-- ① 班別選擇（只在今日還未打第一次卡時顯示）-->
        <div v-if="punchStatus === 'idle'" class="shift-type-selector">
          <div class="shift-type-label">今日班別</div>
          <!-- 排班自動帶入 -->
          <div v-if="isShiftAutoDetected" class="shift-detected-info">
            <span class="shift-detected-badge">{{ selectedShiftType === 'split' ? '二段班' : '單班' }}</span>
            <span class="shift-detected-name">{{ detectedShiftName }}</span>
            <span class="shift-detected-hint">（依排班自動帶入）</span>
          </div>
          <!-- 手動選擇 -->
          <div v-else class="shift-type-toggle">
            <button
              class="shift-type-btn"
              :class="{ active: selectedShiftType === 'single' }"
              @click="selectedShiftType = 'single'"
            >單班</button>
            <button
              class="shift-type-btn"
              :class="{ active: selectedShiftType === 'split' }"
              @click="selectedShiftType = 'split'"
            >二段班</button>
          </div>
        </div>

        <!-- ② 打卡紀錄（每段一列）-->
        <div v-if="segments.length" class="punch-records">
          <template v-for="(seg, i) in segments" :key="i">
            <div class="punch-rec-row">
              <span class="punch-dot punch-dot-in"></span>
              <span class="punch-rec-label">{{ segments.length > 1 ? `上班${i + 1}` : '上班' }}</span>
              <span class="punch-rec-value">{{ fmtTs(seg.clockIn) }}</span>
            </div>
            <div v-if="seg.clockOut" class="punch-rec-row">
              <span class="punch-dot punch-dot-out"></span>
              <span class="punch-rec-label">{{ segments.length > 1 ? `下班${i + 1}` : '下班' }}</span>
              <span class="punch-rec-value">{{ fmtTs(seg.clockOut) }}</span>
            </div>
          </template>

          <!-- 合計時數（完成後顯示）-->
          <div v-if="session.status === 'done' && session.totalMinutes > 0" class="punch-rec-row punch-rec-total">
            <span class="punch-dot" style="background:transparent;"></span>
            <span class="punch-rec-label">合計</span>
            <span class="punch-rec-value">
              {{ Math.floor(session.totalMinutes / 60) }}h {{ session.totalMinutes % 60 }}m
            </span>
          </div>
        </div>

        <!-- ③ 狀態標籤 -->
        <div v-if="session && punchStatus !== 'idle'" class="punch-status-badge" :class="`status-${punchStatus}`">
          {{ splitShiftStore.getStatusLabel(punchStatus) }}
        </div>

        <!-- ④ 大圓形打卡按鈕 -->
        <div class="punch-btn-wrap">
          <!-- 完成狀態 -->
          <div v-if="punchStatus === 'done'" class="punch-done-state">
            <div style="font-size:56px;">✅</div>
            <div class="punch-done-text">今日打卡完成</div>
          </div>

          <!-- 打卡按鈕 -->
          <button
            v-else
            class="punch-big-btn"
            :class="btnColorClass"
            @click="handlePunch"
            :disabled="punching || !canClock"
          >
            <div v-if="punching" class="punch-spinner" style="width:36px;height:36px;border-width:4px;"></div>
            <template v-else>
              <span style="font-size:32px;">{{ btnIcon }}</span>
              <span class="punch-big-btn-label">{{ btnLabel }}</span>
            </template>
          </button>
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
import { useAuthStore, useSettingsStore, useDepartmentStore, useScheduleStore, useShiftStore, useEmployeeStore } from '../stores/index.js'
import { useSplitShiftStore } from '../stores/splitShift.js'

const authStore       = useAuthStore()
const settingsStore   = useSettingsStore()
const deptStore       = useDepartmentStore()
const splitShiftStore = useSplitShiftStore()
const scheduleStore   = useScheduleStore()
const shiftStore      = useShiftStore()
const employeeStore   = useEmployeeStore()

const ready    = ref(false)
const empNo    = ref('')
const pin      = ref('')
const loginError = ref('')
const loggingIn  = ref(false)
const punching   = ref(false)
const session    = ref(null)
const segments   = computed(() => splitShiftStore.getSegments(session.value))
const toasts     = ref([])
const currentTime = ref('')
const selectedShiftType   = ref('single')  // 首次打卡前的班別選擇
const detectedShiftName   = ref('')        // 排班系統偵測到的班別名稱
const isShiftAutoDetected = ref(false)     // 是否已從排班自動帶入
let timer = null

// ── 基本 computed ─────────────────────────────────────────
const companyName = computed(() => settingsStore.companyName || '排班系統')
const uid         = computed(() => authStore.user?.uid)
const department  = computed(() => authStore.userProfile?.department || '')
const canClock    = computed(() => !!department.value)

const deptName = computed(() =>
  deptStore.departments.find(d => d.id === department.value)?.name || department.value || '未設定部門'
)

const todayFormatted = computed(() =>
  new Date().toLocaleDateString('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  })
)

// ── 狀態機 computed ───────────────────────────────────────
const punchStatus = computed(() => session.value?.status ?? 'idle')

// 按鈕顏色：clock_in 動作 → 綠色；clock_out 動作 → 琥珀色
const isClockInAction = computed(() =>
  punchStatus.value === 'idle' || punchStatus.value === 'break'
)

const btnColorClass = computed(() =>
  isClockInAction.value ? 'punch-big-btn-in' : 'punch-big-btn-out'
)

// 圖示與文字
const btnIcon = computed(() => {
  const icons = { idle: '☀️', in_seg1: '🍽️', break: '☀️', in_seg2: '🌙' }
  return icons[punchStatus.value] ?? '⏱️'
})

const btnLabel = computed(() =>
  splitShiftStore.getNextActionLabel(punchStatus.value, session.value?.shiftType ?? selectedShiftType.value)
  ?? '打卡'
)

// ── 工具：格式化 Timestamp 或 ISO 字串為 HH:MM ────────────
function fmtTs(ts) {
  if (!ts) return '—'
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleTimeString('zh-TW', {
    timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false
  })
}

function updateTime() {
  currentTime.value = new Date().toLocaleTimeString('zh-TW', {
    timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  })
}

// ── 從排班自動偵測今日班別 ────────────────────────────────
async function loadTodayShift() {
  if (!uid.value || !department.value) return
  try {
    const taipeiNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }))
    const year  = taipeiNow.getFullYear()
    const month = taipeiNow.getMonth() + 1
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(taipeiNow.getDate()).padStart(2, '0')}`

    await employeeStore.fetchEmployees(department.value)
    const emp = employeeStore.employees.find(e => e.authUid === uid.value)
    if (!emp) return

    const rawSchedule = await scheduleStore.fetchScheduleRaw(year, month, department.value)
    const shiftId = rawSchedule[emp.id]?.[dateStr]
    if (!shiftId) return

    await shiftStore.fetchShifts()
    const shift = shiftStore.getShift(shiftId)
    if (!shift || shift.isSystem) return  // 休假/請假不自動帶入

    detectedShiftName.value   = shift.name
    selectedShiftType.value   = shift.isSplit ? 'split' : 'single'
    isShiftAutoDetected.value = true
  } catch (e) {
    console.error('載入排班班別失敗', e)
  }
}

// ── 載入今日 Session ──────────────────────────────────────
async function loadSession() {
  if (!uid.value || !department.value) return
  session.value = await splitShiftStore.fetchSession(uid.value)
  if (session.value?.shiftType) {
    // 已打過第一卡，直接顯示當天選定的班別，不再查排班
    selectedShiftType.value   = session.value.shiftType
    isShiftAutoDetected.value = false
  } else {
    await loadTodayShift()
  }
}

// ── 登入 ─────────────────────────────────────────────────
async function handleLogin() {
  if (!empNo.value || !pin.value) return
  loggingIn.value = true
  loginError.value = ''
  try {
    await authStore.loginByEmpNo(empNo.value.trim(), pin.value)
    await Promise.all([settingsStore.fetchSettings(), deptStore.fetchDepartments()])
    await loadSession()
  } catch (e) {
    loginError.value = (e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password')
      ? '員工編號或 PIN 錯誤'
      : e.message
  } finally {
    loggingIn.value = false
  }
}

// ── 打卡（狀態機推進）────────────────────────────────────
async function handlePunch() {
  if (!uid.value || !department.value) return
  punching.value = true
  try {
    const updated = await splitShiftStore.punch({
      uid: uid.value,
      empName: authStore.userProfile?.name || '',
      department: department.value,
      shiftType: session.value?.shiftType ?? selectedShiftType.value,
    })
    session.value = updated

    // Toast 訊息依新狀態決定
    const toastMap = {
      in_seg1: '✅ 第一段上班打卡成功',
      break:   '🍽️ 第一段下班，休息去！',
      in_seg2: '✅ 第二段上班打卡成功',
      done:    '🌙 打卡完成，辛苦了！',
    }
    showToast(toastMap[updated.status] ?? '✅ 打卡成功', 'success')
  } catch (e) {
    showToast('❌ ' + e.message, 'error')
  } finally {
    punching.value = false
  }
}

// ── 登出 ─────────────────────────────────────────────────
async function handleLogout() {
  await authStore.logout()
  session.value = null
  empNo.value = ''
  pin.value = ''
  selectedShiftType.value   = 'single'
  detectedShiftName.value   = ''
  isShiftAutoDetected.value = false
}

// ── Toast ─────────────────────────────────────────────────
function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3500)
}

// ── 生命週期 ──────────────────────────────────────────────
onMounted(async () => {
  updateTime()
  timer = setInterval(updateTime, 1000)
  await authStore.initAuth()
  if (authStore.user) {
    await Promise.all([settingsStore.fetchSettings(), deptStore.fetchDepartments()])
    await loadSession()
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

.punch-brand { text-align: center; margin-bottom: 32px; }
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
  font-size: 17px; font-weight: 700; color: #111827;
  margin-bottom: 20px; text-align: center;
}
.punch-label {
  display: block; font-size: 12px; font-weight: 700; color: #6b7280;
  text-transform: uppercase; letter-spacing: 0.07em; margin-bottom: 7px;
}
.punch-input {
  width: 100%; background: #f9fafb; border: 1.5px solid #e5e7eb;
  border-radius: 10px; padding: 12px 16px; color: #111827;
  font-size: 17px; outline: none; box-sizing: border-box;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.punch-input:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
  background: #fff;
}
.punch-input::placeholder { color: #d1d5db; }
.punch-error { font-size: 13px; color: #ef4444; margin: 6px 0 10px; font-weight: 500; }
.punch-login-btn {
  width: 100%; padding: 14px;
  background: linear-gradient(135deg, #6366f1, #4f46e5);
  color: #fff; border: none; border-radius: 12px;
  font-size: 16px; font-weight: 700; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 8px;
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
  font-size: 52px; font-weight: 200; color: #111827;
  text-align: center; letter-spacing: 1px;
  font-variant-numeric: tabular-nums;
  margin: 16px 0; line-height: 1;
}

/* 班別選擇器 */
.shift-type-selector {
  margin-bottom: 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #f9fafb;
  border: 1px solid #f3f4f6;
  border-radius: 12px;
  padding: 10px 14px;
}
.shift-type-label {
  font-size: 13px; font-weight: 600; color: #6b7280;
}
.shift-type-toggle {
  display: flex; gap: 4px;
  background: #e5e7eb; border-radius: 8px; padding: 3px;
}
.shift-type-btn {
  padding: 5px 16px; border: none; border-radius: 6px;
  font-size: 13px; font-weight: 600; cursor: pointer;
  background: transparent; color: #6b7280;
  transition: all 0.15s;
}
.shift-type-btn.active {
  background: #fff;
  color: #111827;
  box-shadow: 0 1px 4px rgba(0,0,0,0.12);
}
.shift-detected-info {
  display: flex; align-items: center; gap: 6px;
}
.shift-detected-badge {
  background: rgba(139,92,246,0.15); color: #7c3aed;
  border: 1px solid rgba(139,92,246,0.3);
  border-radius: 6px; padding: 3px 10px;
  font-size: 12px; font-weight: 700;
}
.shift-detected-name {
  font-size: 13px; font-weight: 600; color: #111827;
}
.shift-detected-hint {
  font-size: 11px; color: #9ca3af;
}

/* 打卡紀錄 */
.punch-records {
  background: #f9fafb;
  border: 1px solid #f3f4f6;
  border-radius: 12px;
  padding: 12px 16px;
  margin-bottom: 16px;
}
.punch-rec-row {
  display: flex; align-items: center; gap: 10px; padding: 4px 0;
}
.punch-rec-total { opacity: 0.55; font-size: 12px; border-top: 1px solid #e5e7eb; margin-top: 4px; padding-top: 8px; }
.punch-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.punch-dot-in  { background: #10B981; }
.punch-dot-out { background: #F59E0B; }
.punch-rec-label { font-size: 13px; color: #9ca3af; width: 40px; }
.punch-rec-value { font-size: 16px; font-weight: 700; color: #111827; font-variant-numeric: tabular-nums; }

/* 狀態標籤 */
.punch-status-badge {
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.05em;
  padding: 5px 14px;
  border-radius: 99px;
  margin-bottom: 16px;
  display: inline-block;
  width: 100%;
  box-sizing: border-box;
}
.status-in_seg1 { background: #dcfce7; color: #15803d; }
.status-break   { background: #fef9c3; color: #a16207; }
.status-in_seg2 { background: #dcfce7; color: #15803d; }
.status-done    { background: #f0fdf4; color: #166534; }

/* 大圓形按鈕 */
.punch-btn-wrap {
  display: flex; justify-content: center; align-items: center;
  min-height: 176px;
}
.punch-big-btn {
  width: 168px; height: 168px; border-radius: 50%; border: none;
  cursor: pointer; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 10px;
  transition: transform 0.15s, box-shadow 0.15s; outline: none;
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
.punch-big-btn-label { font-size: 15px; font-weight: 800; color: #fff; text-align: center; padding: 0 8px; }

.punch-done-state { text-align: center; }
.punch-done-text { font-size: 18px; font-weight: 700; color: #059669; margin-top: 12px; }

.punch-no-dept {
  text-align: center; font-size: 12px; color: #9ca3af; margin-top: 10px;
}

.punch-logout-btn {
  margin-top: 24px; background: transparent; border: 1.5px solid #e5e7eb;
  border-radius: 10px; color: #9ca3af; font-size: 14px;
  padding: 9px 24px; cursor: pointer; transition: all 0.15s;
}
.punch-logout-btn:hover { border-color: #d1d5db; color: #6b7280; }

/* Spinner */
.punch-spinner {
  width: 28px; height: 28px; border: 3px solid rgba(0,0,0,0.1);
  border-top-color: #6366f1; border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
.punch-spinner-sm { width: 16px; height: 16px; border-width: 2px; border-top-color: #fff; }
@keyframes spin { to { transform: rotate(360deg); } }

/* Toast */
.toast-container {
  position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
  display: flex; flex-direction: column; gap: 8px; z-index: 9999;
  pointer-events: none; min-width: 260px;
}
.toast {
  padding: 12px 20px; border-radius: 12px; font-size: 14px; font-weight: 600;
  text-align: center; box-shadow: 0 4px 20px rgba(0,0,0,0.15);
  animation: slideUp 0.25s ease-out;
}
.toast-success { background: #dcfce7; color: #15803d; }
.toast-error   { background: #fee2e2; color: #b91c1c; }
.toast-info    { background: #e0f2fe; color: #0369a1; }
@keyframes slideUp {
  from { opacity: 0; transform: translateY(12px); }
  to   { opacity: 1; transform: translateY(0); }
}
</style>
