<template>
  <div>
    <!-- Page Header -->
    <div class="page-header">
      <div>
        <div class="page-title">📋 排班管理</div>
        <div class="page-subtitle">民國 {{ rocYear }} 年 {{ currentMonth }} 月・業務部</div>
      </div>
      <div class="no-print" style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
        <!-- Month Navigation -->
        <div class="month-nav">
          <button class="btn btn-secondary btn-sm" @click="prevMonth">‹</button>
          <span class="month-label">{{ currentYear }} / {{ String(currentMonth).padStart(2,'0') }}</span>
          <button class="btn btn-secondary btn-sm" @click="nextMonth">›</button>
        </div>
        <button class="btn btn-secondary btn-sm" @click="goToToday">今天</button>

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
        <span v-if="dept.id !== 'sales'" class="chip" style="margin-left: 6px; font-size: 10px;">即將推出</span>
      </button>
    </div>

    <!-- 快速標記休假 panel -->
    <div class="leave-panel card" style="margin-bottom: 16px;">
      <div class="leave-panel-header" @click="leavePanelOpen = !leavePanelOpen" style="cursor:pointer; user-select:none;">
        <span class="leave-panel-title">📅 快速標記休假</span>
        <span class="leave-panel-hint">員工可指定不想上班的日期，系統自動標記為「假」</span>
        <span style="margin-left:auto; font-size:12px; color:var(--text-muted);">{{ leavePanelOpen ? '▲ 收合' : '▼ 展開' }}</span>
      </div>

      <div v-if="leavePanelOpen" class="leave-panel-body">
        <div class="leave-form">
          <!-- 選員工（主管才看得到 employee 選擇） -->
          <div class="leave-form-group" v-if="authStore.isSupervisor">
            <label class="form-label">選擇員工</label>
            <select v-model="leaveEmpId" class="form-control" style="width:140px;">
              <option value="">-- 選擇員工 --</option>
              <option v-for="emp in employees" :key="emp.id" :value="emp.id">
                {{ emp.name }}
              </option>
            </select>
          </div>

          <!-- 日期輸入 -->
          <div class="leave-form-group">
            <label class="form-label">休假日期（可輸入多個，用逗號分隔）</label>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <input
                id="leave-date-input"
                v-model="leaveDateInput"
                type="text"
                class="form-control"
                style="width:260px;"
                :placeholder="`例：${currentYear}-${String(currentMonth).padStart(2,'0')}-10, ${currentYear}-${String(currentMonth).padStart(2,'0')}-15`"
                @keyup.enter="applyLeave"
              />
              <button
                id="apply-leave-btn"
                class="btn btn-primary btn-sm"
                @click="applyLeave"
                :disabled="!leaveDateInput.trim() || (!leaveEmpId && authStore.isSupervisor)"
              >
                ✅ 標記為休假
              </button>
              <button class="btn btn-secondary btn-sm" @click="leaveDateInput = ''">
                清除
              </button>
            </div>
            <div v-if="leaveApplyResult" class="leave-result" :class="leaveApplyResult.type">
              {{ leaveApplyResult.message }}
            </div>
          </div>
        </div>

        <!-- 本月已申請休假一覧 -->
        <div v-if="myLeaves.length > 0" class="leave-tags">
          <span class="leave-tags-label">本月已標記：</span>
          <span
            v-for="item in myLeaves"
            :key="item.dateStr"
            class="leave-tag"
            :title="item.empName"
          >
            {{ item.empName }} {{ item.dateStr.slice(5) }}
            <button class="leave-tag-del" @click="clearLeave(item.empId, item.dateStr)" title="取消">×</button>
          </span>
        </div>
      </div>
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

    <!-- 排班塗抹模式工具列 (主管限定) -->
    <div v-if="authStore.isSupervisor && !loading" class="paint-toolbar card" style="margin-bottom: 12px;">
      <button :class="['paint-mode-btn', { active: schedPaintMode }]" @click="toggleSchedPaintMode">
        {{ schedPaintMode ? '🖌 塗抹中（排班）' : '🖌 塗抹模式（排班）' }}
      </button>
      <transition name="fade-slide">
        <div v-if="schedPaintMode" class="paint-palette">
          <span class="paint-label">選班別：</span>
          <button
            v-for="opt in SCHED_PAINT_OPTIONS"
            :key="opt.id"
            :class="['sched-paint-chip', 'sched-chip-' + (opt.id || 'clear'), { selected: schedPaintShift === opt.id }]"
            @click="schedPaintShift = opt.id"
          >{{ opt.label }}</button>
          <span class="paint-hint">點擊或拖曳格子快速填入班別</span>
        </div>
      </transition>
    </div>

    <!-- Schedule Grid -->
    <div v-else-if="loading" style="display:none;"></div>
    <div v-if="!loading" class="schedule-wrapper card" style="padding: 0;">
      <div
        class="schedule-grid-container"
        :class="{ 'is-painting': schedPaintMode && authStore.isSupervisor }"
        @mousedown="handleSchedGridMouse"
        @mousemove="handleSchedGridMouse"
        @mouseleave="stopSchedPaint"
        @touchstart.passive="handleSchedGridTouch"
        @touchmove.passive="handleSchedGridTouch"
        @touchend="stopSchedPaint"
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
              >
                <div class="day-num">{{ day.date }}</div>
                <div class="day-week" :class="{ 'day-sun': day.dayOfWeek === 0, 'day-sat': day.dayOfWeek === 6 }">
                  {{ weekNames[day.dayOfWeek] }}
                </div>
                <div v-if="day.holidayName" class="day-holiday-hint" :title="day.holidayName">🎌</div>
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
                    :class="['shift-select', 'shift-' + (getShift(emp.id, day.dateStr) || 'empty')]"
                  >
                    <option value="">－</option>
                    <option value="shift1">1班</option>
                    <option value="shift2">2班</option>
                    <option v-if="day.dayOfWeek === 6 || day.isHoliday" value="shift3">3班</option>
                    <option value="off">休</option>
                    <option value="leave">假</option>
                  </select>
                </div>

                <!-- 塗抹模式 / 員工唯讀：彩色徽章 -->
                <div v-else class="cell-view">
                  <span
                    v-if="getShift(emp.id, day.dateStr)"
                    :class="'badge badge-' + getShift(emp.id, day.dateStr)"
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

    <!-- 清潔 & 電瓶胎壓排班 -->
    <div class="card cleaning-card" style="margin-top: 16px; padding: 0;">

      <!-- Section Header -->
      <div class="cleaning-header" @click="cleaningPanelOpen = !cleaningPanelOpen">
        <div class="cleaning-header-left">
          <span class="cleaning-title">🧹 清潔 & 電瓶胎壓排班</span>
          <span class="cleaning-subtitle">展廳清潔・電瓶胎壓量測人員安排</span>
        </div>
        <span class="collapse-btn">{{ cleaningPanelOpen ? '▲ 收合' : '▼ 展開' }}</span>
      </div>

      <div v-if="cleaningPanelOpen">

        <!-- Paint Mode Toolbar (主管限定) -->
        <div v-if="authStore.isSupervisor" class="paint-toolbar">
          <button :class="['paint-mode-btn', { active: paintMode }]" @click="togglePaintMode">
            {{ paintMode ? '🖌 塗抹中' : '🖌 塗抹模式' }}
          </button>

          <transition name="fade-slide">
            <div v-if="paintMode" class="paint-palette">
              <span class="paint-label">選人員：</span>
              <button
                v-for="(emp, idx) in employees"
                :key="emp.id"
                class="paint-chip"
                :class="{ selected: paintEmpId === emp.id }"
                :style="{
                  background: CHIP_COLORS[idx % CHIP_COLORS.length].bg,
                  color: CHIP_COLORS[idx % CHIP_COLORS.length].color,
                  borderColor: paintEmpId === emp.id ? CHIP_COLORS[idx % CHIP_COLORS.length].color : 'transparent'
                }"
                @click="paintEmpId = emp.id"
              >{{ emp.name }}</button>
              <button
                class="paint-chip erase-chip"
                :class="{ selected: paintEmpId === '' }"
                @click="paintEmpId = ''"
              >🗑 清除</button>
              <span class="paint-hint">點擊或拖曳格子快速填入</span>
            </div>
          </transition>
        </div>

        <!-- Cleaning Grid -->
        <div
          class="schedule-grid-container"
          :class="{ 'is-painting': paintMode && authStore.isSupervisor }"
          style="border-top: 1px solid var(--border-light);"
          @mousedown="handleGridMouse"
          @mousemove="handleGridMouse"
          @mouseleave="stopPaint"
          @touchstart.passive="handleGridTouch"
          @touchmove.passive="handleGridTouch"
          @touchend="stopPaint"
        >
          <table class="schedule-table">
            <thead>
              <tr>
                <th class="col-name col-spot">區域 / 項目</th>
                <th
                  v-for="day in monthDays"
                  :key="day.dateStr"
                  :class="['col-day', { 'is-weekend': day.isWeekend }, { 'is-holiday': day.isHoliday }, { 'is-today': day.isToday }]"
                >
                  <div class="day-num">{{ day.date }}</div>
                  <div class="day-week" :class="{ 'day-sun': day.dayOfWeek === 0, 'day-sat': day.dayOfWeek === 6 }">{{ weekNames[day.dayOfWeek] }}</div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="spot in CLEANING_SPOTS" :key="spot.id">
                <td class="col-name col-spot">
                  <span class="spot-name">{{ spot.name }}</span>
                </td>
                <td
                  v-for="day in monthDays"
                  :key="day.dateStr"
                  :data-spot-id="spot.id"
                  :data-date-str="day.dateStr"
                  :class="['col-day', 'clean-cell',
                    { 'is-weekend': day.isWeekend },
                    { 'is-holiday': day.isHoliday },
                    { 'is-today': day.isToday },
                    { 'paint-ready': paintMode && authStore.isSupervisor },
                    { 'has-person': !!getCleaningAssignment(spot.id, day.dateStr) }
                  ]"
                >
                  <!-- 主管 & 非塗抹模式：下拉 -->
                  <div v-if="authStore.isSupervisor && !paintMode" class="clean-dropdown">
                    <select
                      :value="getCleaningAssignment(spot.id, day.dateStr)"
                      @change="onCleaningChange(spot.id, day.dateStr, $event.target.value)"
                      class="clean-select"
                    >
                      <option value="">－</option>
                      <option v-for="emp in employees" :key="emp.id" :value="emp.id">{{ emp.name }}</option>
                    </select>
                  </div>
                  <!-- 塗抹模式 / 員工唯讀：彩色名牌 -->
                  <div v-else class="clean-chip-wrap">
                    <span
                      v-if="getCleaningAssignment(spot.id, day.dateStr)"
                      class="person-chip"
                      :style="{
                        background: getEmpColor(getCleaningAssignment(spot.id, day.dateStr)).bg,
                        color: getEmpColor(getCleaningAssignment(spot.id, day.dateStr)).color,
                      }"
                    >{{ getEmpShort(getCleaningAssignment(spot.id, day.dateStr)) }}</span>
                    <span v-else class="cell-dot">·</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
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
        <div class="legend-item">
          <span class="badge badge-shift1">1</span>
          <span>1班 08:30–20:00</span>
        </div>
        <div class="legend-item">
          <span class="badge badge-shift2">2</span>
          <span>2班 08:30–20:00</span>
        </div>
        <div class="legend-item">
          <span class="badge badge-shift3">3</span>
          <span>3班 週六或連假 14:00–18:00</span>
        </div>
        <div class="legend-item">
          <span class="badge badge-off">休</span>
          <span>休息日</span>
        </div>
        <div class="legend-item">
          <span class="badge badge-leave">假</span>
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
import { useAuthStore, useScheduleStore, useEmployeeStore, useHolidayStore } from '../stores/index.js'
import { SHIFT_TYPES, validateSchedule, CLEANING_SPOTS } from '../utils/scheduleRules.js'
import { formatDate, toROCYear, WEEKDAY_NAMES, ROC_HOLIDAYS_2026, buildHolidayMap } from '../utils/holidays.js'
import { exportScheduleToExcel } from '../utils/excelExport.js'

