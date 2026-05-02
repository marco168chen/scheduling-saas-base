<template>
  <div class="tl-root">

    <!-- Date navigator -->
    <div class="tl-date-nav">
      <button class="btn btn-secondary btn-sm" @click="shiftDay(-1)">‹ 上一天</button>
      <span class="tl-date-label">{{ selectedDateLabel }}</span>
      <button class="btn btn-secondary btn-sm" @click="shiftDay(1)">下一天 ›</button>
      <button class="btn btn-secondary btn-sm" @click="goToday" style="margin-left:4px;">今天</button>
      <span class="tl-range-label">{{ tlStartLabel }} – {{ tlEndLabel }}</span>
      <span class="tl-day-count">共 {{ workingCount }} 人上班</span>
    </div>

    <!-- Timeline scroll wrapper -->
    <div class="tl-scroll-outer">
      <div class="tl-scroll-inner">

        <!-- Axis header row -->
        <div class="tl-row tl-axis-row">
          <div class="tl-name-col"></div>
          <div class="tl-track tl-axis-track">
            <span
              v-for="lbl in timeAxisLabels"
              :key="lbl.pct"
              class="tl-axis-label"
              :style="{ left: lbl.pct + '%' }"
            >{{ lbl.text }}</span>
            <!-- Hour grid lines via CSS, no DOM nodes -->
          </div>
        </div>

        <!-- Employee rows -->
        <div
          v-for="emp in employees"
          :key="emp.id"
          class="tl-row tl-emp-row"
        >
          <div class="tl-name-col" :title="emp.name">{{ emp.name }}</div>
          <div class="tl-track tl-work-track">

            <!-- Shift blocks -->
            <div
              v-for="block in getBlocks(emp.id)"
              :key="block.key"
              class="tl-block"
              :style="{
                left: block.left + '%',
                width: Math.max(block.width, 1.8) + '%',
                background: block.bgColor,
                color: block.color,
                borderColor: block.color + '55',
              }"
              :title="`${emp.name}：${block.label} ${block.startStr}–${block.endStr}`"
              @click.stop="isSupervisor && openEdit(emp)"
            >
              <span class="tl-block-name">{{ block.label }}</span>
              <span class="tl-block-time">{{ block.startStr }}-{{ block.endStr }}</span>
            </div>

            <!-- Rest / Leave badge -->
            <div
              v-if="getSystemShiftLabel(emp.id)"
              class="tl-sys-badge"
              :class="getSystemShiftLabel(emp.id) === '休' ? 'tl-off' : 'tl-leave'"
            >{{ getSystemShiftLabel(emp.id) }}</div>

            <!-- Empty: supervisor click hint -->
            <div
              v-if="!getShiftId(emp.id) && isSupervisor"
              class="tl-empty-hint"
              @click="openEdit(emp)"
            >＋ 指派班別</div>

          </div>
        </div>

        <!-- Density bar row -->
        <div class="tl-row tl-density-row">
          <div class="tl-name-col tl-density-label">人力分布</div>
          <div class="tl-track tl-density-track">
            <div
              v-for="seg in densitySegments"
              :key="seg.idx"
              class="tl-density-bar"
              :style="{
                left: seg.left + '%',
                width: seg.width + '%',
                height: seg.heightPct + '%',
                opacity: seg.count === 0 ? 0 : 0.7,
              }"
              :title="`${seg.timeLabel}：${seg.count} 人`"
            ></div>
          </div>
        </div>

      </div>
    </div>

    <!-- Legend -->
    <div class="tl-legend">
      <div v-for="s in activeLegendShifts" :key="s.id" class="tl-legend-item">
        <span class="tl-legend-dot" :style="{ background: s.bgColor, borderColor: s.color + '55' }"></span>
        <span>{{ s.name }}{{ s.isSplit ? '（二段）' : '' }}</span>
      </div>
    </div>

    <!-- Edit modal (supervisor only) -->
    <div v-if="editState.open" class="modal-overlay" @click.self="closeEdit">
      <div class="modal" style="max-width:360px;">
        <div class="modal-header">
          <div class="modal-title">{{ editState.empName }}・{{ selectedDateLabel }}</div>
          <button class="modal-close" @click="closeEdit">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">班別</label>
            <select v-model="editState.shiftId" class="form-control">
              <option value="">— 清除 —</option>
              <option v-for="s in shiftOptions" :key="s.id" :value="s.id">
                {{ s.name }}{{ s.isSplit ? '（二段）' : '' }}{{ s.startTime ? ' ' + s.startTime : '' }}
              </option>
              <option value="off">休息日</option>
              <option value="leave">請假</option>
            </select>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="closeEdit">取消</button>
          <button class="btn btn-primary" @click="saveEdit">儲存</button>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useScheduleStore, useShiftStore, useSettingsStore } from '../stores/index.js'
