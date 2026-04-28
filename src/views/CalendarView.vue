<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">📅 萬年曆</div>
        <div class="page-subtitle">含中華民國國定假日・一例一休標示</div>
      </div>
      <div style="display: flex; gap: 10px; align-items: center;">
        <button class="btn btn-secondary btn-sm" @click="prevMonth">‹ 上月</button>
        <select v-model="currentYear" class="form-control" style="width: 90px;">
          <option v-for="y in yearRange" :key="y" :value="y">{{ y }}</option>
        </select>
        <select v-model="currentMonth" class="form-control" style="width: 80px;">
          <option v-for="m in 12" :key="m" :value="m">{{ m }} 月</option>
        </select>
        <button class="btn btn-secondary btn-sm" @click="nextMonth">下月 ›</button>
        <button class="btn btn-secondary btn-sm" @click="goToToday">今天</button>
        <button v-if="authStore.isAdmin" class="btn btn-primary btn-sm" @click="showAddHoliday = true">
          + 新增假日
        </button>
      </div>
    </div>

    <!-- Month Title -->
    <div class="calendar-header card" style="margin-bottom: 16px; padding: 16px 20px;">
      <div style="display: flex; align-items: center; gap: 16px;">
        <div>
          <div style="font-size: 24px; font-weight: 800;">
            民國 {{ rocYear }} 年 {{ currentMonth }} 月
          </div>
          <div style="font-size: 13px; color: var(--text-muted);">
            {{ currentYear }} 年・共 {{ totalDays }} 天
          </div>
        </div>
        <div style="margin-left: auto; display: flex; gap: 12px; flex-wrap: wrap;">
          <div class="cal-stat">
            <span style="color: var(--holiday-red);">🎌</span>
            <span>{{ monthHolidayCount }} 個假日</span>
          </div>
          <div class="cal-stat">
            <span style="color: var(--restday-yellow);">📅</span>
            <span>{{ weekendCount }} 個週末</span>
          </div>
          <div class="cal-stat">
            <span style="color: var(--success);">💼</span>
            <span>{{ workdayCount }} 個工作日</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Calendar Grid -->
    <div class="card" style="padding: 16px;">
      <!-- Weekday Headers -->
      <div class="cal-grid cal-header-row">
        <div v-for="(w, i) in weekDayHeaders" :key="w" :class="['cal-weekday', { 'is-sun': i===0, 'is-sat': i===6 }]">
          {{ w }}
        </div>
      </div>

      <!-- Days -->
      <div class="cal-grid">
        <!-- Empty cells for first week -->
        <div v-for="n in firstDayOffset" :key="'empty-' + n" class="cal-day empty"></div>

        <!-- Actual days -->
        <div
          v-for="day in calendarDays"
          :key="day.dateStr"
          :class="[
            'cal-day',
            { 'is-today': day.isToday },
            { 'is-sunday': day.dayOfWeek === 0 },
            { 'is-saturday': day.dayOfWeek === 6 },
            { 'is-holiday': day.isHoliday },
            { 'is-workday': !day.isHoliday && day.dayOfWeek > 0 && day.dayOfWeek < 6 }
          ]"
        >
          <div class="cal-day-num">{{ day.date }}</div>

          <!-- One-fixed / Rest day label -->
          <div v-if="day.dayOfWeek === 0" class="cal-day-type type-fixed">例假日</div>
          <div v-else-if="day.dayOfWeek === 6" class="cal-day-type type-rest">休息日</div>

          <!-- Holiday name -->
          <div v-if="day.holidayName" class="cal-holiday-name">{{ day.holidayName }}</div>

          <!-- Admin: remove custom holiday -->
          <button
            v-if="authStore.isAdmin && day.isHoliday && holidayStore.getHoliday(day.dateStr)?.type === 'custom'"
            class="cal-remove-holiday"
            @click.stop="removeHoliday(day.dateStr)"
            title="移除假日"
          >✕</button>
        </div>
      </div>
    </div>

    <!-- Holiday List -->
    <div class="card" style="margin-top: 16px;">
      <div class="card-title" style="margin-bottom: 12px;">本月假日清單</div>
      <div v-if="monthHolidays.length === 0" style="color: var(--text-muted); font-size: 13px;">
        本月無國定假日
      </div>
      <div v-else class="table-wrapper">
        <table class="table">
          <thead>
            <tr>
              <th>日期</th>
              <th>星期</th>
              <th>假日名稱</th>
              <th>類型</th>
              <th v-if="authStore.isAdmin">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="h in monthHolidays" :key="h.date">
              <td>{{ h.date }}</td>
              <td>週{{ weekNames[new Date(h.date).getDay()] }}</td>
              <td>{{ h.name }}</td>
              <td>
                <span class="badge" :style="h.type === 'national' ? 'background:rgba(239,68,68,0.15);color:#fca5a5;border-color:rgba(239,68,68,0.3)' : 'background:rgba(245,158,11,0.15);color:#fcd34d;border-color:rgba(245,158,11,0.3)'">
                  {{ h.type === 'national' ? '國定假日' : '自訂假日' }}
                </span>
              </td>
              <td v-if="authStore.isAdmin">
                <button class="btn btn-danger btn-sm" @click="removeHoliday(h.date)">移除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Add Holiday Modal -->
    <div v-if="showAddHoliday" class="modal-overlay" @click.self="showAddHoliday = false">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">新增假日</div>
          <button class="modal-close" @click="showAddHoliday = false">✕</button>
        </div>
        <div class="form-group">
          <label class="form-label">日期</label>
          <input v-model="newHoliday.date" type="date" class="form-control" />
        </div>
        <div class="form-group">
          <label class="form-label">假日名稱</label>
          <input v-model="newHoliday.name" type="text" class="form-control" placeholder="例：補假、颱風假" />
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showAddHoliday = false">取消</button>
          <button class="btn btn-primary" @click="addHoliday">新增</button>
        </div>
      </div>
    </div>

    <!-- Toast -->
    <div class="toast-container">
      <div v-for="t in toasts" :key="t.id" :class="'toast toast-' + t.type">{{ t.message }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useAuthStore, useHolidayStore } from '../stores/index.js'