const authStore = useAuthStore()
const scheduleStore = useScheduleStore()
const employeeStore = useEmployeeStore()
const holidayStore = useHolidayStore()

const now = new Date()
const currentYear = ref(now.getFullYear())
const currentMonth = ref(now.getMonth() + 1)
const currentDept = ref('sales')
const saving = ref(false)
const toasts = ref([])
const cleaningPanelOpen = ref(true)
const announcePanelOpen = ref(true)

const announceText = computed({
  get: () => scheduleStore.announcement,
  set: (val) => scheduleStore.setAnnouncement(val)
})

// ── 塗抹模式 ─────────────────────────────────────────────
const paintMode  = ref(false)
const paintEmpId = ref('')      // '' = 清除模式
const isPainting = ref(false)

const CHIP_COLORS = [
  { bg: '#DBEAFE', color: '#1E40AF' },
  { bg: '#D1FAE5', color: '#065F46' },
  { bg: '#FEF3C7', color: '#92400E' },
  { bg: '#FCE7F3', color: '#9D174D' },
  { bg: '#EDE9FE', color: '#5B21B6' },
  { bg: '#FFEDD5', color: '#9A3412' },
  { bg: '#CFFAFE', color: '#155E75' },
  { bg: '#FEE2E2', color: '#991B1B' },
]