import { formatDate } from '../utils/holidays.js'

const props = defineProps({
  employees:    { type: Array,   default: () => [] },
  isSupervisor: { type: Boolean, default: false },
  currentYear:  { type: Number,  required: true },
  currentMonth: { type: Number,  required: true },
})

const emit = defineEmits(['shift-change'])

const scheduleStore  = useScheduleStore()
const shiftStore     = useShiftStore()
const settingsStore  = useSettingsStore()

// ── 時間軸範圍（從系統設定讀取）─────────────────────────
const DENSITY_STEPS = 48  // 每 30 分鐘一格

const TL_START_MIN = computed(() => (settingsStore.timelineStartHour ?? 6) * 60)

const TL_SPAN_MIN = computed(() => {
  const startH = settingsStore.timelineStartHour ?? 6
  const endH   = settingsStore.timelineEndHour   ?? 6
  if (endH === startH) return 24 * 60  // 相同 = 完整 24 小時
  const span = endH > startH ? endH - startH : endH + 24 - startH
  return span * 60
})

const tlStartLabel = computed(() => `${String(settingsStore.timelineStartHour ?? 6).padStart(2,'0')}:00`)
const tlEndLabel = computed(() => {
  const endH = settingsStore.timelineEndHour ?? 6
  const startH = settingsStore.timelineStartHour ?? 6
  if (endH === startH) {
    // 次日同時刻
    const h = (endH + 24) % 24
    return `${String(h).padStart(2,'0')}:00（次日）`
  }
  if (endH < startH) return `${String(endH).padStart(2,'0')}:00（次日）`
  return `${String(endH).padStart(2,'0')}:00`
})

// ── 選定日期 ──────────────────────────────────────────────
const now = new Date()
const selectedYear  = ref(now.getFullYear())
const selectedMonth = ref(now.getMonth() + 1)
const selectedDay   = ref(now.getDate())

const selectedDateStr = computed(() => {
  const y = selectedYear.value
  const m = String(selectedMonth.value).padStart(2, '0')
  const d = String(selectedDay.value).padStart(2, '0')
  return `${y}-${m}-${d}`
})

const selectedDateLabel = computed(() => {
  const date = new Date(selectedYear.value, selectedMonth.value - 1, selectedDay.value)
  return date.toLocaleDateString('zh-TW', {
    month: 'long', day: 'numeric', weekday: 'short'
  })
})

function shiftDay(delta) {
  const date = new Date(selectedYear.value, selectedMonth.value - 1, selectedDay.value + delta)
  selectedYear.value  = date.getFullYear()
  selectedMonth.value = date.getMonth() + 1
  selectedDay.value   = date.getDate()
}

function goToday() {
  const t = new Date()
  selectedYear.value  = t.getFullYear()
  selectedMonth.value = t.getMonth() + 1
  selectedDay.value   = t.getDate()
}

// ── 時間換算 ──────────────────────────────────────────────
function timeStrToMin(str) {
  if (!str) return 0
  const [h, m] = str.split(':').map(Number)
  return h * 60 + m
}

