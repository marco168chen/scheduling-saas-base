<template>
  <div>
    <!-- Page Header -->
    <div class="page-header">
      <div>
        <div class="page-title">📋 排班管理</div>
        <div class="page-subtitle">民國 {{ rocYear }} 年 {{ currentMonth }} 月・{{ currentDeptName }}</div>
      </div>
      <div class="no-print" style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
        <!-- Month Navigation -->
        <div class="month-nav">
          <button class="btn btn-secondary btn-sm" @click="prevMonth">‹</button>
          <span class="month-label">{{ currentYear }} / {{ String(currentMonth).padStart(2,'0') }}</span>
          <button class="btn btn-secondary btn-sm" @click="nextMonth">›</button>
        </div>
        <button class="btn btn-secondary btn-sm" @click="goToToday">今天</button>

        <!-- View toggle -->
        <div class="view-toggle">
          <button
            :class="['view-toggle-btn', { active: viewMode === 'grid' }]"
            @click="viewMode = 'grid'"
            title="格狀排班表"
          >☰ 格狀</button>
          <button
            :class="['view-toggle-btn', { active: viewMode === 'timeline' }]"
            @click="viewMode = 'timeline'"
            title="時間軸視圖"
          >⏱ 時間軸</button>
        </div>

        <!-- Export -->
        <button class="btn btn-success btn-sm no-print" @click="handleExport">
          📥 匯出 Excel
        </button>
        <!-- Print -->
        <button class="btn btn-secondary btn-sm no-print" @click="handlePrint">
          🖨 列印 / PDF
        </button>

        <!-- Save (supervisor only) -->
        <button
          v-if="authStore.isSupervisor"
          class="btn btn-primary btn-sm"
          @click="handleSave"
          :disabled="saving"
        >
          <span v-if="saving" class="spinner" style="width:12px;height:12px;"></span>
          <span v-else>💾 儲存</span>
        </button>

        <!-- Copy last month (supervisor) -->
        <button
          v-if="authStore.isSupervisor"
          class="btn btn-secondary btn-sm"
          @click="handleCopyLastMonth"
          :disabled="copyingLastMonth"
          title="將上個月排班複製到本月（已有資料不覆蓋）"
        >
          <span v-if="copyingLastMonth" class="spinner" style="width:12px;height:12px;"></span>
          <span v-else>📋 複製上月</span>
        </button>

        <!-- Attendance report -->
        <button class="btn btn-secondary btn-sm" @click="showAttendanceModal = true">
          📊 出勤報表
        </button>

        <!-- Clear all -->
        <button
          v-if="authStore.isSupervisor"
          class="btn btn-danger btn-sm"
          @click="handleClearAll"
          title="清除本月所有排班"
        >
          🗑 全部清除
        </button>
      </div>
    </div>

    <!-- Department Tabs -->
    <div class="tabs">
      <button
        v-for="dept in departments"
        :key="dept.id"
        :class="['tab', { active: currentDept === dept.id }]"
        @click="switchDept(dept.id)"
      >
        {{ dept.label }}
      </button>
    </div>

    <!-- Validation Alerts -->
    <div v-if="validationErrors.length > 0" style="margin-bottom: 12px;">
      <div v-for="err in validationErrors" :key="err.date" class="alert alert-danger">
        ⛔ {{ err.message }}
      </div>
    </div>
    <div v-if="validationWarnings.length > 0" style="margin-bottom: 12px;">
      <div v-for="w in validationWarnings" :key="w.date" class="alert alert-warning">
        ⚠️ {{ w.message }}
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-overlay">
      <div class="spinner"></div> <span>載入排班資料中...</span>
    </div>

    <!-- 排班塗抹模式工具列 (主管限定，格狀模式專用) -->
    <div v-if="authStore.isSupervisor && !loading && viewMode === 'grid'" class="paint-toolbar card" style="margin-bottom: 12px;">
      <button :class="['paint-mode-btn', { active: schedPaintMode }]" @click="toggleSchedPaintMode">
        {{ schedPaintMode ? '🖌 塗抹中（排班）' : '🖌 塗抹模式（排班）' }}
      </button>
      <transition name="fade-slide">
        <div v-if="schedPaintMode" class="paint-palette">
          <span class="paint-label">選班別：</span>
          <button
            v-for="opt in SCHED_PAINT_OPTIONS"
            :key="String(opt.id)"
            :class="['sched-paint-chip', { selected: schedPaintShift === opt.id }]"
            :style="`background:${opt.bgColor};color:${opt.color};`"
            @click="schedPaintShift = opt.id"
          >{{ opt.label }}</button>
          <span class="paint-hint">點擊或拖曳格子快速填入班別</span>
        </div>
      </transition>
    </div>

    <!-- Schedule Grid -->
    <div v-else-if="loading" style="display:none;"></div>
    <div v-if="!loading && viewMode === 'grid'" class="schedule-wrapper card" style="padding: 0;">
      <div
        class="schedule-grid-container"
        :class="{ 'is-painting': schedPaintMode && authStore.isSupervisor }"
        @mousedown="handleSchedGridMouse"
        @mousemove="handleSchedGridMouse"
        @mouseleave="stopSchedPaint"
        @touchstart.passive="handleSchedGridTouch"
        @touchmove.passive="handleSchedGridTouch"
        @touchend="stopSchedPaint"
        @click="colFillDate = null"
      >
        <table class="schedule-table">
          <thead>
            <tr>
              <th class="col-name">
                <div style="display:flex;align-items:center;gap:6px;">
                  <span>員工</span>
                  <button
                    v-if="authStore.isSupervisor"
                    class="btn-quickfill-all"
                    title="全員自動填入"
                    @click="autoFillAll"
                  >全填</button>
                </div>
              </th>
              <!-- day headers... -->
              <th
                v-for="day in monthDays"
                :key="day.dateStr"
                :class="[
                  'col-day',
                  { 'is-weekend': day.isWeekend },
                  { 'is-holiday': day.isHoliday },
                  { 'is-today': day.isToday }
                ]"
                style="position:relative;"
              >
                <div class="day-num">{{ day.date }}</div>
                <div class="day-week" :class="{ 'day-sun': day.dayOfWeek === 0, 'day-sat': day.dayOfWeek === 6 }">
                  {{ weekNames[day.dayOfWeek] }}
                </div>
                <div v-if="day.holidayName" class="day-holiday-hint" :title="day.holidayName">🎌</div>
                <!-- 整欄填入按鈕 -->
                <div
                  v-if="authStore.isSupervisor && !schedPaintMode"
                  class="col-fill-trigger"
                  :class="{ active: colFillDate === day.dateStr }"
                  @click.stop="toggleColFill(day.dateStr)"
                  title="整欄填入"
                >▾</div>
                <!-- 整欄填入 popover -->
                <div v-if="colFillDate === day.dateStr" class="col-fill-popover" @click.stop>
                  <div class="col-fill-title">整欄填入</div>
                  <button
                    v-for="opt in SCHED_PAINT_OPTIONS"
                    :key="String(opt.id)"
                    class="col-fill-opt"
                    :style="`background:${opt.bgColor};color:${opt.color};`"
                    @click="fillColumn(day.dateStr, opt.id)"
                  >{{ opt.label }}</button>
                </div>
              </th>
              <th class="col-stat">上班</th>
              <th class="col-stat">休</th>
              <th class="col-stat">請假</th>
              <th class="col-stat" title="假日上班天數">🌈假日</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="emp in employees" :key="emp.id" class="employee-row">
              <td class="col-name">
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="emp-name">{{ emp.name }}</span>
                  <button
                    v-if="authStore.isSupervisor"
                    class="btn-quickfill"
                    :title="`自動填入 ${emp.name} 全月`"
                    @click="autoFillEmployee(emp)"
                  >自填</button>
                </div>
              </td>
              <td
                v-for="day in monthDays"
                :key="day.dateStr"
                :data-emp-id="emp.id"
                :data-date-str="day.dateStr"
                :class="[
                  'col-day cell',
                  { 'is-weekend': day.isWeekend },
                  { 'is-holiday': day.isHoliday },
                  { 'is-today': day.isToday },
                  { 'paint-ready': schedPaintMode && authStore.isSupervisor }
                ]"
              >
                <!-- Supervisor & 非塗抹模式：下拉 -->
                <div v-if="authStore.isSupervisor && !schedPaintMode" class="cell-edit">
                  <select
                    :value="getShift(emp.id, day.dateStr)"
                    @change="onShiftChange(emp.id, day.dateStr, $event.target.value)"
                    class="shift-select"
                    :style="shiftSelectStyle(getShift(emp.id, day.dateStr))"
                  >
                    <option value="">－</option>
                    <option v-for="s in shiftStore.activeShifts" :key="s.id" :value="s.id">{{ s.shortName }}</option>
                    <option value="off">休</option>
                    <option value="leave">假</option>
                  </select>
                </div>

                <!-- 塗抹模式 / 員工唯讀：彩色徽章 -->
                <div v-else class="cell-view">
                  <span
                    v-if="getShift(emp.id, day.dateStr)"
                    class="badge"
                    :style="shiftBadgeStyle(getShift(emp.id, day.dateStr))"
                  >
                    {{ getShiftShort(emp.id, day.dateStr) }}
                  </span>
                  <span v-else class="cell-empty">－</span>
                </div>
              </td>
              <td class="col-stat">
                <span class="stat-num stat-work">{{ getEmpStats(emp.id).work }}</span>
              </td>
              <td class="col-stat">
                <span class="stat-num stat-off">{{ getEmpStats(emp.id).off }}</span>
              </td>
              <td class="col-stat">
                <span class="stat-num stat-leave">{{ getEmpStats(emp.id).leave }}</span>
              </td>
              <td class="col-stat">
                <span class="stat-num stat-holiday" :title="`假日上班 ${getEmpStats(emp.id).holidayWork} 天`">
                  {{ getEmpStats(emp.id).holidayWork }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Timeline View -->
    <div v-if="!loading && viewMode === 'timeline'" class="card" style="padding:0;margin-bottom:16px;">
      <ScheduleTimeline
        :employees="employees"
        :is-supervisor="authStore.isSupervisor"
        :current-year="currentYear"
        :current-month="currentMonth"
        @shift-change="onShiftChange"
      />
    </div>

    <!-- 清掃區域分配 -->
    <div class="card cleaning-card" style="margin-top: 16px; padding: 0;">

      <div class="cleaning-header" @click="cleaningPanelOpen = !cleaningPanelOpen">
        <div class="cleaning-header-left">
          <span class="cleaning-title">🧹 清掃區域分配</span>
          <span class="cleaning-subtitle">每月清掃負責人安排</span>
        </div>
        <span class="collapse-btn">{{ cleaningPanelOpen ? '▲ 收合' : '▼ 展開' }}</span>
      </div>

      <div v-if="cleaningPanelOpen" class="cleaning-body">
        <table class="cleaning-simple-table">
          <thead>
            <tr>
              <th>清掃區域</th>
              <th>負責人</th>
              <th v-if="authStore.isSupervisor" style="width:40px;"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="area in cleaningAreas" :key="area.id">
              <td>
                <input
                  v-if="authStore.isSupervisor"
                  :value="area.name"
                  class="area-name-input"
                  @blur="onAreaNameBlur(area.id, $event.target.value)"
                  @keyup.enter="$event.target.blur()"
                />
                <span v-else>{{ area.name }}</span>
              </td>
              <td>
                <select
                  v-if="authStore.isSupervisor"
                  :value="getCleaningAssignment(area.id)"
                  @change="onCleaningChange(area.id, $event.target.value)"
                  class="clean-assign-select"
                >
                  <option value="">－ 未指派</option>
                  <option v-for="emp in employees" :key="emp.id" :value="emp.id">{{ emp.name }}</option>
                </select>
                <span v-else class="assign-name">{{ getCleaningEmpName(area.id) || '－' }}</span>
              </td>
              <td v-if="authStore.isSupervisor" class="area-action-cell">
                <button class="btn-area-delete" @click="deleteCleaningArea(area.id)" title="刪除區域">✕</button>
              </td>
            </tr>
            <!-- 新增區域（主管限定） -->
            <tr v-if="authStore.isSupervisor" class="add-area-row">
              <td colspan="3">
                <div class="add-area-form">
                  <input
                    v-model="newAreaName"
                    class="area-name-input"
                    placeholder="輸入新區域名稱…"
                    @keyup.enter="addNewArea"
                  />
                  <button
                    class="btn btn-secondary btn-sm"
                    @click="addNewArea"
                    :disabled="!newAreaName.trim()"
                  >+ 新增</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 公告欄 -->
    <div class="card announce-card" style="margin-top: 16px; padding: 0;">
      <div class="announce-header" @click="announcePanelOpen = !announcePanelOpen">
        <div class="announce-header-left">
          <span class="announce-title">📢 公告欄</span>
          <span class="announce-subtitle">公司公告・重要通知</span>
        </div>
        <span class="collapse-btn">{{ announcePanelOpen ? '▲ 收合' : '▼ 展開' }}</span>
      </div>
      <div v-if="announcePanelOpen" class="announce-body">
        <textarea
          v-if="authStore.isSupervisor"
          v-model="announceText"
          class="announce-textarea"
          placeholder="輸入公告內容（例：本月注意事項、公司公告…）"
          rows="4"
        ></textarea>
        <div v-else-if="announceText.trim()" class="announce-content">{{ announceText }}</div>
        <div v-else class="announce-empty">目前無公告</div>
      </div>
    </div>

    <!-- Legend -->
    <div class="legend card no-print" style="margin-top: 16px;">
      <div class="legend-title">圖例說明</div>
      <div class="legend-items">
        <div v-for="s in shiftStore.activeShifts" :key="s.id" class="legend-item">
          <span class="badge" :style="shiftBadgeStyle(s.id)">{{ s.shortName }}</span>
          <span>{{ s.name }}{{ s.timeRange ? ' ' + s.timeRange : '' }}</span>
        </div>
        <div class="legend-item">
          <span class="badge" :style="shiftBadgeStyle('off')">休</span>
          <span>休息日</span>
        </div>
        <div class="legend-item">
          <span class="badge" :style="shiftBadgeStyle('leave')">假</span>
          <span>請假</span>
        </div>
        <div class="legend-item">
          <span class="legend-box holiday-box">🎌</span>
          <span>國定假日</span>
        </div>
        <div class="legend-item">
          <span class="legend-box weekend-box">六/日</span>
          <span>一例一休</span>
        </div>
      </div>
    </div>

    <!-- 出勤統計報表 Modal -->
    <div v-if="showAttendanceModal" class="modal-overlay" @click.self="showAttendanceModal = false">
      <div class="modal" style="max-width:680px;width:95%;">
        <div class="modal-header">
          <div class="modal-title">📊 出勤統計報表・{{ currentYear }}/{{ String(currentMonth).padStart(2,'0') }}・{{ currentDeptName }}</div>
          <button class="modal-close" @click="showAttendanceModal = false">✕</button>
        </div>

        <div style="overflow-x:auto;">
          <table class="table" style="font-size:13px;min-width:500px;">
            <thead>
              <tr>
                <th>員工</th>
                <th style="text-align:center;">上班天數</th>
                <th style="text-align:center;">假日班</th>
                <th style="text-align:center;">請假次數</th>
                <th style="text-align:center;">休假天數</th>
                <th style="text-align:center;">出勤率</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in attendanceStats" :key="row.id">
                <td>{{ row.name }}</td>
                <td style="text-align:center;"><span class="stat-num stat-work">{{ row.work }}</span></td>
                <td style="text-align:center;"><span class="stat-num stat-holiday">{{ row.holidayWork }}</span></td>
                <td style="text-align:center;"><span class="stat-num stat-leave">{{ row.leave }}</span></td>
                <td style="text-align:center;"><span class="stat-num stat-off">{{ row.off }}</span></td>
                <td style="text-align:center;">
                  <span :style="row.rate >= 90 ? 'color:#059669;font-weight:600;' : row.rate >= 70 ? 'color:#D97706;font-weight:600;' : 'color:#DC2626;font-weight:600;'">
                    {{ row.rate }}%
                  </span>
                </td>
              </tr>
              <tr v-if="attendanceStats.length === 0">
                <td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">尚無排班資料</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showAttendanceModal = false">關閉</button>
          <button class="btn btn-success" @click="handleExportAttendance">📥 匯出 Excel</button>
        </div>
      </div>
    </div>

    <!-- Toast messages -->
    <div class="toast-container">
      <div v-for="t in toasts" :key="t.id" :class="'toast toast-' + t.type">
        {{ t.message }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useAuthStore, useScheduleStore, useEmployeeStore, useHolidayStore, useCleaningAreaStore, useDepartmentStore, useSettingsStore, useShiftStore } from '../stores/index.js'
import ScheduleTimeline from '../components/ScheduleTimeline.vue'
import { validateSchedule } from '../utils/scheduleRules.js'
import { formatDate, toROCYear, WEEKDAY_NAMES, ROC_HOLIDAYS_2026, buildHolidayMap } from '../utils/holidays.js'
import { exportScheduleToExcel, exportAttendanceToExcel } from '../utils/excelExport.js'

const authStore = useAuthStore()
const scheduleStore = useScheduleStore()
const employeeStore = useEmployeeStore()
const holidayStore = useHolidayStore()
const cleaningAreaStore = useCleaningAreaStore()
const deptStore = useDepartmentStore()
const settingsStore = useSettingsStore()
const shiftStore = useShiftStore()

const now = new Date()
const currentYear = ref(now.getFullYear())
const currentMonth = ref(now.getMonth() + 1)
const currentDept = ref('')
const saving = ref(false)
const toasts = ref([])
const viewMode = ref('grid')  // 'grid' | 'timeline'
const cleaningPanelOpen = ref(true)
const announcePanelOpen = ref(true)

const announceText = computed({
  get: () => scheduleStore.announcement,
  set: (val) => scheduleStore.setAnnouncement(val)
})

// ── 清掃區域管理 ─────────────────────────────────────────
const cleaningAreas = computed(() => cleaningAreaStore.areas)
const newAreaName = ref('')

async function addNewArea() {
  if (!newAreaName.value.trim()) return
  await cleaningAreaStore.addArea(newAreaName.value)
  newAreaName.value = ''
}

async function onAreaNameBlur(id, name) {
  if (!name.trim()) return
  const area = cleaningAreas.value.find(a => a.id === id)
  if (area && area.name !== name.trim()) {
    await cleaningAreaStore.updateArea(id, name)
  }
}

async function deleteCleaningArea(id) {
  if (!window.confirm('確定刪除此清掃區域？')) return
  await cleaningAreaStore.removeArea(id)
}

function getCleaningAssignment(areaId) {
  return scheduleStore.getCleaningAssignment(areaId)
}

function onCleaningChange(areaId, empId) {
  scheduleStore.setCleaningAssignment(areaId, empId)
}

function getCleaningEmpName(areaId) {
  const empId = scheduleStore.getCleaningAssignment(areaId)
  return employees.value.find(e => e.id === empId)?.name || ''
}

// ── 排班塗抹模式 ─────────────────────────────────────────
const schedPaintMode  = ref(false)
const schedPaintShift = ref('shift1')
const schedIsPainting = ref(false)

const SCHED_PAINT_OPTIONS = computed(() => [
  ...shiftStore.activeShifts.map(s => ({ id: s.id, label: s.shortName, color: s.color, bgColor: s.bgColor })),
  { id: 'off',   label: '休', color: '#616161', bgColor: '#F5F5F5' },
  { id: 'leave', label: '假', color: '#AD1457', bgColor: '#FCE4EC' },
  { id: '',      label: '🗑 清除', color: '#C62828', bgColor: '#FFEBEE' },
])

function toggleSchedPaintMode() {
  schedPaintMode.value = !schedPaintMode.value
  if (!schedPaintMode.value) { schedPaintShift.value = 'shift1'; schedIsPainting.value = false }
}

function stopSchedPaint() { schedIsPainting.value = false }

function handleSchedGridMouse(event) {
  if (!schedPaintMode.value || !authStore.isSupervisor) return
  if (event.type === 'mousedown') schedIsPainting.value = true
  if (!schedIsPainting.value) return
  const cell = event.target.closest('[data-emp-id]')
  if (cell?.dataset.empId && cell?.dataset.dateStr) {
    scheduleStore.setShift(cell.dataset.empId, cell.dataset.dateStr, schedPaintShift.value)
  }
}

function handleSchedGridTouch(event) {
  if (!schedPaintMode.value || !authStore.isSupervisor) return
  schedIsPainting.value = true
  const touch = event.touches[0]
  const el = document.elementFromPoint(touch.clientX, touch.clientY)
  const cell = el?.closest('[data-emp-id]')
  if (cell?.dataset.empId && cell?.dataset.dateStr) {
    scheduleStore.setShift(cell.dataset.empId, cell.dataset.dateStr, schedPaintShift.value)
  }
}

const rocYear = computed(() => toROCYear(currentYear.value))
const weekNames = WEEKDAY_NAMES

const departments = computed(() =>
  deptStore.departments.map(d => ({ id: d.id, label: d.name }))
)
const currentDeptName = computed(() =>
  deptStore.departments.find(d => d.id === currentDept.value)?.name || ''
)

const employees = computed(() => employeeStore.employees)
const loading = computed(() => scheduleStore.loading || employeeStore.loading)

// Build month days
const monthDays = computed(() => {
  const days = []
  const totalDays = new Date(currentYear.value, currentMonth.value, 0).getDate()
  const todayStr = formatDate(now)

  for (let d = 1; d <= totalDays; d++) {
    const date = new Date(currentYear.value, currentMonth.value - 1, d)
    const dateStr = formatDate(date)
    const dow = date.getDay()
    const holiday = holidayStore.getHoliday(dateStr)

    days.push({
      date: d,
      dateStr,
      dayOfWeek: dow,
      isWeekend: dow === 0 || dow === 6,
      isHoliday: !!holiday,
      holidayName: holiday?.name || '',
      isToday: dateStr === todayStr
    })
  }
  return days
})

// Validation
const scheduleRules = computed(() => ({ minDutyStaff: settingsStore.minDutyStaff ?? 0 }))

const validationErrors = computed(() => {
  const { errors } = validateSchedule(scheduleStore.scheduleData, employees.value, currentYear.value, currentMonth.value, holidayStore.holidays, scheduleRules.value)
  return errors
})

const validationWarnings = computed(() => {
  const { warnings } = validateSchedule(scheduleStore.scheduleData, employees.value, currentYear.value, currentMonth.value, holidayStore.holidays, scheduleRules.value)
  return warnings
})

// Shift helpers
function getShift(empId, dateStr) {
  return scheduleStore.getShift(empId, dateStr)
}

function shiftBadgeStyle(shiftId) {
  const s = shiftStore.getShift(shiftId)
  if (!s) return ''
  return `background:${s.bgColor};color:${s.color};border-color:${s.color}33;`
}

function shiftSelectStyle(shiftId) {
  const s = shiftStore.getShift(shiftId)
  if (!s) return ''
  return `background:${s.bgColor};color:${s.color};border-color:${s.color}66;`
}

function getShiftShort(empId, dateStr) {
  const shift = scheduleStore.getShift(empId, dateStr)
  return shiftStore.getShift(shift)?.shortName || shift || ''
}

function getWorkCount(empId) {
  let count = 0
  monthDays.value.forEach(day => {
    const s = getShift(empId, day.dateStr)
    if (s && s !== 'off' && s !== 'leave') count++
  })
  return count
}

// 員工統計：上班日 / 休日 / 請假日 / 假日上班日
function getEmpStats(empId) {
  let work = 0, off = 0, leave = 0, holidayWork = 0
  monthDays.value.forEach(day => {
    const s = getShift(empId, day.dateStr)
    if (!s || s === '') return
    const isWorkShift = s !== 'off' && s !== 'leave'
    const isHolidayOrWeekend = day.isWeekend || day.isHoliday
    if (isWorkShift) {
      work++
      if (isHolidayOrWeekend) holidayWork++
    } else if (s === 'off') {
      off++
    } else if (s === 'leave') {
      leave++
    }
  })
  return { work, off, leave, holidayWork }
}

// 自動填入單一員工全月班別
function autoFillEmployee(emp) {
  const defaultShift = 'shift1'
  monthDays.value.forEach(day => {
    const existing = getShift(emp.id, day.dateStr)
    if (existing) return // 已有資料不覆蓋
    if (day.isHoliday || day.isWeekend) {
      scheduleStore.setShift(emp.id, day.dateStr, 'off')
    } else {
      scheduleStore.setShift(emp.id, day.dateStr, defaultShift)
    }
  })
  showToast(`✅ 已自動填入 ${emp.name} 全月班別`, 'success')
}

// 全員自動填入
function autoFillAll() {
  employees.value.forEach(emp => autoFillEmployee(emp))
  showToast('✅ 已自動填入全員班別', 'success')
}

// ── 複製上月排班 ─────────────────────────────────────────
const copyingLastMonth = ref(false)

function getPrevMonthYM() {
  if (currentMonth.value === 1) return { y: currentYear.value - 1, m: 12 }
  return { y: currentYear.value, m: currentMonth.value - 1 }
}

async function handleCopyLastMonth() {
  const { y, m } = getPrevMonthYM()
  const label = `${y}/${String(m).padStart(2,'0')}`
  if (!window.confirm(`確定要將 ${label} 的排班複製到本月嗎？\n已有資料的格子不會被覆蓋。`)) return
  copyingLastMonth.value = true
  try {
    const prevData = await scheduleStore.fetchScheduleRaw(y, m, currentDept.value)
    let copied = 0
    employees.value.forEach(emp => {
      monthDays.value.forEach(day => {
        if (getShift(emp.id, day.dateStr)) return
        const prevDateStr = `${y}-${String(m).padStart(2,'0')}-${String(day.date).padStart(2,'0')}`
        const prevShift = prevData[emp.id]?.[prevDateStr] || ''
        if (prevShift) { scheduleStore.setShift(emp.id, day.dateStr, prevShift); copied++ }
      })
    })
    showToast(copied > 0 ? `✅ 已複製 ${copied} 筆上月排班` : '上月無可複製的排班資料', copied > 0 ? 'success' : 'info')
  } finally {
    copyingLastMonth.value = false
  }
}

// ── 整欄快速填入 ─────────────────────────────────────────
const colFillDate = ref(null)

function toggleColFill(dateStr) {
  colFillDate.value = colFillDate.value === dateStr ? null : dateStr
}

function fillColumn(dateStr, shiftId) {
  employees.value.forEach(emp => {
    scheduleStore.setShift(emp.id, dateStr, shiftId)
  })
  colFillDate.value = null
  const label = shiftId === '' ? '清除' : shiftId
  showToast(`已填入 ${dateStr} 整欄（${label}）`, 'success')
}

// ── 出勤統計報表 ─────────────────────────────────────────
const showAttendanceModal = ref(false)

const attendanceStats = computed(() => {
  const workdayCount = monthDays.value.filter(d => !d.isWeekend && !d.isHoliday).length
  return employees.value.map(emp => {
    const { work, off, leave, holidayWork } = getEmpStats(emp.id)
    const actualWork = work - holidayWork
    const rate = workdayCount > 0 ? Math.round((actualWork / workdayCount) * 100) : 0
    return { ...emp, work, off, leave, holidayWork, rate }
  })
})

async function handleExportAttendance() {
  try {
    await exportAttendanceToExcel(
      employees.value,
      scheduleStore.scheduleData,
      currentYear.value,
      currentMonth.value,
      holidayStore.holidays,
      currentDeptName.value || settingsStore.companyName
    )
    showToast('📥 出勤報表匯出成功', 'success')
  } catch (e) {
    showToast('❌ 匯出失敗：' + e.message, 'error')
  }
}

function onShiftChange(empId, dateStr, value) {
  scheduleStore.setShift(empId, dateStr, value)

  // 週末補休自動標記（需在系統設定中開啟）
  if (settingsStore.compensatoryEnabled) {
    const date = new Date(dateStr)
    const dow = date.getDay()
    if ((dow === 6 || dow === 0) && value && value !== 'off' && value !== 'leave' && value !== '') {
      let tuesdayDate = new Date(date)
      if (dow === 6) tuesdayDate.setDate(date.getDate() + 3)
      else tuesdayDate.setDate(date.getDate() + 2)
      const tuesdayStr = formatDate(tuesdayDate)
      const currentTue = scheduleStore.getShift(empId, tuesdayStr)
      if (!currentTue || currentTue === '') {
        scheduleStore.setShift(empId, tuesdayStr, 'off')
        showToast(`已自動標記 ${tuesdayStr} (週二) 為補休`, 'info')
      }
    }
  }
}

// Navigation
function prevMonth() {
  if (currentMonth.value === 1) { currentMonth.value = 12; currentYear.value-- }
  else currentMonth.value--
  loadData()
}

function nextMonth() {
  if (currentMonth.value === 12) { currentMonth.value = 1; currentYear.value++ }
  else currentMonth.value++
  loadData()
}

function goToToday() {
  currentYear.value = now.getFullYear()
  currentMonth.value = now.getMonth() + 1
  loadData()
}

function switchDept(deptId) {
  if (deptId !== 'sales') return
  currentDept.value = deptId
  loadData()
}

async function loadData() {
  await Promise.all([
    employeeStore.fetchEmployees(currentDept.value),
    scheduleStore.fetchSchedule(currentYear.value, currentMonth.value, currentDept.value),
    holidayStore.fetchHolidays(currentYear.value),
    cleaningAreaStore.fetchAreas(),
  ])
}

async function handleSave() {
  saving.value = true
  try {
    await scheduleStore.saveSchedule(currentYear.value, currentMonth.value, currentDept.value)
    showToast('✅ 排班已儲存', 'success')
  } catch (e) {
    showToast('❌ 儲存失敗：' + e.message, 'error')
  } finally {
    saving.value = false
  }
}

function handleClearAll() {
  const confirm = window.confirm(
    `確定要清除 ${currentYear.value} 年 ${currentMonth.value} 月 所有員工的排班資料嗎？\n此操作無法復原！`
  )
  if (!confirm) return

  employees.value.forEach(emp => {
    monthDays.value.forEach(day => {
      scheduleStore.setShift(emp.id, day.dateStr, '')
    })
  })
  showToast(`🗑 已清除 ${currentMonth.value} 月全部排班`, 'warning')
}

async function handleExport() {
  try {
    await exportScheduleToExcel(
      employees.value,
      scheduleStore.scheduleData,
      currentYear.value,
      currentMonth.value,
      holidayStore.holidays,
      currentDeptName.value || settingsStore.companyName,
      cleaningAreaStore.areas,
      scheduleStore.cleaningData,
      scheduleStore.announcement,
      shiftStore.allShifts
    )
    showToast('📥 Excel 匯出成功', 'success')
  } catch (e) {
    showToast('❌ 匯出失敗：' + e.message, 'error')
  }
}

function handlePrint() {
  window.print()
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }, 3000)
}