function getEmpColor(empId) {
  const idx = employees.value.findIndex(e => e.id === empId)
  return CHIP_COLORS[Math.max(idx, 0) % CHIP_COLORS.length]
}

function getEmpShort(empId) {
  return employees.value.find(e => e.id === empId)?.name?.slice(0, 2) || ''
}

function togglePaintMode() {
  paintMode.value = !paintMode.value
  if (!paintMode.value) { paintEmpId.value = ''; isPainting.value = false }
}

function stopPaint() { isPainting.value = false }

// 事件委派：清潔 grid 的 mousedown / mousemove
function handleGridMouse(event) {
  if (!paintMode.value || !authStore.isSupervisor) return
  if (event.type === 'mousedown') isPainting.value = true
  if (!isPainting.value) return
  const cell = event.target.closest('[data-spot-id]')
  if (cell?.dataset.spotId && cell?.dataset.dateStr) {
    scheduleStore.setCleaningAssignment(cell.dataset.spotId, cell.dataset.dateStr, paintEmpId.value)
  }
}

// 觸控支援
function handleGridTouch(event) {
  if (!paintMode.value || !authStore.isSupervisor) return
  event.preventDefault()
  isPainting.value = true
  const touch = event.touches[0]
  const el = document.elementFromPoint(touch.clientX, touch.clientY)
  const cell = el?.closest('[data-spot-id]')
  if (cell?.dataset.spotId && cell?.dataset.dateStr) {
    scheduleStore.setCleaningAssignment(cell.dataset.spotId, cell.dataset.dateStr, paintEmpId.value)
  }
}