import { formatDate, toROCYear, WEEKDAY_NAMES, ROC_HOLIDAYS_2026 } from '../utils/holidays.js'

const authStore = useAuthStore()
const holidayStore = useHolidayStore()

const now = new Date()
const currentYear = ref(now.getFullYear())
const currentMonth = ref(now.getMonth() + 1)
const showAddHoliday = ref(false)
const newHoliday = ref({ date: '', name: '' })
const toasts = ref([])
const weekNames = WEEKDAY_NAMES

const rocYear = computed(() => toROCYear(currentYear.value))
const yearRange = computed(() => {
  const years = []
  for (let y = 2025; y <= 2035; y++) years.push(y)
  return years
})

const weekDayHeaders = ['日', '一', '二', '三', '四', '五', '六']

const totalDays = computed(() => new Date(currentYear.value, currentMonth.value, 0).getDate())

const firstDayOffset = computed(() => {
  return new Date(currentYear.value, currentMonth.value - 1, 1).getDay()
})

const todayStr = formatDate(now)

const calendarDays = computed(() => {
  const days = []
  for (let d = 1; d <= totalDays.value; d++) {
    const date = new Date(currentYear.value, currentMonth.value - 1, d)
    const dateStr = formatDate(date)
    const holiday = holidayStore.getHoliday(dateStr)
    days.push({
      date: d,
      dateStr,
      dayOfWeek: date.getDay(),
      isToday: dateStr === todayStr,
      isHoliday: !!holiday,
      holidayName: holiday?.name || ''
    })
  }
  return days
})

const monthHolidays = computed(() => {
  const m = String(currentMonth.value).padStart(2, '0')
  const prefix = `${currentYear.value}-${m}`
  return Object.entries(holidayStore.holidays)
    .filter(([date]) => date.startsWith(prefix))
    .map(([date, info]) => ({ date, ...info }))
    .sort((a, b) => a.date.localeCompare(b.date))
})