function minToTimeStr(min) {
  const m = ((min % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

function timeToPercent(timeStr) {
  let min = timeStrToMin(timeStr) - TL_START_MIN.value
  if (min < 0) min += 1440
  return (min / TL_SPAN_MIN.value) * 100
}

function durationPercent(startStr, endStr) {
  let dur = timeStrToMin(endStr) - timeStrToMin(startStr)
  if (dur <= 0) dur += 1440
  return (dur / TL_SPAN_MIN.value) * 100
}

// ── 時間軸刻度標籤 ────────────────────────────────────────
const timeAxisLabels = computed(() => {
  const labels = []
  const startH  = settingsStore.timelineStartHour ?? 6
  const spanMin = TL_SPAN_MIN.value
  const spanH   = spanMin / 60
  const step    = spanH <= 12 ? 1 : 2  // 短時段每1小時一格，長時段每2小時
  for (let i = 0; i <= spanH; i += step) {
    const hour = (startH + i) % 24
    labels.push({
      pct:  (i / spanH) * 100,
      text: `${String(hour).padStart(2, '0')}:00`,
    })
  }
  return labels
})

// ── 班別查詢 ──────────────────────────────────────────────
function getShiftId(empId) {
  return scheduleStore.getShift(empId, selectedDateStr.value)
}

function getSystemShiftLabel(empId) {
  const id = getShiftId(empId)
  if (id === 'off')   return '休'
  if (id === 'leave') return '假'
  return ''
}

function getBlocks(empId) {
  const shiftId = getShiftId(empId)
  if (!shiftId || shiftId === 'off' || shiftId === 'leave') return []
  const shift = shiftStore.getShift(shiftId)
  if (!shift) return []

  if (shift.isSplit && shift.seg1Start && shift.seg1End && shift.seg2Start && shift.seg2End) {
    return [
      {
        key: 'seg1',
        label: shift.shortName,
        startStr: shift.seg1Start,
        endStr:   shift.seg1End,
        left:     timeToPercent(shift.seg1Start),
        width:    durationPercent(shift.seg1Start, shift.seg1End),
        bgColor:  shift.bgColor,
        color:    shift.color,
      },
      {
        key: 'seg2',
        label: shift.shortName,
        startStr: shift.seg2Start,
        endStr:   shift.seg2End,
        left:     timeToPercent(shift.seg2Start),
        width:    durationPercent(shift.seg2Start, shift.seg2End),
        bgColor:  shift.bgColor,
        color:    shift.color,
      },
    ]
  }

  if (shift.startTime && shift.endTime) {
    return [{
      key: 'main',
      label: shift.shortName,
      startStr: shift.startTime,
      endStr:   shift.endTime,
      left:     timeToPercent(shift.startTime),
      width:    durationPercent(shift.startTime, shift.endTime),
      bgColor:  shift.bgColor,
      color:    shift.color,
    }]
  }

  // 有排班但未設時間：顯示全幅佔位塊
  return [{
    key: 'placeholder',
    label: shift.shortName,
    startStr: '', endStr: '',
    left: 0, width: 100,
    bgColor: shift.bgColor,
    color:   shift.color,
  }]
}

// ── 上班人數 ─────────────────────────────────────────────
const workingCount = computed(() =>
  props.employees.filter(emp => {
    const id = getShiftId(emp.id)
    return id && id !== 'off' && id !== 'leave'
  }).length
)

// ── 人力密度條 ────────────────────────────────────────────
const densitySegments = computed(() => {
  const counts = new Array(DENSITY_STEPS).fill(0)
  const maxPeople = props.employees.length || 1

  props.employees.forEach(emp => {
    getBlocks(emp.id).forEach(block => {
      for (let i = 0; i < DENSITY_STEPS; i++) {
        const segLeft  = (i / DENSITY_STEPS) * 100
        const segRight = ((i + 1) / DENSITY_STEPS) * 100
        if (block.left < segRight && block.left + block.width > segLeft) {
          counts[i]++
        }
      }
    })
  })

  return counts.map((count, idx) => {
    return {
      idx,
      left:      (idx / DENSITY_STEPS) * 100,
      width:     100 / DENSITY_STEPS,
      count,
      heightPct: (count / maxPeople) * 100,
      timeLabel: minToTimeStr(TL_START_MIN.value + ((idx + 0.5) / DENSITY_STEPS) * TL_SPAN_MIN.value),
    }
  })
})

// ── 圖例 ─────────────────────────────────────────────────
const activeLegendShifts = computed(() =>
  shiftStore.activeShifts.filter(s => {
    return props.employees.some(emp => getShiftId(emp.id) === s.id)
  })
)

// ── 編輯 Modal ────────────────────────────────────────────
const editState = ref({ open: false, empId: '', empName: '', shiftId: '' })

const shiftOptions = computed(() => shiftStore.activeShifts)

function openEdit(emp) {
  if (!props.isSupervisor) return
  editState.value = {
    open:    true,
    empId:   emp.id,
    empName: emp.name,
    shiftId: getShiftId(emp.id) || '',
  }
}

function closeEdit() { editState.value.open = false }

function saveEdit() {
  emit('shift-change', editState.value.empId, selectedDateStr.value, editState.value.shiftId)
  closeEdit()
}
</script>

<style scoped>
.tl-root {
  padding: 0;
}

/* ── 日期導航 ─────────────────────────────────────────────*/
.tl-date-nav {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}
.tl-date-label {
  font-weight: 700;
  font-size: 15px;
  min-width: 140px;
  text-align: center;
}
.tl-range-label {
  font-size: 11px;
  color: var(--text-muted);
  background: var(--bg-input);
  border: 1px solid var(--border);
  padding: 2px 8px;
  border-radius: 12px;
}
.tl-day-count {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-muted);
  background: var(--bg-card);
  border: 1px solid var(--border);
  padding: 2px 10px;
  border-radius: 20px;
}

/* ── 捲動容器 ────────────────────────────────────────────*/
.tl-scroll-outer {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}
.tl-scroll-inner {
  min-width: 600px;
}

/* ── 列共用 ──────────────────────────────────────────────*/
.tl-row {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid var(--border);
}
.tl-row:last-child { border-bottom: none; }

.tl-name-col {
  flex-shrink: 0;
  width: 80px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: flex;
  align-items: center;
  border-right: 1px solid var(--border);
}

.tl-track {
  position: relative;
  flex: 1;
  min-height: 40px;
  /* CSS gradient hour lines — no DOM nodes */
  background:
    repeating-linear-gradient(
      to right,
      transparent 0,
      transparent calc(100% / 24 - 1px),
      var(--border) calc(100% / 24 - 1px),
      var(--border) calc(100% / 24)
    );
}

/* ── 時間軸標頭 ──────────────────────────────────────────*/
.tl-axis-row { background: var(--bg-input); }
.tl-axis-track { min-height: 28px; }
.tl-axis-label {
  position: absolute;
  top: 4px;
  transform: translateX(-50%);
  font-size: 10px;
  color: var(--text-muted);
  white-space: nowrap;
  pointer-events: none;
}

/* ── 員工行 ──────────────────────────────────────────────*/
.tl-emp-row { min-height: 44px; }
.tl-emp-row:hover { background: rgba(var(--primary-rgb, 99,102,241), 0.03); }
.tl-work-track { cursor: default; }

/* ── 班別色塊 ─────────────────────────────────────────────*/
.tl-block {
  position: absolute;
  top: 5px;
  bottom: 5px;
  border-radius: 6px;
  border: 1px solid transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: pointer;
  transition: filter 0.15s, box-shadow 0.15s;
  box-shadow: 0 1px 3px rgba(0,0,0,0.12);
}
.tl-block:hover {
  filter: brightness(0.92);
  box-shadow: 0 2px 8px rgba(0,0,0,0.18);
}
.tl-block-name {
  font-size: 11px;
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
}
.tl-block-time {
  font-size: 9px;
  opacity: 0.8;
  white-space: nowrap;
}

/* 色塊太窄時隱藏時間文字 */
.tl-block[style*="width: 1"] .tl-block-time,
.tl-block[style*="width: 2"] .tl-block-time,
.tl-block[style*="width: 3"] .tl-block-time { display: none; }

/* ── 休/假 badge ─────────────────────────────────────────*/
.tl-sys-badge {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 4px;
  pointer-events: none;
}
.tl-off   { background: #f5f5f5; color: #616161; }
.tl-leave { background: #fce4ec; color: #ad1457; }

/* ── 空班提示 ────────────────────────────────────────────*/
.tl-empty-hint {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  font-size: 11px;
  color: var(--text-muted);
  cursor: pointer;
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.15s;
}
.tl-emp-row:hover .tl-empty-hint { opacity: 1; }

/* ── 人力密度 ────────────────────────────────────────────*/
.tl-density-row { min-height: 36px; background: var(--bg-input); }
.tl-density-label { font-size: 10px; color: var(--text-muted); justify-content: center; }
.tl-density-track { align-items: flex-end; }
.tl-density-bar {
  position: absolute;
  bottom: 0;
  background: rgba(99, 102, 241, 0.45);
  border-radius: 2px 2px 0 0;
  transition: height 0.2s;
}

/* ── 圖例 ────────────────────────────────────────────────*/
.tl-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid var(--border);
}
.tl-legend-item {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
}
.tl-legend-dot {
  width: 12px; height: 12px;
  border-radius: 3px;
  border: 1px solid transparent;
  flex-shrink: 0;
}
</style>