// ── 排班塗抹模式 ─────────────────────────────────────────
const schedPaintMode  = ref(false)
const schedPaintShift = ref('shift1')
const schedIsPainting = ref(false)

const SCHED_PAINT_OPTIONS = [
  { id: 'shift1', label: '1班' },
  { id: 'shift2', label: '2班' },
  { id: 'shift3', label: '3班' },
  { id: 'off',    label: '休' },
  { id: 'leave',  label: '假' },
  { id: '',       label: '🗑 清除' },
]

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

// 快速標記休假相關
const leavePanelOpen = ref(true)
const leaveEmpId = ref('')
const leaveDateInput = ref('')
const leaveApplyResult = ref(null)

// 本月已標記休假一覽
const myLeaves = computed(() => {
  const result = []
  const prefix = `${currentYear.value}-${String(currentMonth.value).padStart(2,'0')}`
  employees.value.forEach(emp => {
    Object.keys(scheduleStore.scheduleData[emp.id] || {}).forEach(dateStr => {
      if (dateStr.startsWith(prefix) && scheduleStore.scheduleData[emp.id][dateStr] === 'leave') {
        result.push({ empId: emp.id, empName: emp.name, dateStr })
      }
    })
  })
  return result.sort((a, b) => a.dateStr.localeCompare(b.dateStr))
})

