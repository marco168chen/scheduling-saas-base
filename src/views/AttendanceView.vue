<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">🕐 考勤紀錄</div>
        <div class="page-subtitle">{{ currentDeptName }} — {{ year }} 年 {{ month }} 月</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <select v-model.number="year" class="form-control" style="width:90px;">
          <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}</option>
        </select>
        <select v-model.number="month" class="form-control" style="width:72px;">
          <option v-for="m in 12" :key="m" :value="m">{{ m }} 月</option>
        </select>
        <button class="btn btn-primary" @click="loadData" :disabled="loading">
          <span v-if="loading" class="spinner" style="width:12px;height:12px;margin-right:4px;"></span>
          {{ loading ? '載入中...' : '載入' }}
        </button>
      </div>
    </div>

    <!-- Department tabs -->
    <div v-if="deptStore.departments.length > 1" class="tabs" style="margin-bottom:16px;">
      <button
        v-for="d in deptStore.departments" :key="d.id"
        :class="['tab', { active: currentDept === d.id }]"
        @click="switchDept(d.id)"
      >{{ d.name }}</button>
    </div>

    <!-- Legend -->
    <div style="display:flex;gap:12px;margin-bottom:12px;flex-wrap:wrap;font-size:12px;align-items:center;">
      <span><span class="att-chip chip-present" style="padding:2px 8px;">09:00</span> 上班</span>
      <span><span class="att-chip chip-out"     style="padding:2px 8px;">18:00</span> 下班</span>
      <span><span class="att-chip chip-manual"  style="padding:2px 8px;">09:00</span> 補打卡</span>
      <span><span class="att-chip chip-split"   style="padding:2px 8px;">二段</span> 二段班</span>
      <span><span class="att-chip chip-empty"   style="padding:2px 8px;"> — </span> 無紀錄</span>
    </div>

    <!-- Empty state -->
    <div v-if="!loaded" class="card" style="text-align:center;color:var(--text-muted);padding:60px;">
      選擇月份後點擊「載入」
    </div>

    <template v-else>
      <div class="att-table-wrapper">
        <table class="att-table">
          <thead>
            <tr>
              <th class="att-name-col sticky-col">姓名</th>
              <th
                v-for="d in daysInMonth" :key="d"
                class="att-day-col"
                :class="{ 'day-weekend': isWeekend(d), 'day-today': isToday(d) }"
              >
                <div>{{ d }}</div>
                <div style="font-size:9px;color:var(--text-muted);">{{ getDowLabel(d) }}</div>
              </th>
              <th class="att-stat-col">出勤</th>
              <th class="att-stat-col">時數</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="emp in employees" :key="emp.id">
              <td class="att-name-col sticky-col">
                <div style="display:flex;align-items:center;gap:6px;">
                  <div class="user-avatar" style="width:24px;height:24px;font-size:10px;flex-shrink:0;">
                    {{ emp.name?.charAt(0) }}
                  </div>
                  <span style="font-size:13px;font-weight:500;">{{ emp.name }}</span>
                </div>
              </td>
              <td
                v-for="d in daysInMonth" :key="d"
                class="att-day-col"
                :class="{ 'day-weekend': isWeekend(d), 'day-today': isToday(d) }"
                @click="openDetail(emp, d)"
                style="cursor:pointer;"
              >
                <CellContent :record="getCellRecord(emp, d)" />
              </td>
              <td class="att-stat-col" style="font-weight:600;color:var(--primary);">
                {{ getEmpStats(emp).days }}
              </td>
              <td class="att-stat-col" style="color:var(--text-muted);font-size:12px;">
                {{ getEmpStats(emp).hours }}h
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Detail / Manual Entry Modal -->
    <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
      <div class="modal" style="max-width:420px;">
        <div class="modal-header">
          <div class="modal-title">
            {{ modalEmp?.name }} — {{ year }}/{{ String(month).padStart(2,'0') }}/{{ String(modalDay).padStart(2,'0') }}
          </div>
          <button class="modal-close" @click="showModal = false">✕</button>
        </div>

        <!-- 現有紀錄 -->
        <div v-if="modalRecord" class="existing-record">
          <div class="existing-label">現有紀錄</div>

          <!-- 新格式：seg1 / seg2 -->
          <template v-if="isNewFormat(modalRecord)">
            <div class="existing-segs">
              <div v-if="modalRecord.seg1" class="existing-seg-row">
                <span class="seg-badge">第一段</span>
                <span>{{ fmtDisplay(modalRecord.seg1.clockIn) }}</span>
                <span class="seg-arrow">→</span>
                <span>{{ fmtDisplay(modalRecord.seg1.clockOut) }}</span>
                <span v-if="modalRecord.seg1.minutes != null" class="seg-mins">{{ modalRecord.seg1.minutes }}m</span>
              </div>
              <div v-if="modalRecord.seg2" class="existing-seg-row">
                <span class="seg-badge seg-badge-2">第二段</span>
                <span>{{ fmtDisplay(modalRecord.seg2.clockIn) }}</span>
                <span class="seg-arrow">→</span>
                <span>{{ fmtDisplay(modalRecord.seg2.clockOut) }}</span>
                <span v-if="modalRecord.seg2.minutes != null" class="seg-mins">{{ modalRecord.seg2.minutes }}m</span>
              </div>
              <div v-if="modalRecord.totalMinutes > 0" class="existing-total">
                合計 {{ Math.floor(modalRecord.totalMinutes / 60) }}h {{ modalRecord.totalMinutes % 60 }}m
              </div>
            </div>
          </template>

          <!-- 舊格式：clockIn / clockOut -->
          <template v-else>
            <div style="display:flex;gap:16px;font-size:14px;">
              <span>🟢 上班：<strong>{{ fmtDisplay(modalRecord.clockIn) || modalRecord.clockInManual || '—' }}</strong></span>
              <span>🟡 下班：<strong>{{ fmtDisplay(modalRecord.clockOut) || modalRecord.clockOutManual || '—' }}</strong></span>
            </div>
            <div v-if="oldModalMinutes > 0" style="font-size:12px;color:var(--text-muted);margin-top:4px;">
              計薪：{{ Math.floor(oldModalMinutes / 60) }}h {{ oldModalMinutes % 60 }}m
            </div>
          </template>

          <div v-if="modalRecord.status && modalRecord.status !== 'done'" class="in-progress-warn">
            ⚠️ 此班別尚未完成（{{ getStatusLabel(modalRecord.status) }}），存檔將覆寫為「完成」
          </div>
        </div>

        <!-- 補打卡表單 -->
        <div class="form-section-label">補打卡 / 修改</div>

        <!-- 班別選擇 -->
        <div class="form-group" style="display:flex;align-items:center;gap:10px;">
          <label class="form-label" style="margin:0;width:60px;">班別</label>
          <div class="shift-toggle">
            <button :class="['shift-btn', { active: modalShiftType === 'single' }]" @click="modalShiftType = 'single'">單班</button>
            <button :class="['shift-btn', { active: modalShiftType === 'split'  }]" @click="modalShiftType = 'split'">二段班</button>
          </div>
        </div>

        <!-- 第一段 -->
        <div class="seg-form-header">
          {{ modalShiftType === 'split' ? '第一段' : '打卡時間' }}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="form-group">
            <label class="form-label">上班時間</label>
            <input v-model="manualIn1" type="time" class="form-control" />
          </div>
          <div class="form-group">
            <label class="form-label">下班時間</label>
            <input v-model="manualOut1" type="time" class="form-control" />
          </div>
        </div>

        <!-- 第二段（二段班才顯示）-->
        <template v-if="modalShiftType === 'split'">
          <div class="seg-form-header">第二段</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="form-group">
              <label class="form-label">上班時間</label>
              <input v-model="manualIn2" type="time" class="form-control" />
            </div>
            <div class="form-group">
              <label class="form-label">下班時間</label>
              <input v-model="manualOut2" type="time" class="form-control" />
            </div>
          </div>
        </template>

        <!-- 備註（單班保留休息分鐘）-->
        <div v-if="modalShiftType === 'single'" class="form-group">
          <label class="form-label">休息（分鐘）</label>
          <input v-model.number="manualBreak" type="number" min="0" max="240" class="form-control" style="max-width:100px;" />
        </div>
        <div class="form-group">
          <label class="form-label">備註</label>
          <input v-model="manualNote" type="text" class="form-control" placeholder="選填" />
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showModal = false">取消</button>
          <button class="btn btn-primary" @click="handleManualSave" :disabled="saving">
            <span v-if="saving" class="spinner" style="width:12px;height:12px;"></span>
            <span v-else>儲存</span>
          </button>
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
import { ref, computed, defineComponent, h, onMounted } from 'vue'
import { useEmployeeStore, useDepartmentStore, useAttendanceStore } from '../stores/index.js'
import { useSplitShiftStore } from '../stores/splitShift.js'

