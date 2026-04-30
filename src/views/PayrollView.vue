<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">💰 薪資計算</div>
        <div class="page-subtitle">{{ currentDeptName }} — {{ year }} 年 {{ month }} 月</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <select v-model.number="year" class="form-control" style="width:90px;">
          <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}</option>
        </select>
        <select v-model.number="month" class="form-control" style="width:72px;">
          <option v-for="m in 12" :key="m" :value="m">{{ m }} 月</option>
        </select>
        <button class="btn btn-primary" @click="handleCalculate" :disabled="calculating">
          <span v-if="calculating" class="spinner" style="width:12px;height:12px;margin-right:4px;"></span>
          <span>{{ calculating ? '計算中...' : '計算薪資' }}</span>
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

    <!-- Empty state -->
    <div v-if="!payrollItems.length && !calculating" class="card" style="text-align:center;color:var(--text-muted);padding:60px 20px;">
      <div style="font-size:48px;margin-bottom:12px;">💰</div>
      <div style="font-size:15px;margin-bottom:6px;">選擇月份後點擊「計算薪資」</div>
      <div v-if="savedAt" style="font-size:12px;color:var(--text-muted);">上次儲存：{{ savedAt }}</div>
      <div v-if="savedAt" style="margin-top:12px;">
        <button class="btn btn-secondary btn-sm" @click="loadSavedPayroll(true)">載入上次快照</button>
      </div>
    </div>

    <!-- Results table -->
    <template v-if="payrollItems.length">
      <div class="card" style="padding:0;">
        <div class="table-wrapper" style="border:none;">
          <table class="table">
            <thead>
              <tr>
                <th>姓名</th>
                <th style="text-align:center;">類型</th>
                <th style="text-align:center;">上班天數</th>
                <th style="text-align:center;">假日班</th>
                <th style="text-align:center;">請假</th>
                <th style="text-align:center;">計薪時數</th>
                <th style="text-align:right;">底薪 / 時薪</th>
                <th style="text-align:right;color:var(--primary);">應付薪資</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in payrollItems" :key="item.empId">
                <td>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <div class="user-avatar" style="width:28px;height:28px;font-size:11px;">{{ item.empName?.charAt(0) }}</div>
                    <span style="font-weight:500;">{{ item.empName }}</span>
                  </div>
                </td>
                <td style="text-align:center;">
                  <span class="badge" :style="item.employeeType === 'parttime'
                    ? 'background:rgba(245,158,11,0.15);color:#FCD34D;border-color:rgba(245,158,11,0.3)'
                    : 'background:rgba(99,102,241,0.15);color:#A5B4FC;border-color:rgba(99,102,241,0.3)'">
                    {{ item.employeeType === 'parttime' ? '兼職' : '正職' }}
                  </span>
                </td>
                <td style="text-align:center;font-weight:600;">{{ item.workDays }}</td>
                <td style="text-align:center;color:var(--text-muted);">{{ item.holidayWork }}</td>
                <td style="text-align:center;color:var(--text-muted);">{{ item.leaveDays }}</td>
                <td style="text-align:center;">
                  <template v-if="item.employeeType === 'parttime'">
                    <span style="font-weight:500;">{{ minsToDisplay(item.paidMinutesTotal) }}</span>
                    <span v-if="item.anomalyDays > 0"
                      title="有排班但無打卡紀錄，需主管確認是否曠職"
                      style="margin-left:4px;font-size:11px;color:#F59E0B;font-weight:700;cursor:default;">
                      ⚠️ {{ item.anomalyDays }}天
                    </span>
                  </template>
                  <span v-else style="color:var(--text-muted);">—</span>
                </td>
                <td style="text-align:right;color:var(--text-muted);font-size:12px;">
                  <span v-if="item.employeeType === 'fulltime'">{{ item.monthlySalary?.toLocaleString() }} 元/月</span>
                  <span v-else>{{ item.hourlyRate?.toLocaleString() }} 元/時</span>
                </td>
                <td style="text-align:right;font-weight:700;color:var(--primary);font-size:14px;">
                  $&nbsp;{{ item.grossPay?.toLocaleString() }}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr style="background:var(--bg-card);border-top:2px solid var(--border);">
                <td colspan="7" style="text-align:right;font-weight:600;padding:10px 12px;color:var(--text-secondary);">
                  合計薪資
                </td>
                <td style="text-align:right;font-weight:700;color:var(--primary);font-size:15px;padding:10px 12px;">
                  $&nbsp;{{ totalPay.toLocaleString() }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end;align-items:center;flex-wrap:wrap;">
        <div v-if="savedAt" style="font-size:12px;color:var(--text-muted);">
          快照時間：{{ savedAt }}
        </div>
        <button class="btn btn-secondary" @click="handleSave" :disabled="saving">
          <span v-if="saving" class="spinner" style="width:12px;height:12px;margin-right:4px;"></span>
          <span>{{ saving ? '儲存中...' : '💾 儲存快照' }}</span>
        </button>
        <button class="btn btn-primary" @click="handleExport">📥 匯出 Excel</button>
      </div>

      <div class="card" style="margin-top:12px;padding:12px 16px;font-size:12px;color:var(--text-muted);line-height:1.8;">
        <strong style="color:var(--text-secondary);">計算說明</strong><br>
        • 正職：以設定月薪為準（未扣除請假）<br>
        • 兼職：實際打卡時數 × 時薪（有打卡才給薪，無打卡記為考勤異常 ⚠️）<br>
        • 時數以分鐘整數計算，避免浮點數累積誤差<br>
        • 假日班：週六、週日或國定假日出勤天數
      </div>
    </template>

    <!-- Toast -->
    <div class="toast-container">
      <div v-for="t in toasts" :key="t.id" :class="'toast toast-' + t.type">{{ t.message }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import {
  useEmployeeStore, useDepartmentStore,
  useScheduleStore, useHolidayStore, useShiftStore, usePayrollStore, useAttendanceStore
} from '../stores/index.js'
import { exportPayrollToExcel } from '../utils/excelExport.js'

const employeeStore = useEmployeeStore()
const deptStore = useDepartmentStore()
const scheduleStore = useScheduleStore()
const holidayStore = useHolidayStore()
const shiftStore = useShiftStore()
const payrollStore = usePayrollStore()
const attendanceStore = useAttendanceStore()

const now = new Date()
const year = ref(now.getFullYear())
const month = ref(now.getMonth() + 1)
const yearOptions = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]
const currentDept = ref('')
const calculating = ref(false)
const saving = ref(false)
const toasts = ref([])
const payrollItems = ref([])
const savedAt = ref('')

const currentDeptName = computed(() =>
  deptStore.departments.find(d => d.id === currentDept.value)?.name || ''
)
const totalPay = computed(() =>
  payrollItems.value.reduce((sum, i) => sum + (i.grossPay || 0), 0)
)

async function switchDept(deptId) {
  currentDept.value = deptId
  payrollItems.value = []
  savedAt.value = ''
  await loadSavedPayroll()
}

async function loadSavedPayroll(showItems = false) {
  const result = await payrollStore.fetchPayroll(year.value, month.value, currentDept.value)
  if (result) {
    savedAt.value = result.calculatedAt
      ? new Date(result.calculatedAt).toLocaleString('zh-TW')
      : ''
    if (showItems) payrollItems.value = result.items || []
  } else {
    savedAt.value = ''
  }
}

function minsToDisplay(mins) {
  if (!mins) return '0h'
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

async function handleCalculate() {
  calculating.value = true
  try {
    await employeeStore.fetchEmployees(currentDept.value)
    const [rawSchedule, rawAttendance] = await Promise.all([
      scheduleStore.fetchScheduleRaw(year.value, month.value, currentDept.value),
      attendanceStore.fetchMonthlyAttendance(currentDept.value, year.value, month.value),
    ])
    await holidayStore.fetchHolidays(year.value)

    const items = payrollStore.calculate(
      employeeStore.employees,
      rawSchedule,
      shiftStore.allShifts,
      year.value,
      month.value,
      holidayStore.holidays,
      rawAttendance
    )
    payrollItems.value = items
    const anomalies = items.filter(i => i.anomalyDays > 0)
    if (anomalies.length > 0) {
      showToast(`⚠️ ${anomalies.length} 位兼職員工有考勤異常，請確認`, 'warning')
    } else {
      showToast('✅ 薪資計算完成', 'success')
    }
  } catch (e) {
    showToast('❌ 計算失敗：' + e.message, 'error')
  } finally {
    calculating.value = false
  }
}

async function handleSave() {
  saving.value = true
  try {
    await payrollStore.savePayroll(year.value, month.value, currentDept.value, payrollItems.value)
    savedAt.value = new Date().toLocaleString('zh-TW')
    showToast('💾 薪資快照已儲存', 'success')
  } catch (e) {
    showToast('❌ 儲存失敗：' + e.message, 'error')
  } finally {
    saving.value = false
  }
}

async function handleExport() {
  try {
    await exportPayrollToExcel(payrollItems.value, year.value, month.value, currentDeptName.value)
    showToast('📥 已匯出 Excel', 'success')
  } catch (e) {
    showToast('❌ 匯出失敗：' + e.message, 'error')
  }
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3000)
}

onMounted(async () => {
  await Promise.all([deptStore.fetchDepartments(), shiftStore.fetchShifts()])
  if (deptStore.departments.length > 0) {
    currentDept.value = deptStore.departments[0].id
    await loadSavedPayroll()
  }
})
</script>
