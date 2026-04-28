<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">👥 員工管理</div>
        <div class="page-subtitle">業務部員工名單</div>
      </div>
      <button v-if="authStore.isSupervisor" class="btn btn-primary" @click="openAdd">
        + 新增員工
      </button>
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
              <th>班別</th>
              <th>部門</th>
              <th>電子郵件</th>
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
            <tr v-for="emp in employees" :key="emp.id">
              <td>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <div class="user-avatar" style="width:32px;height:32px;font-size:12px;">
                    {{ emp.name?.charAt(0) }}
                  </div>
                  <span style="font-weight: 500;">{{ emp.name }}</span>
                </div>
              </td>
              <td>
                <span :class="'badge badge-' + (emp.shiftGroup || 'off')">
                  {{ shiftGroupLabel(emp.shiftGroup) }}
                </span>
              </td>
              <td style="color: var(--text-muted);">業務部</td>
              <td style="color: var(--text-secondary); font-size: 12px;">{{ emp.email || '—' }}</td>
              <td>
                <span
                  class="badge"
                  :style="emp.active !== false ? 'background:rgba(16,185,129,0.15);color:#6ee7b7;border-color:rgba(16,185,129,0.3)' : 'background:rgba(239,68,68,0.15);color:#fca5a5;border-color:rgba(239,68,68,0.3)'"
                >
                  {{ emp.active !== false ? '在職' : '停用' }}
                </span>
              </td>
              <td v-if="authStore.isSupervisor">
                <div style="display: flex; gap: 6px;">
                  <button class="btn btn-secondary btn-sm" @click="openEdit(emp)">編輯</button>
                  <button class="btn btn-danger btn-sm" @click="confirmDelete(emp)">停用</button>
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
        <div class="form-group">
          <label class="form-label">預設班別</label>
          <select v-model="form.shiftGroup" class="form-control">
            <option value="">未指定</option>
            <option value="shift1">一班</option>
            <option value="shift2">二班</option>
            <option value="shift3">三班</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">電子郵件</label>
          <input v-model="form.email" type="email" class="form-control" placeholder="example@company.com" />
        </div>
        <div class="form-group">
          <label class="form-label">備註</label>
          <input v-model="form.note" type="text" class="form-control" placeholder="選填備註" />
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showModal = false">取消</button>
          <button class="btn btn-primary" @click="handleSubmit" :disabled="submitting">
            <span v-if="submitting" class="spinner" style="width:12px;height:12px;"></span>
            <span v-else>{{ isEditing ? '儲存' : '新增' }}</span>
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
import { useAuthStore, useEmployeeStore } from '../stores/index.js'

const authStore = useAuthStore()
const employeeStore = useEmployeeStore()

const employees = computed(() => employeeStore.employees)
const loading = computed(() => employeeStore.loading)
const showModal = ref(false)
const showDeleteModal = ref(false)
const isEditing = ref(false)
const submitting = ref(false)
const deleteTarget = ref(null)
const toasts = ref([])
const editingId = ref(null)

const defaultForm = () => ({ name: '', shiftGroup: '', email: '', note: '' })
const form = ref(defaultForm())

function shiftGroupLabel(sg) {
  const labels = { shift1: '一班', shift2: '二班', shift3: '三班' }
  return labels[sg] || '未指定'
}

function openAdd() {
  isEditing.value = false
  form.value = defaultForm()
  showModal.value = true
}

function openEdit(emp) {
  isEditing.value = true
  editingId.value = emp.id
  form.value = {
    name: emp.name || '',
    shiftGroup: emp.shiftGroup || '',
    email: emp.email || '',
    note: emp.note || ''
  }
  showModal.value = true
}

function confirmDelete(emp) {
  deleteTarget.value = emp
  showDeleteModal.value = true
}

async function handleSubmit() {
  if (!form.value.name.trim()) {
    showToast('請輸入員工姓名', 'warning')
    return
  }
  submitting.value = true
  try {
    if (isEditing.value) {
      await employeeStore.updateEmployee(editingId.value, {
        name: form.value.name,
        shiftGroup: form.value.shiftGroup,
        email: form.value.email,
        note: form.value.note
      })
      showToast('✅ 員工資料已更新', 'success')
    } else {
      await employeeStore.addEmployee({
        name: form.value.name,
        shiftGroup: form.value.shiftGroup,
        email: form.value.email,
        note: form.value.note,
        department: 'sales'
      })
      showToast('✅ 員工已新增', 'success')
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

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3000)
}

onMounted(() => employeeStore.fetchEmployees('sales'))
</script>