const employeeStore   = useEmployeeStore()
const deptStore       = useDepartmentStore()
const attendanceStore = useAttendanceStore()
const splitShiftStore = useSplitShiftStore()

// ── 內嵌 Cell 元件：根據紀錄格式渲染格子內容 ─────────────
const CellContent = defineComponent({
  props: { record: Object },
  setup(props) {
    return () => {
      const r = props.record
      if (!r) return h('span', { class: 'att-chip chip-empty' }, '—')

      // 新格式（含 seg1/seg2）
      if (r.seg1) {
        const seg1In  = fmtTime(r.seg1?.clockIn)
        const seg1Out = fmtTime(r.seg1?.clockOut)
        const seg2In  = fmtTime(r.seg2?.clockIn)
        const seg2Out = fmtTime(r.seg2?.clockOut)
        const isManual = !!r.manualEntry

        if (r.shiftType === 'split') {
          return h('div', { class: 'att-cell-stack' }, [
            seg1In  && h('span', { class: `att-chip ${isManual ? 'chip-manual' : 'chip-present'}` }, seg1In),
            seg1Out && h('span', { class: `att-chip ${isManual ? 'chip-manual' : 'chip-out'}` }, seg1Out),
            (seg2In || r.seg2) && h('div', { class: 'cell-split-divider' }),
            seg2In  && h('span', { class: `att-chip ${isManual ? 'chip-manual' : 'chip-present'}` }, seg2In),
            seg2Out && h('span', { class: `att-chip ${isManual ? 'chip-manual' : 'chip-out'}` }, seg2Out),
            !seg1Out && h('span', { class: 'att-chip chip-split' }, '進行中'),
          ].filter(Boolean))
        }
        // 新格式單班
        return h('div', { class: 'att-cell-stack' }, [
          seg1In  && h('span', { class: `att-chip ${isManual ? 'chip-manual' : 'chip-present'}` }, seg1In),
          seg1Out && h('span', { class: `att-chip ${isManual ? 'chip-manual' : 'chip-out'}` }, seg1Out),
        ].filter(Boolean))
      }

      // 舊格式（clockIn / clockOut）
      const ci = fmtTs(r.clockIn) || r.clockInManual
      const co = fmtTs(r.clockOut) || r.clockOutManual
      if (!ci) return h('span', { class: 'att-chip chip-empty' }, '—')
      return h('div', { class: 'att-cell-stack' }, [
        h('span', { class: `att-chip ${r.clockIn ? 'chip-present' : 'chip-manual'}` }, ci),
        co && h('span', { class: `att-chip ${r.clockOut ? 'chip-out' : 'chip-manual'}` }, co),
      ].filter(Boolean))
    }
  }
})

