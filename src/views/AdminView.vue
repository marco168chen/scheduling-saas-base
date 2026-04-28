<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">⚙️ 系統設定</div>
        <div class="page-subtitle">帳號管理・權限設定</div>
      </div>
      <button class="btn btn-primary" @click="showAddUser = true">+ 新增帳號</button>
    </div>

    <!-- Tabs -->
    <div class="tabs">
      <button :class="['tab', { active: activeTab === 'users' }]" @click="activeTab = 'users'">帳號管理</button>
      <button :class="['tab', { active: activeTab === 'info' }]" @click="activeTab = 'info'">系統資訊</button>
      <button :class="['tab', { active: activeTab === 'firebase' }]" @click="activeTab = 'firebase'">Firebase 設定</button>
    </div>

    <!-- Users Tab -->
    <div v-if="activeTab === 'users'">
      <div class="alert alert-info" style="margin-bottom: 16px;">
        ℹ️ 新增帳號後，請告知員工使用該帳號登入。初始密碼請設定為公司統一格式。
      </div>

      <div class="card" style="padding: 0;">
        <div class="table-wrapper" style="border: none;">
          <table class="table">
            <thead>
              <tr>
                <th>姓名</th>
                <th>電子郵件</th>
                <th>角色</th>
                <th>部門</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="users.length === 0">
                <td colspan="6" style="text-align:center; color: var(--text-muted); padding: 40px;">
                  <div class="spinner"></div>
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
                <td style="font-size: 12px; color: var(--text-secondary);">{{ u.email }}</td>
                <td>
                  <span class="badge" :class="roleBadgeClass(u.role)">
                    {{ roleLabel(u.role) }}
                  </span>
                </td>
                <td style="color: var(--text-muted);">{{ deptLabel(u.department) }}</td>
                <td>
                  <span class="badge" :style="u.active !== false ? 'background:rgba(16,185,129,0.15);color:#6ee7b7;border-color:rgba(16,185,129,0.3)' : 'background:rgba(239,68,68,0.15);color:#fca5a5;border-color:rgba(239,68,68,0.3)'">
                    {{ u.active !== false ? '啟用' : '停用' }}
                  </span>
                </td>
                <td>
                  <div style="display: flex; gap: 6px;">
                    <button class="btn btn-secondary btn-sm" @click="openEditUser(u)">編輯</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- System Info Tab -->
    <div v-if="activeTab === 'info'">
      <div class="card">
        <div class="card-title" style="margin-bottom: 16px;">系統資訊</div>
        <div class="info-grid">
          <div class="info-item"><span class="info-label">系統名稱</span><span>公司排班系統 v1.0</span></div>
          <div class="info-item"><span class="info-label">目前部門</span><span>業務部（其他部門陸續推出）</span></div>
          <div class="info-item"><span class="info-label">班別設定</span><span>一班・二班（08:30–20:00）、三班（週六 14:00–18:00）</span></div>
          <div class="info-item"><span class="info-label">一例一休</span><span>自動標示例假日/休息日</span></div>
          <div class="info-item"><span class="info-label">假日資料</span><span>已匯入 2026 年中華民國行政假日</span></div>
          <div class="info-item"><span class="info-label">建立日期</span><span>2026 年</span></div>
        </div>
      </div>
    </div>

    <!-- Firebase Setup Tab -->
    <div v-if="activeTab === 'firebase'">
      <div class="card">
        <div class="card-title" style="margin-bottom: 8px;">🔥 Firebase 設定指南</div>
        <div class="card-subtitle" style="margin-bottom: 20px;">請按照以下步驟設定 Firebase 專案</div>

        <div class="step-list">
          <div class="step">
            <div class="step-num">1</div>
            <div class="step-content">
              <div class="step-title">前往 Firebase Console</div>
              <div class="step-desc">
                開啟 <a href="https://console.firebase.google.com" target="_blank">console.firebase.google.com</a>，
                使用你的 Google 帳號登入，點擊「新增專案」。
              </div>
            </div>
          </div>
          <div class="step">
            <div class="step-num">2</div>
            <div class="step-content">
              <div class="step-title">建立 Web App</div>
              <div class="step-desc">
                專案建立後，點擊「Web」圖示（&lt;/&gt;）新增 Web 應用程式，取得 firebaseConfig 設定。
              </div>
            </div>
          </div>
          <div class="step">
            <div class="step-num">3</div>
            <div class="step-content">
              <div class="step-title">開啟 Authentication</div>
              <div class="step-desc">
                在左側選單點選「Authentication」→「開始使用」→ 啟用「電子郵件/密碼」登入方式。
              </div>
            </div>
          </div>
          <div class="step">
            <div class="step-num">4</div>
            <div class="step-content">
              <div class="step-title">建立第一個管理員帳號</div>
              <div class="step-desc">
                在 Authentication → Users 點擊「新增使用者」，輸入管理員 Email 和密碼。
              </div>
            </div>
          </div>
          <div class="step">
            <div class="step-num">5</div>
            <div class="step-content">
              <div class="step-title">開啟 Firestore</div>
              <div class="step-desc">
                左側選單→「Firestore Database」→ 建立資料庫，選擇「以測試模式開始」，地區選「asia-east1」（台灣最近）。
              </div>
            </div>
          </div>
          <div class="step">
            <div class="step-num">6</div>
            <div class="step-content">
              <div class="step-title">更新 src/firebase.js</div>
              <div class="step-desc">
                將 Firebase Console 提供的 firebaseConfig 複製貼入 <code>src/firebase.js</code> 檔案中。
              </div>
            </div>
          </div>
          <div class="step">
            <div class="step-num">7</div>
            <div class="step-content">
              <div class="step-title">建立管理員的 users 文件</div>
              <div class="step-desc">
                在 Firestore → users 集合中，以管理員的 UID 為文件 ID，新增：
                <code>{ name: "管理員", role: "admin", department: "all", active: true }</code>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Add User Modal -->
    <div v-if="showAddUser" class="modal-overlay" @click.self="showAddUser = false">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">{{ editingUser ? '編輯帳號' : '新增帳號' }}</div>
          <button class="modal-close" @click="showAddUser = false">✕</button>
        </div>
        <div class="alert alert-info" style="margin-bottom: 16px; font-size: 12px;">
          ℹ️ 新帳號請至 Firebase Console → Authentication 建立使用者，再於此設定角色。
        </div>
        <div class="form-group">
          <label class="form-label">Firebase UID *</label>
          <input v-model="userForm.uid" type="text" class="form-control" placeholder="Firebase 使用者 UID" :disabled="!!editingUser" />
        </div>
        <div class="form-group">
          <label class="form-label">姓名 *</label>
          <input v-model="userForm.name" type="text" class="form-control" placeholder="員工姓名" />
        </div>
        <div class="form-group">
          <label class="form-label">電子郵件</label>
          <input v-model="userForm.email" type="email" class="form-control" placeholder="email@company.com" />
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
            <option value="sales">業務部</option>
            <option value="service">服務廠</option>
            <option value="management">管理部</option>
            <option value="all">全部</option>
          </select>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showAddUser = false">取消</button>
          <button class="btn btn-primary" @click="handleSaveUser" :disabled="savingUser">
            <span v-if="savingUser" class="spinner" style="width:12px;height:12px;"></span>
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
import { ref, onMounted } from 'vue'
import { collection, getDocs, doc, setDoc, updateDoc, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase.js'

const activeTab = ref('users')
const users = ref([])
const showAddUser = ref(false)
const editingUser = ref(null)
const savingUser = ref(false)
const toasts = ref([])

const defaultUserForm = () => ({ uid: '', name: '', email: '', role: 'employee', department: 'sales' })
const userForm = ref(defaultUserForm())

async function fetchUsers() {
  try {
    const q = query(collection(db, 'users'), orderBy('name'))
    const snap = await getDocs(q)
    users.value = snap.docs.map(d => ({ id: d.id, ...d.data() }))
  } catch (e) {
    console.error(e)
  }
}

function openEditUser(u) {
  editingUser.value = u
  userForm.value = {
    uid: u.id,
    name: u.name || '',
    email: u.email || '',
    role: u.role || 'employee',
    department: u.department || 'sales'
  }
  showAddUser.value = true
}

async function handleSaveUser() {
  if (!userForm.value.name) {
    showToast('請填寫姓名', 'warning'); return
  }
  savingUser.value = true
  try {
    const uid = editingUser.value?.id || userForm.value.uid
    if (!uid) { showToast('請填寫 UID', 'warning'); return }
    await setDoc(doc(db, 'users', uid), {
      name: userForm.value.name,
      email: userForm.value.email,
      role: userForm.value.role,
      department: userForm.value.department,
      active: true
    }, { merge: true })
    showToast('✅ 帳號已儲存', 'success')
    showAddUser.value = false
    editingUser.value = null
    userForm.value = defaultUserForm()
    await fetchUsers()
  } catch (e) {
    showToast('❌ 儲存失敗：' + e.message, 'error')
  } finally {
    savingUser.value = false
  }
}

function roleLabel(role) {
  const m = { admin: '管理員', supervisor: '主管', employee: '員工' }
  return m[role] || role
}

function roleBadgeClass(role) {
  if (role === 'admin') return ''
  if (role === 'supervisor') return ''
  return ''
}

function deptLabel(dept) {
  const m = { sales: '業務部', service: '服務廠', management: '管理部', all: '全部' }
  return m[dept] || dept
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3000)
}

onMounted(fetchUsers)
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

.step-list { display: flex; flex-direction: column; gap: 16px; }
.step {
  display: flex;
  gap: 16px;
  align-items: flex-start;
}
.step-num {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  color: white;
  font-size: 13px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.step-title { font-size: 14px; font-weight: 600; margin-bottom: 4px; }
.step-desc { font-size: 13px; color: var(--text-secondary); line-height: 1.6; }
.step-desc code {
  background: var(--bg-card-hover);
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 11px;
  color: var(--primary-light);
  border: 1px solid var(--border);
}
</style>