onMounted(async () => {
  document.addEventListener('mouseup', stopSchedPaint)
  document.addEventListener('keydown', e => { if (e.key === 'Escape') colFillDate.value = null })
  await Promise.all([deptStore.fetchDepartments(), settingsStore.fetchSettings(), shiftStore.fetchShifts()])
  if (deptStore.departments.length > 0 && !currentDept.value) {
    currentDept.value = deptStore.departments[0].id
  }
  await loadData()
  await holidayStore.initHolidays(2026, ROC_HOLIDAYS_2026)
})

onUnmounted(() => {
  document.removeEventListener('mouseup', stopSchedPaint)
})
</script>

<style scoped>

.month-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}
.month-label {
  font-size: 14px;
  font-weight: 600;
  min-width: 80px;
  text-align: center;
}

.view-toggle {
  display: flex;
  background: var(--bg-input, #f3f4f6);
  border-radius: 8px;
  padding: 3px;
  gap: 2px;
}
.view-toggle-btn {
  padding: 4px 12px;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  background: transparent;
  color: var(--text-muted, #6b7280);
  transition: all 0.15s;
  white-space: nowrap;
}
.view-toggle-btn.active {
  background: #fff;
  color: #111827;
  box-shadow: 0 1px 4px rgba(0,0,0,0.12);
}

.schedule-wrapper {
  overflow: hidden;
}

.schedule-grid-container {
  overflow-x: auto;
}

.schedule-table {
  border-collapse: collapse;
  min-width: 100%;
  font-size: 12px;
}

.schedule-table th,
.schedule-table td {
  border: 1px solid var(--border);
  padding: 0;
  text-align: center;
}

.col-name {
  min-width: 80px;
  background: var(--bg-card-hover);
  position: sticky;
  left: 0;
  z-index: 10;
  padding: 8px 10px !important;
  text-align: left !important;
}

.col-shift {
  min-width: 60px;
  background: var(--bg-card-hover);
  position: sticky;
  left: 80px;
  z-index: 10;
  padding: 6px !important;
}

.col-day {
  min-width: 42px;
  width: 42px;
  vertical-align: top;
  background: var(--bg-card);
}

.col-day.is-weekend { background: rgba(234, 179, 8, 0.05); }
.col-day.is-holiday { background: rgba(239, 68, 68, 0.08); }
.col-day.is-today { background: rgba(79, 70, 229, 0.1); }

.col-stat {
  min-width: 46px;
  width: 46px;
  background: var(--bg-card-hover);
  position: sticky;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 4px !important;
  text-align: center;
}

.stat-num {
  display: block;
  font-size: 14px;
  font-weight: 700;
  text-align: center;
}
.stat-work  { color: var(--primary); }
.stat-off   { color: var(--off-text); }
.stat-leave { color: var(--leave-text); }
.stat-holiday { color: var(--shift3-text); }

.btn-quickfill {
  flex-shrink: 0;
  padding: 2px 6px;
  font-size: 10px;
  background: var(--primary-bg);
  color: var(--primary);
  border: 1px solid var(--primary-light);
  border-radius: 4px;
  cursor: pointer;
  font-family: inherit;
  font-weight: 600;
  white-space: nowrap;
  transition: all 0.15s;
}
.btn-quickfill:hover { background: var(--primary); color: white; }

.btn-quickfill-all {
  flex-shrink: 0;
  padding: 2px 7px;
  font-size: 10px;
  background: var(--primary);
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-family: inherit;
  font-weight: 600;
  white-space: nowrap;
  transition: all 0.15s;
}
.btn-quickfill-all:hover { background: var(--primary-dark); }

.day-num {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 2px 0;
}
.day-week {
  font-size: 10px;
  color: var(--text-muted);
  padding-bottom: 2px;
}
.day-sun { color: var(--holiday-red) !important; }
.day-sat { color: var(--restday-yellow) !important; }
.day-holiday-hint { font-size: 10px; }

/* ── 整欄快速填入 ─────────────────────────── */
.col-fill-trigger {
  font-size: 9px;
  line-height: 1;
  color: var(--text-muted);
  cursor: pointer;
  padding: 1px 3px;
  border-radius: 3px;
  margin-top: 2px;
  transition: all 0.1s;
  user-select: none;
}
.col-fill-trigger:hover, .col-fill-trigger.active {
  background: var(--primary);
  color: white;
}
.col-fill-popover {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0,0,0,0.18);
  padding: 6px;
  z-index: 100;
  min-width: 80px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.col-fill-title {
  font-size: 10px;
  color: var(--text-muted);
  text-align: center;
  padding: 2px 0 4px;
  border-bottom: 1px solid var(--border-light);
  margin-bottom: 2px;
}
.col-fill-opt {
  padding: 4px 8px;
  border-radius: 4px;
  border: none;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  text-align: center;
  transition: opacity 0.1s;
  white-space: nowrap;
}
.col-fill-opt:hover { opacity: 0.8; }

.employee-row { height: 44px; }

.emp-name {
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}

.cell { padding: 2px !important; }
.cell.is-weekend { background: rgba(234,179,8,0.03); }
.cell.is-holiday { background: rgba(239,68,68,0.06); }
.cell.is-today { background: rgba(79,70,229,0.08); }

.cell-edit {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
}

.shift-select {
  width: 36px;
  height: 30px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  color: var(--text-primary);
  font-size: 11px;
  text-align: center;
  cursor: pointer;
  padding: 0 2px;
  font-family: inherit;
  appearance: none;
}

.shift-select.shift-shift1 { background: var(--shift1-bg); color: var(--shift1-text); border-color: var(--shift1-border); }
.shift-select.shift-shift2 { background: var(--shift2-bg); color: var(--shift2-text); border-color: var(--shift2-border); }
.shift-select.shift-shift3 { background: var(--shift3-bg); color: var(--shift3-text); border-color: var(--shift3-border); }
.shift-select.shift-off { background: var(--off-bg); color: var(--off-text); }
.shift-select.shift-leave { background: var(--leave-bg); color: var(--leave-text); }

.cell-view {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
}
.cell-empty { color: var(--text-muted); font-size: 12px; }

/* ── 排班塗抹模式班別選擇 chip ────────────────────────── */
.sched-paint-chip {
  padding: 4px 12px;
  border-radius: 20px;
  border: 2px solid transparent;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  transition: all 0.1s;
  white-space: nowrap;
}
.sched-paint-chip.selected {
  border-color: currentColor;
  transform: scale(1.06);
  box-shadow: 0 2px 10px rgba(0,0,0,0.18);
}
.sched-chip-shift1 { background: var(--shift1-bg); color: var(--shift1-text); }
.sched-chip-shift2 { background: var(--shift2-bg); color: var(--shift2-text); }
.sched-chip-shift3 { background: var(--shift3-bg); color: var(--shift3-text); }
.sched-chip-off    { background: var(--off-bg); color: var(--off-text); }
.sched-chip-leave  { background: var(--leave-bg); color: var(--leave-text); }
.sched-chip-clear  { background: #F5F5F5; color: #757575; }
.sched-chip-clear.selected { background: #FFEBEE; color: #C62828; border-color: #C62828 !important; }

/* 清潔排班區 */
/* ── 清潔排班區 ───────────────────────────────────────── */
.cleaning-card { overflow: hidden; }

.cleaning-header {
  padding: 14px 18px;
  display: flex;
  align-items: center;
  cursor: pointer;
  user-select: none;
  transition: background 0.15s;
}
.cleaning-header:hover { background: var(--bg-card-hover); }
.cleaning-header-left { display: flex; align-items: center; gap: 12px; flex: 1; }
.cleaning-title  { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.cleaning-subtitle { font-size: 12px; color: var(--text-muted); }
.collapse-btn { font-size: 12px; color: var(--text-muted); margin-left: auto; }

/* Paint Toolbar */
.paint-toolbar {
  padding: 10px 16px;
  background: var(--bg-card-hover);
  border-bottom: 1px solid var(--border-light);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.paint-mode-btn {
  flex-shrink: 0;
  padding: 6px 16px;
  border-radius: 20px;
  border: 2px solid var(--primary);
  background: transparent;
  color: var(--primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s;
}
.paint-mode-btn.active {
  background: var(--primary);
  color: white;
  animation: paintPulse 1.8s infinite;
}
.paint-mode-btn:hover:not(.active) { background: var(--primary-bg); }

@keyframes paintPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(0,167,175,0.35); }
  50%       { box-shadow: 0 0 0 7px rgba(0,167,175,0); }
}

.paint-palette {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.paint-label { font-size: 12px; color: var(--text-muted); font-weight: 600; white-space: nowrap; }

.paint-chip {
  padding: 4px 12px;
  border-radius: 20px;
  border: 2px solid transparent;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  transition: all 0.1s;
  white-space: nowrap;
}
.paint-chip.selected {
  border-color: currentColor;
  transform: scale(1.06);
  box-shadow: 0 2px 10px rgba(0,0,0,0.18);
}
.erase-chip { background: #F5F5F5; color: #757575; }
.erase-chip.selected { background: #FFEBEE; color: #C62828; border-color: #C62828 !important; }
.paint-hint {
  font-size: 11px;
  color: var(--text-muted);
  font-style: italic;
  align-self: center;
}

/* Transitions */
.fade-slide-enter-active { transition: all 0.2s ease; }
.fade-slide-leave-active { transition: all 0.15s ease; }
.fade-slide-enter-from, .fade-slide-leave-to { opacity: 0; transform: translateX(-8px); }

/* Painting grid */
.is-painting { cursor: crosshair; user-select: none; touch-action: none; }

/* ── 清掃區域簡表 ─────────────────────────────────────── */
.cleaning-body { padding: 16px 18px 18px; }

.cleaning-simple-table {
  width: 100%;
  max-width: 480px;
  border-collapse: collapse;
  font-size: 13px;
}
.cleaning-simple-table th {
  text-align: left;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  border-bottom: 2px solid var(--border);
}
.cleaning-simple-table td {
  padding: 8px 12px;
  border-bottom: 1px solid var(--border-light);
  vertical-align: middle;
}
.cleaning-simple-table tr:last-child td { border-bottom: none; }

.area-name-input {
  width: 100%;
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 4px 6px;
  font-size: 13px;
  font-family: inherit;
  color: var(--text-primary);
  background: transparent;
  transition: border-color 0.15s, background 0.15s;
  outline: none;
}
.area-name-input:hover { border-color: var(--border); background: var(--bg-input); }
.area-name-input:focus { border-color: var(--primary); background: var(--bg-input); }

.clean-assign-select {
  height: 30px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  color: var(--text-primary);
  font-size: 12px;
  padding: 0 6px;
  font-family: inherit;
  cursor: pointer;
  min-width: 100px;
}
.clean-assign-select:focus { outline: none; border-color: var(--primary); }

.assign-name { font-size: 13px; color: var(--text-primary); }

.area-action-cell { text-align: center; }
.btn-area-delete {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 13px;
  padding: 4px 6px;
  border-radius: 4px;
  transition: all 0.15s;
}
.btn-area-delete:hover { color: #DC2626; background: rgba(239,68,68,0.1); }

.add-area-row td { padding: 10px 12px; background: var(--bg-card-hover); border-radius: 0 0 8px 8px; }
.add-area-form { display: flex; align-items: center; gap: 8px; }
.add-area-form .area-name-input { max-width: 220px; border-color: var(--border); background: var(--bg-input); }

/* ── 公告欄 ──────────────────────────────────────────────── */
.announce-card { overflow: hidden; }
.announce-header {
  padding: 14px 18px;
  display: flex;
  align-items: center;
  cursor: pointer;
  user-select: none;
  transition: background 0.15s;
}
.announce-header:hover { background: var(--bg-card-hover); }
.announce-header-left { display: flex; align-items: center; gap: 12px; flex: 1; }
.announce-title  { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.announce-subtitle { font-size: 12px; color: var(--text-muted); }

.announce-body { padding: 0 18px 18px; }
.announce-textarea {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  font-size: 13px;
  font-family: inherit;
  color: var(--text-primary);
  background: var(--bg-input);
  resize: vertical;
  line-height: 1.7;
  transition: border-color 0.2s;
  outline: none;
}
.announce-textarea:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(0,167,175,0.12); }
.announce-textarea::placeholder { color: var(--text-light); }

.announce-content {
  white-space: pre-wrap;
  font-size: 13px;
  line-height: 1.8;
  color: var(--text-primary);
  padding: 8px 0;
}
.announce-empty { font-size: 13px; color: var(--text-muted); padding: 8px 0; }

.legend {
  padding: 14px 20px;
}
.legend-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 10px;
}
.legend-items {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}
.legend-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid var(--border);
}
.holiday-box {
  background: rgba(239,68,68,0.1);
  border-color: rgba(239,68,68,0.3);
}
.weekend-box {
  background: rgba(234,179,8,0.1);
  border-color: rgba(234,179,8,0.3);
  color: var(--restday-yellow);
}
</style>