// ── 狀態 ─────────────────────────────────────────────────
const now = new Date()
const year = ref(now.getFullYear())
const month = ref(now.getMonth() + 1)
const yearOptions = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]
const currentDept = ref('')
const loading = ref(false)
const loaded = ref(false)
const rawAttendance = ref({})   // { [uid]: { [shiftDate]: record } }
const toasts = ref([])

const currentDeptName = computed(() =>
  deptStore.departments.find(d => d.id === currentDept.value)?.name || ''
)
const employees = computed(() => employeeStore.employees)

const daysInMonth = computed(() => {
  const count = new Date(year.value, month.value, 0).getDate()
  return Array.from({ length: count }, (_, i) => i + 1)
})

// ── 資料索引：uid → { name, dates } ──────────────────────
// 同時相容新格式（empName 在 record 內）與舊格式
const attendanceByUid = computed(() => rawAttendance.value)

// 以 empName 快速反查 uid（舊格式相容）
const nameToUid = computed(() => {
  const m = {}
  Object.entries(rawAttendance.value).forEach(([uid, dates]) => {
    const sample = Object.values(dates).find(r => r.empName)
    if (sample?.empName) m[sample.empName] = uid
  })
  return m
})

// ── 日期格式工具 ──────────────────────────────────────────
function getDateStr(day) {
  return `${year.value}-${String(month.value).padStart(2,'0')}-${String(day).padStart(2,'0')}`
}
function isWeekend(day) {
  const dow = new Date(year.value, month.value - 1, day).getDay()
  return dow === 0 || dow === 6
}
function isToday(day) {
  return new Date().toLocaleDateString('sv', { timeZone: 'Asia/Taipei' }) === getDateStr(day)
}
function getDowLabel(day) {
  return ['日','一','二','三','四','五','六'][new Date(year.value, month.value - 1, day).getDay()]
}