function applyLeave() {
  leaveApplyResult.value = null
  const targetEmpId = authStore.isSupervisor
    ? leaveEmpId.value
    : authStore.userProfile?.id

  if (!targetEmpId) {
    leaveApplyResult.value = { type: 'error', message: '請先選擇員工' }
    return
  }

  // 解析多個日期（逃號分隔）
  const rawDates = leaveDateInput.value.split(/[,，\s]+/).map(s => s.trim()).filter(Boolean)
  const applied = []
  const failed = []

  rawDates.forEach(dateStr => {
    // 支持 YYYY-MM-DD 格式
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      // 尚支援 MM-DD 縮寫（补充当前年月）
      if (/^\d{1,2}-\d{1,2}$/.test(dateStr)) {
        const [m, d] = dateStr.split('-')
        dateStr = `${currentYear.value}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`
      } else if (/^\d{1,2}$/.test(dateStr)) {
        // 只輸入日
        dateStr = `${currentYear.value}-${String(currentMonth.value).padStart(2,'0')}-${String(dateStr).padStart(2,'0')}`
      } else {
        failed.push(dateStr)
        return
      }
    }

    // 檢查日期是否屬於本月
    if (!dateStr.startsWith(`${currentYear.value}-${String(currentMonth.value).padStart(2,'0')}`)) {
      failed.push(`${dateStr}(非本月)`)
      return
    }

    scheduleStore.setShift(targetEmpId, dateStr, 'leave')
    applied.push(dateStr.slice(5)) // 只顯示 MM-DD
  })

  if (applied.length > 0) {
    const empName = employees.value.find(e => e.id === targetEmpId)?.name || ''
    leaveApplyResult.value = {
      type: 'success',
      message: `✅ 已將 ${empName} ${applied.join('、')} 標記為休假` +
        (failed.length ? `（無效日期：${failed.join('、')}）` : '')
    }
    leaveDateInput.value = ''
    setTimeout(() => { leaveApplyResult.value = null }, 4000)
  } else {
    leaveApplyResult.value = { type: 'error', message: `日期格式錯誤：${failed.join('、')}` }
  }
}

function clearLeave(empId, dateStr) {
  scheduleStore.setShift(empId, dateStr, '')
}
const rocYear = computed(() => toROCYear(currentYear.value))
const weekNames = WEEKDAY_NAMES

const departments = [
  { id: 'sales', label: '業務部' },
  { id: 'service', label: '服務廠' },
  { id: 'management', label: '管理部' }
]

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
const validationErrors = computed(() => {
  const { errors } = validateSchedule(scheduleStore.scheduleData, employees.value, currentYear.value, currentMonth.value, holidayStore.holidays)
  return errors
})

const validationWarnings = computed(() => {
  const { warnings } = validateSchedule(scheduleStore.scheduleData, employees.value, currentYear.value, currentMonth.value, holidayStore.holidays)
  return warnings
})

// Shift helpers
function getShift(empId, dateStr) {
  return scheduleStore.getShift(empId, dateStr)
}

