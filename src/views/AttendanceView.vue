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
          <span>{{ loading ? '載入中...' : '載入' }}</span>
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
    <div style="display:flex;gap:12px;margin-bottom:12px;flex-wrap:wrap;font-size:12px;">
      <span><span class="att-chip chip-present" style="padding:2px 8px;">09:00</span> 上班</span>
      <span><span class="att-chip chip-out" style="padding:2px 8px;">18:00</span> 下班</span>
      <span><span class="att-chip chip-manual" style="padding:2px 8px;">09:00</span> 補打卡</span>
      <span><span class="att-chip chip-empty" style="padding:2px 8px;"> — </span> 無紀錄</span>
    </div>

    <!-- Grid Table -->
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
                :class="{
                  'day-weekend': isWeekend(d),
                  'day-today': isToday(d),
                }"
              >
                <div>{{ d }}</div>
                <div style="font-size:9px;color:var(--text-muted);">{{ getDowLabel(d) }}</div>
              </th>
              <th class="att-stat-col">上班</th>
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
                :class="{
                  'day-weekend': isWeekend(d),
                  'day-today': isToday(d),
                }"
                @click="openDetail(emp, d)"
                style="cursor:pointer;"
              >
                <template v-if="getCellRecord(emp.name, d)">
                  <div class="att-cell-stack" :title="getCellTooltip(emp.name, d)">
                    <span class="att-chip" :class="getCellRecord(emp.name, d).clockIn ? 'chip-present' : 'chip-manual'">
                      {{ getCellIn(emp.name, d) }}
                    </span>
                    <span v-if="getCellOut(emp.name, d)" class="att-chip"
                      :class="getCellRecord(emp.name, d).clockOut ? 'chip-out' : 'chip-manual'">
                      {{ getCellOut(emp.name, d) }}
                    </span>
                  </div>
                </template>
                <span v-else class="att-chip chip-empty">—</span>
              </td>
              <td class="att-stat-col" style="font-weight:600;color:var(--primary);">
                {{ getEmpStats(emp.name).days }}
              </td>
              <td class="att-stat-col" style="color:var(--text-muted);font-size:12px;">
                {{ getEmpStats(emp.name).hours }}h
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Detail / Manual Entry Modal -->
    <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
      <div class="modal" style="max-width:380px;">
        <div class="modal-header">
          <div class="modal-title">
            {{ modalEmp?.name }} — {{ year }}/{{ String(month).padStart(2,'0') }}/{{ String(modalDay).padStart(2,'0') }}
          </div>
          <button class="modal-close" @click="showModal = false">✕</button>
        </div>

        <!-- Existing record display -->
        <div v-if="modalRecord && (modalRecord.clockIn || modalRecord.clockInManual)" class="form-group" style="background:var(--bg);border-radius:8px;padding:12px;margin-bottom:12px;">
          <div style="font-size:13px;color:var(--text-muted);margin-bottom:6px;">現有記錄</div>
          <div style="display:flex;gap:16px;font-size:14px;">
            <span>🟢 上班：<strong>{{ formatTs(modalRecord.clockIn) || modalRecord.clockInManual || '—' }}</strong></span>
            <span>🟡 下班：<strong>{{ formatTs(modalRecord.clockOut) || modalRecord.clockOutManual || '—' }}</strong></span>
          </div>
          <div v-if="modalPaidMinutes > 0" style="font-size:12px;color:var(--text-muted);margin-top:4px;">
            計薪：{{ Math.floor(modalPaidMinutes / 60) }}h {{ modalPaidMinutes % 60 }}m
            （扣除休息 {{ modalRecord.breakMinutes || 0 }} 分鐘）
          </div>
        </div>

        <!-- Manual entry form -->
        <div style="font-size:13px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">
          補打卡 / 修改
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="form-group">
            <label class="form-label">上班時間</label>
            <input v-model="manualIn" type="time" class="form-control" />
          </div>
          <div class="form-group">
            <label class="form-label">下班時間</label>
            <input v-model="manualOut" type="time" class="form-control" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">休息（分鐘）</label>
          <input v-model.number="manualBreak" type="number" min="0" max="240" class="form-control" style="max-width:100px;" />
        </div>
        <div class="form-group">
          <label class="form-label">備註</label>
          <input v-model="manualNote" type="text" class="form-control" placeholder="選填" />
        </div>

        <div v-if="!getEmpUid(modalEmp?.name)" style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">
          ⚠️ 員工尚未打過卡，系統以員工姓名作為識別碼進行補打。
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
import { ref, computed, onMounted } from 'vue'
import { useEmployeeStore, useDepartmentStore, useAttendanceStore } from '../stores/index.js'

const employeeStore = useEmployeeStore()
const deptStore = useDepartmentStore()
const attendanceStore = useAttendanceStore()

const now = new Date()
const year = ref(now.getFullYear())
const month = ref(now.getMonth() + 1)
const yearOptions = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]
const currentDept = ref('')
const loading = ref(false)
const loaded = ref(false)
const toasts = ref([])

// rawAttendance: { [uid]: { [date]: { clockIn, clockOut, empName, ... } } }
const rawAttendance = ref({})

const currentDeptName = computed(() =>
  deptStore.departments.find(d => d.id === currentDept.value)?.name || ''
)
const employees = computed(() => employeeStore.employees)

const daysInMonth = computed(() => {
  const count = new Date(year.value, month.value, 0).getDate()
  return Array.from({ length: count }, (_, i) => i + 1)
})

// 以 empName 為 key 的 attendance 索引（name → uid + dates）
const attendanceByName = computed(() => {
  const result = {}
  Object.entries(rawAttendance.value).forEach(([uid, dates]) => {
    const firstName = Object.values(dates).find(r => r.empName)?.empName
    if (firstName) result[firstName] = { uid, dates }
  })
  return result
})