const monthHolidayCount = computed(() => monthHolidays.value.length)
const weekendCount = computed(() => calendarDays.value.filter(d => d.dayOfWeek === 0 || d.dayOfWeek === 6).length)

// 工作日 = 非週末 且 非國定假日（取聯集，避免重複扣除落在週末的假日）
const workdayCount = computed(() =>
  calendarDays.value.filter(d => {
    const isWeekend = d.dayOfWeek === 0 || d.dayOfWeek === 6
    return !isWeekend && !d.isHoliday
  }).length
)

function prevMonth() {
  if (currentMonth.value === 1) { currentMonth.value = 12; currentYear.value-- }
  else currentMonth.value--
  holidayStore.fetchHolidays(currentYear.value)
}

function nextMonth() {
  if (currentMonth.value === 12) { currentMonth.value = 1; currentYear.value++ }
  else currentMonth.value++
  holidayStore.fetchHolidays(currentYear.value)
}

function goToToday() {
  currentYear.value = now.getFullYear()
  currentMonth.value = now.getMonth() + 1
  holidayStore.fetchHolidays(currentYear.value)
}

async function addHoliday() {
  if (!newHoliday.value.date || !newHoliday.value.name) {
    showToast('請填寫日期和假日名稱', 'warning')
    return
  }
  await holidayStore.addHoliday(newHoliday.value.date, newHoliday.value.name, 'custom')
  showToast('✅ 假日已新增', 'success')
  newHoliday.value = { date: '', name: '' }
  showAddHoliday.value = false
}

async function removeHoliday(dateStr) {
  await holidayStore.removeHoliday(dateStr)
  showToast('假日已移除', 'info')
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3000)
}

onMounted(async () => {
  await holidayStore.fetchHolidays(currentYear.value)
  await holidayStore.initHolidays(2026, ROC_HOLIDAYS_2026)
})
</script>

<style scoped>
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.cal-header-row {
  margin-bottom: 4px;
}

.cal-weekday {
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  padding: 6px 0;
}
.cal-weekday.is-sun { color: var(--holiday-red); }
.cal-weekday.is-sat { color: var(--restday-yellow); }

.cal-day {
  min-height: 80px;
  border-radius: var(--radius-sm);
  padding: 6px;
  border: 1px solid var(--border-light);
  background: var(--bg-card);
  transition: all 0.2s;
  position: relative;
}

.cal-day:hover { border-color: var(--border); background: var(--bg-card-hover); }

.cal-day.empty { background: transparent; border-color: transparent; }

.cal-day.is-today {
  border-color: var(--primary);
  background: rgba(79,70,229,0.1);
}

.cal-day.is-sunday .cal-day-num { color: var(--holiday-red); }
.cal-day.is-saturday .cal-day-num { color: var(--restday-yellow); }
.cal-day.is-holiday { background: rgba(239,68,68,0.06); border-color: rgba(239,68,68,0.2); }

.cal-day-num {
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  margin-bottom: 4px;
}

.cal-day-type {
  font-size: 9px;
  font-weight: 600;
  padding: 1px 4px;
  border-radius: 3px;
  display: inline-block;
  margin-bottom: 4px;
}
.type-fixed { background: rgba(239,68,68,0.15); color: #fca5a5; }
.type-rest { background: rgba(234,179,8,0.15); color: #fcd34d; }

.cal-holiday-name {
  font-size: 10px;
  color: var(--holiday-red);
  font-weight: 500;
  line-height: 1.3;
  word-break: break-all;
}

.cal-remove-holiday {
  position: absolute;
  top: 4px;
  right: 4px;
  background: rgba(239,68,68,0.2);
  border: none;
  color: #fca5a5;
  font-size: 10px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}

.cal-stat {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-secondary);
}

@media (max-width: 640px) {
  .cal-day { min-height: 55px; }
  .cal-day-num { font-size: 12px; }
  .cal-day-type { display: none; }
}
</style>