function getShiftShort(empId, dateStr) {
  const shift = scheduleStore.getShift(empId, dateStr)
  return SHIFT_TYPES[shift]?.shortName || ''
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

function onShiftChange(empId, dateStr, value) {
  scheduleStore.setShift(empId, dateStr, value)

  // Auto: if weekend shift -> mark Tuesday as off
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
    holidayStore.fetchHolidays(currentYear.value)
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

function handleExport() {
  exportScheduleToExcel(
    employees.value,
    scheduleStore.scheduleData,
    currentYear.value,
    currentMonth.value,
    holidayStore.holidays,
    '業務部',
    scheduleStore.cleaningData,
    scheduleStore.announcement
  )
  showToast('📥 Excel 匯出成功', 'success')
}

function handlePrint() {
  window.print()
}

function getCleaningAssignment(spotId, dateStr) {
  return scheduleStore.getCleaningAssignment(spotId, dateStr)
}

function onCleaningChange(spotId, dateStr, empId) {
  scheduleStore.setCleaningAssignment(spotId, dateStr, empId)
}

function getCleaningEmpName(spotId, dateStr) {
  const empId = scheduleStore.getCleaningAssignment(spotId, dateStr)
  return employees.value.find(e => e.id === empId)?.name || ''
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }, 3000)
}

onMounted(async () => {
  document.addEventListener('mouseup', stopPaint)
  document.addEventListener('mouseup', stopSchedPaint)
  await loadData()
  await holidayStore.initHolidays(2026, ROC_HOLIDAYS_2026)
})

onUnmounted(() => {
  document.removeEventListener('mouseup', stopPaint)
  document.removeEventListener('mouseup', stopSchedPaint)
})
</script>

<style scoped>
/* ── 休假快速標記面板 ─────────────────────────── */
.leave-panel { padding: 14px 18px; }

.leave-panel-header {
  display: flex;
  align-items: center;
  gap: 10px;
}
.leave-panel-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}
.leave-panel-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.leave-panel-body { margin-top: 14px; }

.leave-form { display: flex; gap: 20px; flex-wrap: wrap; align-items: flex-end; }
.leave-form-group { display: flex; flex-direction: column; gap: 5px; }

.leave-result {
  margin-top: 8px;
  font-size: 12px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid;
}
.leave-result.success { background: var(--success-bg); color: #2E7D32; border-color: #C8E6C9; }
.leave-result.error   { background: var(--danger-bg); color: var(--danger); border-color: #FFCDD2; }

.leave-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border-light);
}
.leave-tags-label { font-size: 12px; color: var(--text-muted); font-weight: 600; }
.leave-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  background: var(--leave-bg);
  color: var(--leave-text);
  border: 1px solid var(--leave-border);
  border-radius: 20px;
  font-size: 12px;
  font-weight: 500;
}
.leave-tag-del {
  background: none;
  border: none;
  color: var(--leave-text);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
  opacity: 0.7;
}
.leave-tag-del:hover { opacity: 1; }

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
.is-painting .clean-cell { cursor: crosshair; }

/* Clean cells */
.clean-cell {
  padding: 2px !important;
  height: 38px;
  position: relative;
}
.paint-ready:hover { background: rgba(0,167,175,0.1) !important; }
.paint-ready.has-person:hover { filter: brightness(0.92); }

.clean-dropdown, .clean-chip-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  width: 100%;
}
.clean-select {
  width: 50px;
  height: 28px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  color: var(--text-primary);
  font-size: 10px;
  text-align: center;
  cursor: pointer;
  padding: 0 2px;
  font-family: inherit;
  appearance: none;
  transition: border-color 0.15s;
}
.clean-select:hover { border-color: var(--primary-light); }

.person-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  min-width: 28px;
  transition: transform 0.1s;
}
.paint-ready .person-chip:hover { transform: scale(1.1); }
.cell-dot { color: var(--border); font-size: 18px; line-height: 1; }

.col-spot {
  min-width: 110px !important;
  font-size: 11px !important;
  white-space: nowrap;
}
.spot-name { font-size: 11px; font-weight: 500; }

.work-count {
  font-size: 13px;
  font-weight: 700;
  color: var(--primary-light);
}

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
