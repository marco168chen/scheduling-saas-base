<template>
  <div>
    <!-- Page Header -->
    <div class="page-header">
      <div>
        <div class="page-title">儀表板</div>
        <div class="page-subtitle">歡迎回來，{{ authStore.userProfile?.name || '使用者' }} 👋</div>
      </div>
      <router-link to="/schedule" class="btn btn-primary">
        📋 前往排班
      </router-link>
    </div>

    <!-- Stats -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-icon" style="background: rgba(79,70,229,0.15);">👥</div>
        <div>
          <div class="stat-value">{{ totalEmployees }}</div>
          <div class="stat-label">業務部員工</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon" style="background: rgba(16,185,129,0.15);">✅</div>
        <div>
          <div class="stat-value">{{ todayOnDuty }}</div>
          <div class="stat-label">今日值班人數</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon" style="background: rgba(245,158,11,0.15);">📅</div>
        <div>
          <div class="stat-value">{{ currentMonthStr }}</div>
          <div class="stat-label">當前月份</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon" style="background: rgba(239,68,68,0.15);">🎌</div>
        <div>
          <div class="stat-value">{{ nextHoliday?.name || '無' }}</div>
          <div class="stat-label">下個假日</div>
        </div>
      </div>
    </div>

    <!-- Two columns -->
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
      <!-- Today's Schedule -->
      <div class="card">
        <div class="card-title">📋 今日班表（業務部）</div>
        <div class="card-subtitle" style="margin-bottom: 16px;">{{ todayStr }}</div>

        <div v-if="scheduleStore.loading" class="loading-overlay">
          <div class="spinner"></div>
        </div>
        <div v-else-if="todaySchedule.length === 0" style="color: var(--text-muted); font-size: 13px; padding: 20px 0; text-align: center;">
          尚無排班資料
        </div>
        <div v-else class="today-schedule-list">
          <div v-for="item in todaySchedule" :key="item.id" class="today-schedule-item">
            <div class="user-avatar" style="width:32px;height:32px;font-size:12px;">{{ item.name?.charAt(0) }}</div>
            <span class="employee-name">{{ item.name }}</span>
            <span :class="'badge badge-' + item.shift">
              {{ getShiftLabel(item.shift) }}
            </span>
          </div>
        </div>
      </div>

      <!-- This Month Holidays -->
      <div class="card">
        <div class="card-title">🎌 本月假日</div>
        <div class="card-subtitle" style="margin-bottom: 16px;">{{ currentMonthStr }}</div>
        <div v-if="thisMonthHolidays.length === 0" style="color: var(--text-muted); font-size: 13px; padding: 20px 0; text-align: center;">
          本月無國定假日
        </div>
        <div v-else class="holiday-list">
          <div v-for="h in thisMonthHolidays" :key="h.date" class="holiday-item">
            <div class="holiday-date">{{ formatDisplayDate(h.date) }}</div>
            <div class="holiday-name">{{ h.name }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Quick Links -->
    <div class="card">
      <div class="card-title" style="margin-bottom: 16px;">⚡ 快速操作</div>
      <div style="display: flex; gap: 12px; flex-wrap: wrap;">
        <router-link to="/schedule" class="btn btn-secondary">📋 查看本月排班</router-link>
        <router-link to="/calendar" class="btn btn-secondary">📅 查看萬年曆</router-link>
        <router-link v-if="authStore.isSupervisor" to="/employees" class="btn btn-secondary">👥 員工管理</router-link>
        <router-link v-if="authStore.isAdmin" to="/admin" class="btn btn-secondary">⚙️ 系統設定</router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useAuthStore, useScheduleStore, useEmployeeStore, useHolidayStore } from '../stores/index.js'
import { WEEKDAY_NAMES, toROCYear, formatDate } from '../utils/holidays.js'
import { SHIFT_TYPES } from '../utils/scheduleRules.js'

const authStore = useAuthStore()
const scheduleStore = useScheduleStore()
const employeeStore = useEmployeeStore()
const holidayStore = useHolidayStore()

const now = new Date()
const todayStr = computed(() => {
  const y = now.getFullYear() - 1911
  const m = now.getMonth() + 1
  const d = now.getDate()
  const w = WEEKDAY_NAMES[now.getDay()]
  return `民國 ${y} 年 ${m} 月 ${d} 日 週${w}`
})

const currentMonthStr = computed(() => {
  return `${now.getMonth() + 1} 月`
})

const totalEmployees = computed(() => employeeStore.employees.length)

const todayDateStr = formatDate(now)
const todaySchedule = computed(() => {
  return employeeStore.employees.map(emp => ({
    ...emp,
    shift: scheduleStore.getShift(emp.id, todayDateStr)
  })).filter(e => e.shift)
})

const todayOnDuty = computed(() => {
  return todaySchedule.value.filter(e => e.shift && e.shift !== 'off' && e.shift !== 'leave').length
})

const thisMonthHolidays = computed(() => {
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const prefix = `${now.getFullYear()}-${m}`
  return Object.entries(holidayStore.holidays)
    .filter(([date]) => date.startsWith(prefix))
    .map(([date, info]) => ({ date, ...info }))
    .sort((a, b) => a.date.localeCompare(b.date))
})

const nextHoliday = computed(() => {
  const today = todayDateStr
  const upcoming = Object.entries(holidayStore.holidays)
    .filter(([date]) => date >= today)
    .sort((a, b) => a[0].localeCompare(b[0]))
  if (upcoming.length > 0) {
    return { date: upcoming[0][0], ...upcoming[0][1] }
  }
  return null
})

function getShiftLabel(shiftId) {
  return SHIFT_TYPES[shiftId]?.name || shiftId || '-'
}

function formatDisplayDate(dateStr) {
  const d = new Date(dateStr)
  return `${d.getMonth() + 1}/${d.getDate()} (週${WEEKDAY_NAMES[d.getDay()]})`
}

onMounted(async () => {
  await Promise.all([
    employeeStore.fetchEmployees('sales'),
    scheduleStore.fetchSchedule(now.getFullYear(), now.getMonth() + 1, 'sales'),
    holidayStore.fetchHolidays(now.getFullYear())
  ])
})
</script>

<style scoped>
.today-schedule-list { display: flex; flex-direction: column; gap: 8px; }
.today-schedule-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: var(--bg-card-hover);
  border-radius: var(--radius-sm);
}
.employee-name { flex: 1; font-size: 13px; font-weight: 500; }

.holiday-list { display: flex; flex-direction: column; gap: 8px; }
.holiday-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: var(--bg-card-hover);
  border-radius: var(--radius-sm);
}
.holiday-date { font-size: 12px; color: var(--text-muted); width: 90px; flex-shrink: 0; }
.holiday-name { font-size: 13px; color: var(--holiday-red); font-weight: 500; }

@media (max-width: 768px) {
  div[style*="grid-template-columns: 1fr 1fr"] {
    grid-template-columns: 1fr !important;
  }
}
</style>