// ── 格式化時間 ────────────────────────────────────────────
function fmtTs(ts) { return attendanceStore.formatTs(ts) }

function fmtTime(ts) {
  if (!ts) return null
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  if (isNaN(d)) return null
  return d.toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false })
}

function fmtDisplay(ts) {
  if (!ts) return '—'
  return fmtTime(ts) || '—'
}

function getStatusLabel(status) { return splitShiftStore.getStatusLabel(status) }

// ── 判斷紀錄格式 ──────────────────────────────────────────
function isNewFormat(record) { return !!(record?.sessionId || record?.seg1) }

// ── 取得格子資料 ──────────────────────────────────────────
function getCellRecord(emp, day) {
  const dateStr = getDateStr(day)
  // 先以員工 id 查（Firestore uid = emp.id 如果有建帳號）
  const byId = attendanceByUid.value[emp.id]?.[dateStr]
  if (byId) return byId
  // 再以 empName 查（補打卡、Demo mode）
  const uid = nameToUid.value[emp.name]
  if (uid && uid !== emp.id) return attendanceByUid.value[uid]?.[dateStr] || null
  return null
}

// ── 統計 ──────────────────────────────────────────────────
function getEmpStats(emp) {
  let days = 0, totalMinutes = 0

  // 收集所有以此員工為 key 的紀錄
  const uids = new Set()
  if (attendanceByUid.value[emp.id]) uids.add(emp.id)
  const uid2 = nameToUid.value[emp.name]
  if (uid2) uids.add(uid2)

  uids.forEach(uid => {
    Object.values(attendanceByUid.value[uid] ?? {}).forEach(r => {
      if (isNewFormat(r)) {
        if (r.seg1?.clockIn) { days++; totalMinutes += r.totalMinutes ?? 0 }
      } else {
        const ci = r.clockIn || r.clockInManual
        if (ci) {
          days++
          totalMinutes += attendanceStore.calcPaidMinutes(r.clockIn, r.clockOut, r.breakMinutes)
        }
      }
    })
  })

  return { days, hours: Math.round(totalMinutes / 6) / 10 }
}

// ── 切換部門 ──────────────────────────────────────────────
async function switchDept(deptId) {
  currentDept.value = deptId
  loaded.value = false
  rawAttendance.value = {}
}

// ── 載入資料 ──────────────────────────────────────────────
async function loadData() {
  loading.value = true
  try {
    await employeeStore.fetchEmployees(currentDept.value)
    // 同時讀新格式（splitShift）和舊格式（attendance），合併
    const [newData, oldData] = await Promise.all([
      splitShiftStore.fetchMonthlyAttendance(currentDept.value, year.value, month.value),
      attendanceStore.fetchMonthlyAttendance(currentDept.value, year.value, month.value),
    ])
    // 新格式優先：若同 uid + date 同時存在，新格式覆蓋舊格式
    const merged = {}
    const allUids = new Set([...Object.keys(oldData), ...Object.keys(newData)])
    allUids.forEach(uid => {
      merged[uid] = { ...(oldData[uid] ?? {}), ...(newData[uid] ?? {}) }
    })
    rawAttendance.value = merged
    loaded.value = true
  } catch (e) {
    showToast('❌ 載入失敗：' + e.message, 'error')
  } finally {
    loading.value = false
  }
}

