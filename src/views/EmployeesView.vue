<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">👥 員工管理</div>
        <div class="page-subtitle">{{ currentDeptName }} 員工名單</div>
      </div>
      <button v-if="authStore.isSupervisor" class="btn btn-primary" @click="openAdd">
        + 新增員工
      </button>
    </div>

    <!-- 部門切換 + 停用員工切換 -->
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:16px;">
      <div v-if="deptStore.departments.length > 1" class="tabs" style="margin-bottom:0;">
        <button
          v-for="d in deptStore.departments" :key="d.id"
          :class="['tab', { active: currentDept === d.id }]"
          @click="switchDept(d.id)"
        >{{ d.name }}</button>
      </div>
      <label v-if="authStore.isSupervisor" style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;color:var(--text-secondary);">
        <input type="checkbox" v-model="showInactive" @change="onToggleInactive" style="width:14px;height:14px;" />
        顯示停用員工
      </label>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-overlay">
      <div class="spinner"></div> 載入中...
    </div>

    <!-- Employee Table -->
    <div v-else class="card" style="padding: 0;">
      <div class="table-wrapper" style="border: none;">
        <table class="table">
          <thead>
            <tr>
              <th>姓名</th>
              <th>員工編號</th>
              <th>部門</th>
              <th>類型</th>
              <th>狀態</th>
              <th v-if="authStore.isSupervisor">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="employees.length === 0">
              <td colspan="6" style="text-align:center; color: var(--text-muted); padding: 40px;">
                尚無員工資料
              </td>
            </tr>
            <tr v-for="emp in employees" :key="emp.id" :style="emp.active === false ? 'opacity:0.55;' : ''">
              <td>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <div class="user-avatar" style="width:32px;height:32px;font-size:12px;">
                    {{ emp.name?.charAt(0) }}
                  </div>
                  <span style="font-weight: 500;">{{ emp.name }}</span>
                </div>
              </td>
              <td>
                <span v-if="emp.empNo" style="font-family:monospace;font-weight:600;color:var(--primary);">{{ emp.empNo }}</span>
                <span v-else style="color:var(--text-muted);font-size:12px;">—</span>
              </td>
              <td style="color: var(--text-muted);">
                {{ deptStore.departments.find(d => d.id === emp.department)?.name || emp.department }}
              </td>
              <td>
                <span class="badge" :style="emp.employeeType === 'parttime'
                  ? 'background:rgba(245,158,11,0.15);color:#FCD34D;border-color:rgba(245,158,11,0.3)'
                  : 'background:rgba(99,102,241,0.15);color:#A5B4FC;border-color:rgba(99,102,241,0.3)'">
                  {{ emp.employeeType === 'parttime' ? '兼職' : '正職' }}
                </span>
              </td>
              <td>
                <span
                  class="badge"
                  :style="emp.active !== false ? 'background:rgba(16,185,129,0.15);color:#6ee7b7;border-color:rgba(16,185,129,0.3)' : 'background:rgba(239,68,68,0.15);color:#fca5a5;border-color:rgba(239,68,68,0.3)'"
                >
                  {{ emp.active !== false ? '在職' : '停用' }}
                </span>
              </td>
              <td v-if="authStore.isSupervisor">
                <div style="display: flex; gap: 6px; flex-wrap:wrap;">
                  <button v-if="emp.active !== false" class="btn btn-secondary btn-sm" @click="openEdit(emp)">編輯</button>
                  <button v-if="emp.active !== false" class="btn btn-danger btn-sm" @click="confirmDelete(emp)">停用</button>
                  <button v-if="emp.active === false" class="btn btn-sm"
                    style="background:rgba(16,185,129,0.15);color:#10B981;border:1px solid rgba(16,185,129,0.3);"
                    @click="handleActivate(emp)">啟用</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Add/Edit Modal -->
    <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">{{ isEditing ? '編輯員工' : '新增員工' }}</div>
          <button class="modal-close" @click="showModal = false">✕</button>
        </div>

        <div class="form-group">
          <label class="form-label">姓名 *</label>
          <input v-model="form.name" type="text" class="form-control" placeholder="員工姓名" />
        </div>

        <!-- 新增時顯示員工編號與 PIN -->
        <template v-if="!isEditing">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="form-group">
              <label class="form-label">員工編號 *</label>
              <input v-model="form.empNo" type="text" class="form-control"
                placeholder="例：A0001"
                style="font-family:monospace;font-weight:600;text-transform:uppercase;"
                @input="form.empNo = form.empNo.toUpperCase()" />
            </div>
            <div class="form-group">
              <label class="form-label">打卡 PIN *</label>
              <div style="display:flex;gap:6px;">
                <input v-model="form.pin"
                  :type="showPin ? 'text' : 'password'"
                  inputmode="numeric" maxlength="6"
                  class="form-control" placeholder="至少 6 位數字" />
                <button type="button" class="btn btn-secondary btn-sm" @click="showPin = !showPin"
                  style="white-space:nowrap;">{{ showPin ? '隱藏' : '顯示' }}</button>
              </div>
            </div>
          </div>
          <div style="font-size:12px;color:var(--text-muted);margin:-8px 0 12px;padding:8px 12px;background:var(--bg);border-radius:6px;line-height:1.6;">
            員工使用「編號 + PIN」在打卡頁登入。PIN 請親口告知員工，系統不儲存明碼。
          </div>
        </template>

        <div class="form-group">
          <label class="form-label">員工類型</label>
          <select v-model="form.employeeType" class="form-control">
            <option value="fulltime">正職（月薪）</option>
            <option value="parttime">兼職（時薪）</option>
          </select>
        </div>
        <div v-if="form.employeeType === 'fulltime'" class="form-group">
          <label class="form-label">月薪（元）</label>
          <input v-model.number="form.monthlySalary" type="number" min="0" class="form-control"
            placeholder="例：30000" style="max-width:200px;" />
        </div>
        <div v-if="form.employeeType === 'parttime'" class="form-group">
          <label class="form-label">時薪（元）</label>
          <input v-model.number="form.hourlyRate" type="number" min="0" class="form-control"
            placeholder="例：183" style="max-width:200px;" />
        </div>
        <div class="form-group">
          <label class="form-label">備註</label>
          <input v-model="form.note" type="text" class="form-control" placeholder="選填備註" />
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showModal = false">取消</button>
          <button class="btn btn-primary" @click="handleSubmit" :disabled="submitting">
            <span v-if="submitting" class="spinner" style="width:12px;height:12px;"></span>
            <span v-else>{{ isEditing ? '儲存' : '新增員工' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Delete Confirm Modal -->
    <div v-if="showDeleteModal" class="modal-overlay" @click.self="showDeleteModal = false">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">確認停用</div>
          <button class="modal-close" @click="showDeleteModal = false">✕</button>
        </div>
        <p style="color: var(--text-secondary); font-size: 14px;">
          確定要停用員工 <strong style="color:var(--text-primary)">{{ deleteTarget?.name }}</strong> 嗎？
          <br><small>停用後該員工將不再顯示於排班系統。</small>
        </p>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showDeleteModal = false">取消</button>
          <button class="btn btn-danger" @click="handleDelete">確認停用</button>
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
import { useAuthStore, useEmployeeStore, useDepartmentStore } from '../stores/index.js'

const authStore = useAuthStore()
const employeeStore = useEmployeeStore()
const deptStore = useDepartmentStore()

const currentDept = ref('')
const currentDeptName = computed(() =>
  deptStore.departments.find(d => d.id === currentDept.value)?.name || ''
)

const employees = computed(() => employeeStore.employees)
const loading = computed(() => employeeStore.loading)
const showModal = ref(false)
const showDeleteModal = ref(false)
const isEditing = ref(false)
const submitting = ref(false)
const deleteTarget = ref(null)
const toasts = ref([])
const editingId = ref(null)
const showPin = ref(false)
const showInactive = ref(false)

const defaultForm = () => ({
  name: '', note: '', department: currentDept.value,
  employeeType: 'fulltime', monthlySalary: null, hourlyRate: null,
  empNo: '', pin: '',
})
const form = ref(defaultForm())

async function openAdd() {
  isEditing.value = false
  showPin.value = false
  form.value = defaultForm()
  form.value.empNo = await employeeStore.generateNextEmpNo()
  showModal.value = true
}

function openEdit(emp) {
  isEditing.value = true
  editingId.value = emp.id
  showPin.value = false
  form.value = {
    name: emp.name || '',
    note: emp.note || '',
    employeeType: emp.employeeType || 'fulltime',
    monthlySalary: emp.monthlySalary ?? null,
    hourlyRate: emp.hourlyRate ?? null,
    empNo: emp.empNo || '',
    pin: '',
  }
  showModal.value = true
}

function confirmDelete(emp) {
  deleteTarget.value = emp
  showDeleteModal.value = true
}

async function handleSubmit() {
  if (!form.value.name.trim()) { showToast('請輸入員工姓名', 'warning'); return }
  if (!isEditing.value) {
    if (!form.value.empNo.trim()) { showToast('請輸入員工編號', 'warning'); return }
    if (form.value.pin.length < 6) { showToast('打卡 PIN 至少 6 位數字（Firebase 規定）', 'warning'); return }
  }
  submitting.value = true
  try {
    const salaryFields = form.value.employeeType === 'fulltime'
      ? { monthlySalary: form.value.monthlySalary ?? 0 }
      : { hourlyRate: form.value.hourlyRate ?? 0 }

    if (isEditing.value) {
      await employeeStore.updateEmployee(editingId.value, {
        name: form.value.name,
        note: form.value.note,
        employeeType: form.value.employeeType,
        ...salaryFields,
      })
      showToast('✅ 員工資料已更新', 'success')
    } else {
      await employeeStore.addEmployee({
        name: form.value.name,
        note: form.value.note,
        department: currentDept.value,
        employeeType: form.value.employeeType,
        empNo: form.value.empNo.trim(),
        pin: form.value.pin,
        ...salaryFields,
      })
      showToast('✅ 員工已新增，打卡帳號已建立', 'success')
    }
    showModal.value = false
  } catch (e) {
    showToast('❌ 操作失敗：' + e.message, 'error')
  } finally {
    submitting.value = false
  }
}

async function handleDelete() {
  if (!deleteTarget.value) return
  await employeeStore.deleteEmployee(deleteTarget.value.id)
  showToast('員工已停用', 'info')
  showDeleteModal.value = false
  deleteTarget.value = null
}

async function handleActivate(emp) {
  await employeeStore.activateEmployee(emp.id)
  showToast(`✅ ${emp.name} 已重新啟用`, 'success')
}

async function onToggleInactive() {
  await employeeStore.fetchEmployees(currentDept.value, showInactive.value)
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3000)
}

async function switchDept(deptId) {
  currentDept.value = deptId
  await employeeStore.fetchEmployees(deptId, showInactive.value)
}

onMounted(async () => {
  await deptStore.fetchDepartments()
  if (deptStore.departments.length > 0) {
    currentDept.value = deptStore.departments[0].id
    await employeeStore.fetchEmployees(currentDept.value, false)
  }
})
</script>
