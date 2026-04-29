<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">⚙️ 系統設定</div>
        <div class="page-subtitle">帳號管理・系統資訊</div>
      </div>
      <button v-if="activeTab === 'users'" class="btn btn-primary" @click="openAddUser">+ 新增帳號</button>
    </div>

    <!-- Tabs -->
    <div class="tabs">
      <button :class="['tab', { active: activeTab === 'users' }]"   @click="activeTab = 'users'">帳號管理</button>
      <button :class="['tab', { active: activeTab === 'depts' }]"   @click="activeTab = 'depts'">部門管理</button>
      <button :class="['tab', { active: activeTab === 'config' }]"  @click="activeTab = 'config'">系統設定</button>
      <button :class="['tab', { active: activeTab === 'info'  }]"   @click="activeTab = 'info'">系統資訊</button>
    </div>

    <!-- ── 帳號管理 Tab ────────────────────────────────── -->
    <div v-if="activeTab === 'users'">
      <div v-if="isDemoMode" class="alert alert-warning" style="margin-bottom: 16px;">
        ⚠️ 目前為本機試用模式，帳號管理需連接 Firebase 才能使用。
      </div>

      <div class="card" style="padding: 0;">
        <div class="table-wrapper" style="border: none;">
          <table class="table">
            <thead>
              <tr>
                <th>姓名</th>
                <th>帳號</th>
                <th>角色</th>
                <th>部門</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loadingUsers">
                <td colspan="6" style="text-align:center; padding: 40px;">
                  <div class="spinner"></div>
                </td>
              </tr>
              <tr v-else-if="users.length === 0">
                <td colspan="6" style="text-align:center; color: var(--text-muted); padding: 40px;">
                  尚無帳號資料
                </td>
              </tr>
              <tr v-for="u in users" :key="u.id">
                <td>
                  <div style="display: flex; align-items: center; gap: 10px;">
                    <div class="user-avatar" style="width:32px;height:32px;font-size:12px;">
                      {{ u.name?.charAt(0) }}
                    </div>
                    {{ u.name }}
                  </div>
                </td>
                <td style="font-size: 12px; color: var(--text-secondary);">{{ usernameDisplay(u.email) }}</td>
                <td>
                  <span class="badge" :class="roleBadgeClass(u.role)">{{ roleLabel(u.role) }}</span>
                </td>
                <td style="color: var(--text-muted);">{{ deptLabel(u.department) }}</td>
                <td>
                  <span class="badge" :style="u.active !== false
                    ? 'background:rgba(16,185,129,0.15);color:#6ee7b7;border-color:rgba(16,185,129,0.3)'
                    : 'background:rgba(239,68,68,0.15);color:#fca5a5;border-color:rgba(239,68,68,0.3)'">
                    {{ u.active !== false ? '啟用' : '停用' }}
                  </span>
                </td>
                <td>
                  <div style="display: flex; gap: 6px;">
                    <button class="btn btn-secondary btn-sm" @click="openEditUser(u)">編輯</button>
                    <button
                      class="btn btn-danger btn-sm"
                      @click="toggleUserActive(u)"
                      :title="u.active !== false ? '停用帳號' : '啟用帳號'"
                    >
                      {{ u.active !== false ? '停用' : '啟用' }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ── 部門管理 Tab ──────────────────────────────────── -->
    <div v-if="activeTab === 'depts'">
      <div class="card">
        <div class="card-title" style="margin-bottom:16px;">部門管理</div>

        <!-- 新增部門 -->
        <div style="display:flex;gap:8px;margin-bottom:16px;">
          <input v-model="newDeptName" type="text" class="form-control" placeholder="輸入部門名稱" style="max-width:240px;"
            @keyup.enter="handleAddDept" />
          <button class="btn btn-primary" @click="handleAddDept" :disabled="!newDeptName.trim()">+ 新增</button>
        </div>

        <!-- 部門列表 -->
        <div class="table-wrapper" style="border:none;">
          <table class="table">
            <thead>
              <tr>
                <th>部門名稱</th>
                <th style="width:160px;">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="deptStore.loading">
                <td colspan="2" style="text-align:center;padding:30px;"><div class="spinner"></div></td>
              </tr>
              <tr v-else-if="deptStore.departments.length === 0">
                <td colspan="2" style="text-align:center;color:var(--text-muted);padding:30px;">尚無部門</td>
              </tr>
              <tr v-for="d in deptStore.departments" :key="d.id">
                <td>
                  <input v-if="editingDeptId === d.id" v-model="editingDeptName" type="text"
                    class="form-control" style="max-width:220px;" @keyup.enter="handleSaveDept(d.id)" />
                  <span v-else>{{ d.name }}</span>
                </td>
                <td>
                  <div style="display:flex;gap:6px;">
                    <template v-if="editingDeptId === d.id">
                      <button class="btn btn-primary btn-sm" @click="handleSaveDept(d.id)">儲存</button>
                      <button class="btn btn-secondary btn-sm" @click="editingDeptId = null">取消</button>
                    </template>
                    <template v-else>
                      <button class="btn btn-secondary btn-sm" @click="startEditDept(d)">編輯</button>
                      <button class="btn btn-danger btn-sm" @click="handleRemoveDept(d)"
                        :disabled="deptStore.departments.length <= 1" title="至少保留一個部門">刪除</button>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ── 系統設定 Tab ────────────────────────────────────── -->
    <div v-if="activeTab === 'config'">
      <div class="card">
        <div class="card-title" style="margin-bottom:16px;">系統設定</div>
        <div class="form-group">
          <label class="form-label">公司名稱</label>
          <input v-model="configForm.companyName" type="text" class="form-control"
            placeholder="例：頂立汽車" style="max-width:320px;" />
          <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">顯示於登入頁、側欄、排班表與 Excel 匯出</div>
        </div>
        <div class="form-group" style="margin-top:16px;">
          <label class="form-label">週末補休自動標記</label>
          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
            <input type="checkbox" v-model="configForm.compensatoryEnabled" style="width:16px;height:16px;" />
            <span style="font-size:13px;">員工週六/日值班時，自動將下週二標記為補休</span>
          </label>
          <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">頂立汽車等有補休規定的公司才需要開啟</div>
        </div>
        <div style="margin-top:20px;">
          <button class="btn btn-primary" @click="handleSaveConfig" :disabled="savingConfig">
            <span v-if="savingConfig" class="spinner" style="width:12px;height:12px;"></span>
            <span v-else>儲存設定</span>
          </button>
        </div>
      </div>
    </div>

    <!-- ── 系統資訊 Tab ─────────────────────────────────── -->
    <div v-if="activeTab === 'info'">
      <div class="card">
        <div class="card-title" style="margin-bottom: 16px;">系統資訊</div>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">公司名稱</span>
            <span>{{ settingsStore.companyName }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">目前部門</span>
            <span>{{ deptStore.departments.map(d => d.name).join('・') || '尚未設定' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">班別設定</span>
            <span>{{ shiftSummary }}</span>
          </div>
          <div class="info-item"><span class="info-label">一例一休</span><span>自動標示例假日／休息日</span></div>
          <div class="info-item"><span class="info-label">假日資料</span><span>已匯入 2026 年中華民國行政假日</span></div>
          <div class="info-item"><span class="info-label">系統版本</span><span>排班系統 v1.0</span></div>
        </div>
      </div>
    </div>

    <!-- ── 新增 / 編輯帳號 Modal ──────────────────────────── -->
    <div v-if="showUserModal" class="modal-overlay" @click.self="closeModal">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">{{ editingUser ? '編輯帳號' : '新增帳號' }}</div>
          <button class="modal-close" @click="closeModal">✕</button>
        </div>

        <!-- 新增帳號說明 -->
        <div v-if="!editingUser" class="alert alert-info" style="margin-bottom: 16px; font-size: 12px;">
          ℹ️ 系統將直接在 Firebase Authentication 建立帳號，並設定對應角色與部門。
        </div>

        <div class="form-group">
          <label class="form-label">姓名 *</label>
          <input v-model="userForm.name" type="text" class="form-control" placeholder="員工姓名" />
        </div>

        <div class="form-group">
          <label class="form-label">帳號 * <span style="font-size:11px;color:var(--text-muted);">（系統自動加上 @company.com）</span></label>
          <input
            v-model="userForm.email"
            type="text"
            class="form-control"
            placeholder="例：john（不需輸入 @company.com）"
            :disabled="!!editingUser"
          />
        </div>

        <!-- 密碼：新增帳號時必填 -->
        <div v-if="!editingUser" class="form-group">
          <label class="form-label">密碼 * <span style="font-size:11px;color:var(--text-muted);">（至少 6 個字元）</span></label>
          <div class="password-wrapper">
            <input
              v-model="userForm.password"
              :type="showPwd ? 'text' : 'password'"
              class="form-control"
              placeholder="設定初始密碼"
            />
            <button type="button" class="password-toggle" @click="showPwd = !showPwd">
              {{ showPwd ? '🙈' : '👁' }}
            </button>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">角色</label>
          <select v-model="userForm.role" class="form-control">
            <option value="employee">員工（只能查看）</option>
            <option value="supervisor">主管（可編輯排班）</option>
            <option value="admin">管理員（全部權限）</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">部門</label>
          <select v-model="userForm.department" class="form-control">
            <option v-for="d in deptStore.departments" :key="d.id" :value="d.id">{{ d.name }}</option>
            <option value="all">全部（管理員）</option>
          </select>
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" @click="closeModal">取消</button>
          <button class="btn btn-primary" @click="handleSaveUser" :disabled="savingUser">
            <span v-if="savingUser" class="spinner" style="width:12px;height:12px;"></span>
            <span v-else>{{ editingUser ? '儲存變更' : '建立帳號' }}</span>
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
import { collection, getDocs, doc, setDoc, updateDoc, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase.js'
import { useAuthStore, useDepartmentStore, useSettingsStore } from '../stores/index.js'
import { SHIFT_TYPES } from '../utils/scheduleRules.js'

const authStore = useAuthStore()
const deptStore = useDepartmentStore()
const settingsStore = useSettingsStore()

const shiftSummary = computed(() =>
  Object.values(SHIFT_TYPES)
    .filter(s => s.id !== 'off' && s.id !== 'leave')
    .map(s => s.timeRange ? `${s.name}（${s.timeRange}）` : s.name)
    .join('・')
)
const isDemoMode = authStore.isDemoMode

const activeTab  = ref('users')
const users      = ref([])
const loadingUsers = ref(false)
const showUserModal = ref(false)
const editingUser   = ref(null)
const savingUser    = ref(false)
const showPwd       = ref(false)
const toasts        = ref([])

// ── 部門管理 state ───────────────────────────────────────
const newDeptName    = ref('')
const editingDeptId  = ref(null)
const editingDeptName = ref('')

function startEditDept(d) {
  editingDeptId.value   = d.id
  editingDeptName.value = d.name
}
async function handleAddDept() {
  if (!newDeptName.value.trim()) return
  await deptStore.addDepartment(newDeptName.value)
  newDeptName.value = ''
  showToast('✅ 部門已新增', 'success')
}
async function handleSaveDept(id) {
  if (!editingDeptName.value.trim()) return
  await deptStore.updateDepartment(id, editingDeptName.value)
  editingDeptId.value = null
  showToast('✅ 部門已更新', 'success')
}
async function handleRemoveDept(d) {
  if (!window.confirm(`確定刪除「${d.name}」？`)) return
  await deptStore.removeDepartment(d.id)
  showToast(`⛔ 「${d.name}」已刪除`, 'info')
}

// ── 系統設定 state ───────────────────────────────────────
const configForm  = ref({ companyName: '', compensatoryEnabled: false })
const savingConfig = ref(false)

async function handleSaveConfig() {
  if (!configForm.value.companyName.trim()) {
    showToast('請輸入公司名稱', 'warning'); return
  }
  savingConfig.value = true
  try {
    await settingsStore.saveSettings(configForm.value)
    showToast('✅ 設定已儲存', 'success')
  } catch (e) {
    showToast('❌ 儲存失敗：' + e.message, 'error')
  } finally {
    savingConfig.value = false
  }
}

const defaultForm = () => ({
  name: '', email: '', password: '', role: 'employee',
  department: deptStore.departments[0]?.id || ''
})
const userForm = ref(defaultForm())

// ── Fetch ────────────────────────────────────────────────
async function fetchUsers() {
  if (isDemoMode.value) return
  loadingUsers.value = true
  try {
    const q = query(collection(db, 'users'), orderBy('name'))
    const snap = await getDocs(q)
    users.value = snap.docs.map(d => ({ id: d.id, ...d.data() }))
  } catch (e) {
    showToast('❌ 載入帳號失敗：' + e.message, 'error')
  } finally {
    loadingUsers.value = false
  }
}

// ── Modal helpers ────────────────────────────────────────
function openAddUser() {
  editingUser.value = null
  userForm.value = defaultForm()
  showPwd.value = false
  showUserModal.value = true
}

function openEditUser(u) {
  editingUser.value = u
  userForm.value = { name: u.name || '', email: usernameDisplay(u.email || ''), password: '', role: u.role || 'employee', department: u.department || 'sales' }
  showPwd.value = false
  showUserModal.value = true
}

function closeModal() {
  showUserModal.value = false
  editingUser.value = null
}

// ── Create Firebase Auth user via REST API ───────────────
async function createFirebaseAuthUser(email, password) {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  )
  const data = await res.json()
  if (data.error) {
    const msgMap = {
      'EMAIL_EXISTS': '此電子郵件已被使用',
      'INVALID_EMAIL': '電子郵件格式不正確',
      'WEAK_PASSWORD : Password should be at least 6 characters': '密碼至少需要 6 個字元',
      'TOO_MANY_ATTEMPTS_TRY_LATER': '嘗試次數過多，請稍後再試',
    }
    const key = Object.keys(msgMap).find(k => data.error.message.startsWith(k.split(':')[0]))
    throw new Error(key ? msgMap[key] : data.error.message)
  }
  return data.localId // uid
}

// ── Save user ────────────────────────────────────────────
async function handleSaveUser() {
  if (!userForm.value.name.trim()) {
    showToast('請填寫姓名', 'warning'); return
  }
  if (!userForm.value.email.trim()) {
    showToast('請填寫帳號', 'warning'); return
  }
  if (!editingUser.value && !userForm.value.password.trim()) {
    showToast('請設定密碼', 'warning'); return
  }

  savingUser.value = true
  try {
    let uid

    const fullEmail = resolveEmail(userForm.value.email)
    if (editingUser.value) {
      uid = editingUser.value.id
    } else {
      uid = await createFirebaseAuthUser(fullEmail, userForm.value.password)
    }

    await setDoc(doc(db, 'users', uid), {
      name:       userForm.value.name.trim(),
      email:      fullEmail,
      role:       userForm.value.role,
      department: userForm.value.department,
      active:     true,
    }, { merge: true })

    const username = usernameDisplay(fullEmail)
    showToast(editingUser.value ? '✅ 帳號已更新' : `✅ 帳號已建立（${username}）`, 'success')
    closeModal()
    await fetchUsers()
  } catch (e) {
    showToast('❌ ' + e.message, 'error')
  } finally {
    savingUser.value = false
  }
}

// ── Toggle active ────────────────────────────────────────
async function toggleUserActive(u) {
  const newState = u.active === false
  try {
    await updateDoc(doc(db, 'users', u.id), { active: newState })
    showToast(newState ? `✅ ${u.name} 已啟用` : `⛔ ${u.name} 已停用`, 'info')
    await fetchUsers()
  } catch (e) {
    showToast('❌ 操作失敗：' + e.message, 'error')
  }
}

// ── 帳號/Email 轉換工具 ───────────────────────────────────
function resolveEmail(account) {
  const t = account.trim()
  return t.includes('@') ? t : `${t}@company.com`
}
function usernameDisplay(email) {
  if (!email) return '—'
  return email.endsWith('@company.com') ? email.split('@')[0] : email
}

// ── Label helpers ────────────────────────────────────────
function roleLabel(role) {
  return { admin: '管理員', supervisor: '主管', employee: '員工' }[role] || role
}
function roleBadgeClass(role) { return '' }
function deptLabel(deptId) {
  if (deptId === 'all') return '全部'
  return deptStore.departments.find(d => d.id === deptId)?.name || deptId
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3500)
}

onMounted(async () => {
  await Promise.all([fetchUsers(), deptStore.fetchDepartments(), settingsStore.fetchSettings()])
  configForm.value.companyName = settingsStore.companyName
  configForm.value.compensatoryEnabled = settingsStore.compensatoryEnabled
})
</script>

<style scoped>
.info-grid { display: flex; flex-direction: column; gap: 12px; }
.info-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-light);
  font-size: 13px;
}
.info-label {
  min-width: 120px;
  font-weight: 600;
  color: var(--text-muted);
  flex-shrink: 0;
}
.password-wrapper { position: relative; }
.password-toggle {
  position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
  background: none; border: none; cursor: pointer; font-size: 15px; color: #8A97A8;
  padding: 4px;
}
.password-toggle:hover { color: #4A5568; }
</style>