// ── Modal 狀態 ────────────────────────────────────────────
const showModal     = ref(false)
const modalEmp      = ref(null)
const modalDay      = ref(null)
const modalShiftType = ref('single')
const manualIn1     = ref('')
const manualOut1    = ref('')
const manualIn2     = ref('')
const manualOut2    = ref('')
const manualBreak   = ref(60)
const manualNote    = ref('')
const saving        = ref(false)

const modalRecord = computed(() => {
  if (!modalEmp.value || !modalDay.value) return null
  return getCellRecord(modalEmp.value, modalDay.value)
})

// 舊格式的計薪分鐘（Modal 顯示用）
const oldModalMinutes = computed(() => {
  const r = modalRecord.value
  if (!r || isNewFormat(r)) return 0
  return attendanceStore.calcPaidMinutes(r.clockIn, r.clockOut, r.breakMinutes)
})

function openDetail(emp, day) {
  modalEmp.value = emp
  modalDay.value = day
  const r = getCellRecord(emp, day)

  if (r && isNewFormat(r)) {
    // 新格式：預填 seg1/seg2
    modalShiftType.value = r.shiftType ?? 'single'
    manualIn1.value  = fmtTime(r.seg1?.clockIn)  ?? ''
    manualOut1.value = fmtTime(r.seg1?.clockOut) ?? ''
    manualIn2.value  = fmtTime(r.seg2?.clockIn)  ?? ''
    manualOut2.value = fmtTime(r.seg2?.clockOut) ?? ''
    manualBreak.value = 60
  } else if (r) {
    // 舊格式
    modalShiftType.value = 'single'
    manualIn1.value  = r.clockInManual  || fmtTs(r.clockIn)  || ''
    manualOut1.value = r.clockOutManual || fmtTs(r.clockOut) || ''
    manualIn2.value  = ''
    manualOut2.value = ''
    manualBreak.value = r.breakMinutes ?? 60
  } else {
    modalShiftType.value = 'single'
    manualIn1.value = manualOut1.value = manualIn2.value = manualOut2.value = ''
    manualBreak.value = 60
  }
  manualNote.value = r?.note || ''
  showModal.value = true
}

// ── 補打卡儲存 ────────────────────────────────────────────
async function handleManualSave() {
  if (!modalEmp.value || !modalDay.value) return
  saving.value = true
  try {
    const dateStr = getDateStr(modalDay.value)
    // 取 uid（優先用已有紀錄的 uid，其次用 emp.id，最後 fallback）
    const existingUid = nameToUid.value[modalEmp.value.name] || modalEmp.value.id || `manual_${modalEmp.value.name}`

    const segments = modalShiftType.value === 'split'
      ? [
          { clockIn: manualIn1.value, clockOut: manualOut1.value },
          { clockIn: manualIn2.value, clockOut: manualOut2.value },
        ].filter(s => s.clockIn)
      : [{ clockIn: manualIn1.value, clockOut: manualOut1.value }].filter(s => s.clockIn)

    if (segments.length === 0) {
      showToast('❌ 請至少填入上班時間', 'error')
      return
    }

    await splitShiftStore.manualEntry({
      uid: existingUid,
      empName: modalEmp.value.name,
      department: currentDept.value,
      shiftDate: dateStr,
      shiftType: modalShiftType.value,
      segments,
      note: manualNote.value,
    })

    // 重新載入
    await loadData()
    showModal.value = false
    showToast('✅ 考勤已更新', 'success')
  } catch (e) {
    showToast('❌ 儲存失敗：' + e.message, 'error')
  } finally {
    saving.value = false
  }
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3000)
}

onMounted(async () => {
  await deptStore.fetchDepartments()
  if (deptStore.departments.length > 0) {
    currentDept.value = deptStore.departments[0].id
  }
})
</script>