function getDateStr(day) {
  const m = String(month.value).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year.value}-${m}-${d}`
}

function isWeekend(day) {
  const dow = new Date(year.value, month.value - 1, day).getDay()
  return dow === 0 || dow === 6
}

function isToday(day) {
  const t = attendanceStore.getTodayDate()
  return t === getDateStr(day)
}

function getDowLabel(day) {
  const labels = ['日', '一', '二', '三', '四', '五', '六']
  return labels[new Date(year.value, month.value - 1, day).getDay()]
}

function getCellRecord(empName, day) {
  const dateStr = getDateStr(day)
  const entry = attendanceByName.value[empName]
  return entry?.dates?.[dateStr] || null
}

function formatTs(ts) {
  return attendanceStore.formatTs(ts)
}

function getCellIn(empName, day) {
  const r = getCellRecord(empName, day)
  if (!r) return '—'
  return formatTs(r.clockIn) || r.clockInManual || '✓'
}

function getCellOut(empName, day) {
  const r = getCellRecord(empName, day)
  if (!r) return null
  return formatTs(r.clockOut) || r.clockOutManual || null
}

function getCellTooltip(empName, day) {
  const r = getCellRecord(empName, day)
  if (!r) return ''
  const ci = formatTs(r.clockIn) || r.clockInManual || '?'
  const co = formatTs(r.clockOut) || r.clockOutManual || '未下班'
  return `上班 ${ci}  下班 ${co}`
}

function getEmpUid(empName) {
  return attendanceByName.value[empName]?.uid || null
}

function getEmpStats(empName) {
  const entry = attendanceByName.value[empName]
  if (!entry) return { days: 0, hours: 0 }
  let days = 0, totalMinutes = 0
  Object.values(entry.dates).forEach(r => {
    const ci = r.clockIn || r.clockInManual
    if (!ci) return
    days++
    const minutes = attendanceStore.calcPaidMinutes(r.clockIn, r.clockOut, r.breakMinutes)
    totalMinutes += minutes
  })
  return { days, hours: Math.round(totalMinutes / 6) / 10 }
}

async function switchDept(deptId) {
  currentDept.value = deptId
  loaded.value = false
  rawAttendance.value = {}
}

async function loadData() {
  loading.value = true
  try {
    await employeeStore.fetchEmployees(currentDept.value)
    rawAttendance.value = await attendanceStore.fetchMonthlyAttendance(currentDept.value, year.value, month.value)
    loaded.value = true
  } catch (e) {
    showToast('❌ 載入失敗：' + e.message, 'error')
  } finally {
    loading.value = false
  }
}

// Modal state
const showModal = ref(false)
const modalEmp = ref(null)
const modalDay = ref(null)
const manualIn = ref('')
const manualOut = ref('')
const manualBreak = ref(60)
const manualNote = ref('')
const saving = ref(false)

const modalRecord = computed(() => {
  if (!modalEmp.value || !modalDay.value) return null
  return getCellRecord(modalEmp.value.name, modalDay.value)
})

const modalPaidMinutes = computed(() => {
  const r = modalRecord.value
  if (!r) return 0
  return attendanceStore.calcPaidMinutes(r.clockIn, r.clockOut, r.breakMinutes)
})

function openDetail(emp, day) {
  modalEmp.value = emp
  modalDay.value = day
  const r = getCellRecord(emp.name, day)
  manualIn.value = r?.clockInManual || (r?.clockIn ? (formatTs(r.clockIn) || '') : '')
  manualOut.value = r?.clockOutManual || (r?.clockOut ? (formatTs(r.clockOut) || '') : '')
  manualBreak.value = r?.breakMinutes ?? 60
  manualNote.value = r?.note || ''
  showModal.value = true
}

async function handleManualSave() {
  if (!modalEmp.value || !modalDay.value) return
  saving.value = true
  try {
    const dateStr = getDateStr(modalDay.value)
    // Use existing UID if available, else use empName as placeholder key
    const uid = getEmpUid(modalEmp.value.name) || `manual_${modalEmp.value.name}`
    await attendanceStore.manualEntry(
      uid,
      modalEmp.value.name,
      currentDept.value,
      dateStr,
      manualIn.value,
      manualOut.value,
      manualNote.value,
      manualBreak.value
    )
    // Refresh
    rawAttendance.value = await attendanceStore.fetchMonthlyAttendance(currentDept.value, year.value, month.value)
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

.att-name-col {
  min-width: 110px;
  padding: 8px 10px !important;
}

.sticky-col {
  position: sticky;
  left: 0;
  z-index: 3;
  background: var(--bg-card);
  border-right: 2px solid var(--border) !important;
}
.att-table thead .sticky-col { z-index: 4; }

.att-day-col {
  min-width: 68px;
  max-width: 80px;
  text-align: center;
  font-size: 11px;
}

.att-cell-stack {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: center;
}

.day-weekend { background: rgba(245,158,11,0.06); }
.day-today { background: rgba(99,102,241,0.08) !important; }

.att-stat-col {
  min-width: 44px;
  text-align: center;
  font-size: 13px;
  background: var(--bg);
}

/* Chips */
.att-chip {
  display: inline-block;
  padding: 2px 5px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.chip-present {
  background: rgba(16,185,129,0.15);
  color: #10B981;
}
.chip-manual {
  background: rgba(99,102,241,0.15);
  color: #A5B4FC;
}
.chip-out {
  background: rgba(245,158,11,0.15);
  color: #F59E0B;
}
.chip-empty {
  background: transparent;
  color: var(--text-muted);
  font-weight: 400;
}
</style>
