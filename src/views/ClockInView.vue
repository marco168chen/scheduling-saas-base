<template>
  <div class="clockin-page">
    <div class="clockin-card">

      <!-- 日期與員工資訊 -->
      <div class="clockin-header">
        <div class="clockin-date">{{ todayFormatted }}</div>
        <div class="clockin-name">{{ authStore.userProfile?.name }}</div>
        <div class="clockin-dept">{{ deptName }}</div>
      </div>

      <!-- 即時時鐘 -->
      <div class="clockin-live-time">{{ currentTime }}</div>

      <!-- 打卡記錄 -->
      <div v-if="record" class="clockin-records">
        <div class="clockin-record-row">
          <span class="record-dot dot-in"></span>
          <span class="record-label">上班</span>
          <span class="record-value">{{ formatTs(record.clockIn) || record.clockInManual || '—' }}</span>
        </div>
        <div v-if="record.clockOut || record.clockOutManual" class="clockin-record-row">
          <span class="record-dot dot-out"></span>
          <span class="record-label">下班</span>
          <span class="record-value">{{ formatTs(record.clockOut) || record.clockOutManual || '—' }}</span>
        </div>
        <div v-if="paidMinutes > 0" class="clockin-record-row" style="color:var(--text-muted);font-size:13px;">
          <span class="record-dot" style="background:transparent;"></span>
          <span class="record-label">時數</span>
          <span class="record-value">{{ Math.floor(paidMinutes / 60) }}h {{ paidMinutes % 60 }}m</span>
        </div>
      </div>

      <!-- 大圓形按鈕區 -->
      <div class="clockin-btn-area">
        <button
          v-if="clockState !== 'done'"
          class="clock-btn"
          :class="clockState === 'idle' ? 'clock-btn-in' : 'clock-btn-out'"
          @click="handleClock"
          :disabled="loading || !canClock"
        >
          <div v-if="loading" class="spinner" style="width:36px;height:36px;border-width:4px;border-top-color:#fff;"></div>
          <template v-else>
            <span class="clock-btn-icon">{{ clockState === 'idle' ? '☀️' : '🌙' }}</span>
            <span class="clock-btn-label">{{ clockState === 'idle' ? '上班打卡' : '下班打卡' }}</span>
          </template>
        </button>

        <div v-else class="clock-done">
          <div style="font-size:40px;">✅</div>
          <div style="font-size:16px;font-weight:600;margin-top:8px;color:var(--primary);">今日打卡完成</div>
        </div>
      </div>

      <!-- 無部門警告 -->
      <div v-if="!canClock && !loading" style="text-align:center;color:var(--text-muted);font-size:13px;margin-top:8px;">
        帳號未設定部門，請聯絡管理員
      </div>

    </div>

    <!-- Toast -->
    <div class="toast-container">
      <div v-for="t in toasts" :key="t.id" :class="'toast toast-' + t.type">{{ t.message }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useAuthStore, useDepartmentStore, useAttendanceStore } from '../stores/index.js'

const authStore = useAuthStore()
const deptStore = useDepartmentStore()
const attendanceStore = useAttendanceStore()

const record = ref(null)
const loading = ref(true)
const toasts = ref([])
const currentTime = ref('')
let timer = null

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

const paidMinutes = computed(() => {
  if (!record.value) return 0
  return attendanceStore.calcPaidMinutes(
    record.value.clockIn,
    record.value.clockOut,
    record.value.breakMinutes
  )
})

const todayFormatted = computed(() => {
  return new Date().toLocaleDateString('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  })
})

function formatTs(ts) {
  return attendanceStore.formatTs(ts)
}

function updateTime() {
  currentTime.value = new Date().toLocaleTimeString('zh-TW', {
    timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  })
}

async function loadRecord() {
  if (!uid.value || !department.value) { loading.value = false; return }
  try {
    record.value = await attendanceStore.fetchTodayRecord(uid.value, department.value)
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

async function handleClock() {
  if (!uid.value || !department.value) return
  loading.value = true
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
    loading.value = false
  }
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3000)
}

onMounted(async () => {
  updateTime()
  timer = setInterval(updateTime, 1000)
  await deptStore.fetchDepartments()
  await loadRecord()
})

onUnmounted(() => { if (timer) clearInterval(timer) })
</script>

<style scoped>
.clockin-page {
  min-height: calc(100vh - 120px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.clockin-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 36px 28px;
  width: 100%;
  max-width: 380px;
  text-align: center;
  box-shadow: 0 8px 40px rgba(0,0,0,0.15);
}

.clockin-header { margin-bottom: 16px; }
.clockin-date { font-size: 13px; color: var(--text-muted); margin-bottom: 4px; }
.clockin-name { font-size: 22px; font-weight: 700; color: var(--text-primary); }
.clockin-dept { font-size: 13px; color: var(--text-muted); margin-top: 2px; }

.clockin-live-time {
  font-size: 42px;
  font-weight: 300;
  letter-spacing: 2px;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  margin: 16px 0;
}

.clockin-records {
  background: var(--bg);
  border-radius: 12px;
  padding: 12px 16px;
  margin-bottom: 24px;
  text-align: left;
}
.clockin-record-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 0;
}
.record-dot {
  width: 8px; height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.dot-in { background: #10B981; }
.dot-out { background: #F59E0B; }
.record-label { font-size: 13px; color: var(--text-muted); width: 32px; }
.record-value { font-size: 15px; font-weight: 600; color: var(--text-primary); font-variant-numeric: tabular-nums; }

.clockin-btn-area {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 160px;
}

.clock-btn {
  width: 150px;
  height: 150px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: transform 0.15s, box-shadow 0.15s;
  outline: none;
}
.clock-btn:hover:not(:disabled) { transform: scale(1.05); }
.clock-btn:active:not(:disabled) { transform: scale(0.97); }
.clock-btn:disabled { opacity: 0.6; cursor: not-allowed; }

.clock-btn-in {
  background: linear-gradient(135deg, #10B981, #059669);
  box-shadow: 0 8px 32px rgba(16,185,129,0.4);
}
.clock-btn-out {
  background: linear-gradient(135deg, #F59E0B, #D97706);
  box-shadow: 0 8px 32px rgba(245,158,11,0.4);
}

.clock-btn-icon { font-size: 28px; }
.clock-btn-label { font-size: 15px; font-weight: 700; color: #fff; }

.clock-done { display: flex; flex-direction: column; align-items: center; }
</style>