<style scoped>
.att-table-wrapper {
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 12px;
}

.att-table {
  border-collapse: separate;
  border-spacing: 0;
  min-width: max-content;
  width: 100%;
}

.att-table th, .att-table td {
  padding: 6px 4px;
  border-bottom: 1px solid var(--border);
  border-right: 1px solid var(--border);
  white-space: nowrap;
}

.att-table thead th {
  background: var(--bg);
  font-size: 11px;
  font-weight: 600;
  text-align: center;
  color: var(--text-secondary);
  position: sticky;
  top: 0;
  z-index: 2;
}

.att-table tbody tr:hover td { background: rgba(99,102,241,0.04); }
.att-table tbody tr:last-child td { border-bottom: none; }

.att-name-col { min-width: 110px; padding: 8px 10px !important; }
.sticky-col {
  position: sticky; left: 0; z-index: 3;
  background: var(--bg-card);
  border-right: 2px solid var(--border) !important;
}
.att-table thead .sticky-col { z-index: 4; }

.att-day-col { min-width: 68px; max-width: 84px; text-align: center; font-size: 11px; }
.att-stat-col { min-width: 44px; text-align: center; font-size: 13px; background: var(--bg); }

.att-cell-stack { display: flex; flex-direction: column; gap: 2px; align-items: center; }
.cell-split-divider { width: 100%; height: 1px; background: var(--border); margin: 2px 0; }

.day-weekend { background: rgba(245,158,11,0.06); }
.day-today { background: rgba(99,102,241,0.08) !important; }

/* Chips */
.att-chip {
  display: inline-block; padding: 2px 5px; border-radius: 4px;
  font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums;
}
.chip-present { background: rgba(16,185,129,0.15); color: #10B981; }
.chip-manual  { background: rgba(99,102,241,0.15); color: #818cf8; }
.chip-out     { background: rgba(245,158,11,0.15);  color: #F59E0B; }
.chip-split   { background: rgba(168,85,247,0.15);  color: #a855f7; }
.chip-empty   { background: transparent; color: var(--text-muted); font-weight: 400; }

/* Modal: existing record */
.existing-record {
  background: var(--bg);
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 16px;
  border: 1px solid var(--border);
}
.existing-label {
  font-size: 11px; font-weight: 700; color: var(--text-muted);
  text-transform: uppercase; letter-spacing: 0.07em; margin-bottom: 8px;
}
.existing-segs { display: flex; flex-direction: column; gap: 6px; }
.existing-seg-row {
  display: flex; align-items: center; gap: 8px;
  font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums;
}
.seg-badge {
  font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 4px;
  background: rgba(16,185,129,0.15); color: #10B981; flex-shrink: 0;
}
.seg-badge-2 { background: rgba(99,102,241,0.15); color: #6366f1; }
.seg-arrow { color: var(--text-muted); }
.seg-mins { font-size: 11px; color: var(--text-muted); }
.existing-total {
  font-size: 12px; color: var(--text-muted);
  border-top: 1px solid var(--border); margin-top: 4px; padding-top: 6px;
}
.in-progress-warn {
  font-size: 12px; color: #d97706; margin-top: 6px;
  background: rgba(245,158,11,0.08); border-radius: 6px; padding: 6px 8px;
}

/* Modal: form */
.form-section-label {
  font-size: 13px; font-weight: 600; color: var(--text-secondary);
  margin-bottom: 10px;
}
.seg-form-header {
  font-size: 11px; font-weight: 700; color: var(--text-muted);
  text-transform: uppercase; letter-spacing: 0.07em;
  margin: 4px 0 8px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--border);
}
.shift-toggle {
  display: flex; gap: 4px; background: #e5e7eb; border-radius: 8px; padding: 3px;
}
.shift-btn {
  padding: 5px 16px; border: none; border-radius: 6px;
  font-size: 13px; font-weight: 600; cursor: pointer;
  background: transparent; color: #6b7280; transition: all 0.15s;
}
.shift-btn.active {
  background: #fff; color: #111827;
  box-shadow: 0 1px 4px rgba(0,0,0,0.12);
}
</style>
