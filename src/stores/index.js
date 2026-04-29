// ========== 本機試用模式 (Local Demo Mode) ==========
// 當 Firebase 尚未設定時，使用 localStorage 代替 Firestore
// 所有資料存在瀏覽器 localStorage，關閉瀏覽器不會消失

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import {
  doc, getDoc, setDoc, collection, getDocs,
  updateDoc, deleteDoc, query, orderBy
} from 'firebase/firestore'
import { auth, db } from '../firebase.js'
import { ROC_HOLIDAYS_2026, HOLIDAYS_DATA_VERSION } from '../utils/holidays.js'

// ── 偵測是否為試用模式 ──────────────────────────────────
function isDemoMode() {
  return localStorage.getItem('demoMode') === 'true'
}

// ── LocalStorage 工具 ───────────────────────────────────
function lsGet(key, fallback = null) {
  try {
    const v = localStorage.getItem(key)
    return v ? JSON.parse(v) : fallback
  } catch { return fallback }
}
function lsSet(key, val) {
  localStorage.setItem(key, JSON.stringify(val))
}

// ── 預設示範員工資料 ─────────────────────────────────────
const DEMO_EMPLOYEES = [
  { id: 'emp1', name: '陳大明', department: 'sales', active: true },
  { id: 'emp2', name: '林小美', department: 'sales', active: true },
  { id: 'emp3', name: '王志豪', department: 'sales', active: true },
  { id: 'emp4', name: '張淑芬', department: 'sales', active: true },
  { id: 'emp5', name: '李建國', department: 'sales', active: true },
]

// ── 預設示範使用者 ───────────────────────────────────────
const DEMO_USERS = {
  admin: { id: 'demo-admin', name: '系統管理員', role: 'admin', department: 'all', email: 'admin@company.com' },
  supervisor: { id: 'demo-supervisor', name: '業務主管', role: 'supervisor', department: 'sales', email: 'super@company.com' },
  employee: { id: 'demo-employee', name: '示範員工', role: 'employee', department: 'sales', email: 'emp@company.com' },
}

// ════════════════════════════════════════════════════════
// Auth Store
// ════════════════════════════════════════════════════════
export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const userProfile = ref(null)
  const loading = ref(true)

  const isAdmin = computed(() => userProfile.value?.role === 'admin')
  const isSupervisor = computed(() =>
    userProfile.value?.role === 'admin' || userProfile.value?.role === 'supervisor'
  )
  const isEmployee = computed(() => !!userProfile.value)

  function initAuth() {
    // 如果已是試用模式，直接還原
    if (isDemoMode()) {
      const saved = lsGet('demoUser')
      if (saved) {
        user.value = { uid: saved.id }
        userProfile.value = saved
      }
      loading.value = false
      return Promise.resolve()
    }

    return new Promise((resolve) => {
      onAuthStateChanged(auth, async (firebaseUser) => {
        user.value = firebaseUser
        if (firebaseUser) {
          await fetchUserProfile(firebaseUser.uid)
        } else {
          userProfile.value = null
        }
        loading.value = false
        resolve()
      })
    })
  }

  async function fetchUserProfile(uid) {
    try {
      const docRef = doc(db, 'users', uid)
      const docSnap = await getDoc(docRef)
      if (docSnap.exists()) {
        userProfile.value = { id: uid, ...docSnap.data() }
      }
    } catch (e) {
      console.error('取得使用者資料失敗', e)
    }
  }

  // Firebase 登入
  async function login(email, password) {
    const result = await signInWithEmailAndPassword(auth, email, password)
    await fetchUserProfile(result.user.uid)
    return result
  }

  // ★ 試用模式登入
  function demoLogin(role = 'admin') {
    const profile = DEMO_USERS[role] || DEMO_USERS.admin
    localStorage.setItem('demoMode', 'true')
    lsSet('demoUser', profile)
    user.value = { uid: profile.id }
    userProfile.value = profile
    loading.value = false

    // 初始化示範員工（只在第一次）
    if (!lsGet('employees_sales')) {
      lsSet('employees_sales', DEMO_EMPLOYEES)
    }
    // 初始化 2026 假日
    if (!lsGet('holidays_2026')) {
      const hMap = {}
      ROC_HOLIDAYS_2026.forEach(h => { hMap[h.date] = { name: h.name, type: h.type } })
      lsSet('holidays_2026', hMap)
    }
  }

  async function logout() {
    if (isDemoMode()) {
      localStorage.removeItem('demoMode')
      localStorage.removeItem('demoUser')
    } else {
      await signOut(auth)
    }
    user.value = null
    userProfile.value = null
  }

  return {
    user, userProfile, loading,
    isAdmin, isSupervisor, isEmployee,
    initAuth, login, demoLogin, logout, fetchUserProfile,
    isDemoMode: computed(() => isDemoMode())
  }
})

// ════════════════════════════════════════════════════════
// Employee Store
// ════════════════════════════════════════════════════════
export const useEmployeeStore = defineStore('employees', () => {
  const employees = ref([])
  const loading = ref(false)

  async function fetchEmployees(department = 'sales') {
    loading.value = true
    try {
      if (isDemoMode()) {
        employees.value = (lsGet(`employees_${department}`) || []).filter(e => e.active !== false)
      } else {
        const q = query(collection(db, 'employees'), orderBy('name'))
        const snapshot = await getDocs(q)
        employees.value = snapshot.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(e => e.department === department && e.active !== false)
      }
    } catch (e) {
      console.error('取得員工資料失敗', e)
    } finally {
      loading.value = false
    }
  }

  async function addEmployee(data) {
    if (isDemoMode()) {
      const key = `employees_${data.department}`
      const list = lsGet(key) || []
      const newEmp = { ...data, id: 'emp_' + Date.now(), active: true, createdAt: new Date().toISOString() }
      list.push(newEmp)
      lsSet(key, list)
      await fetchEmployees(data.department)
    } else {
      const docRef = doc(collection(db, 'employees'))
      await setDoc(docRef, { ...data, active: true, createdAt: new Date() })
      await fetchEmployees(data.department)
    }
  }

  async function updateEmployee(id, data) {
    if (isDemoMode()) {
      // Find which department key
      for (const dept of ['sales', 'service', 'management']) {
        const key = `employees_${dept}`
        const list = lsGet(key) || []
        const idx = list.findIndex(e => e.id === id)
        if (idx !== -1) {
          list[idx] = { ...list[idx], ...data }
          lsSet(key, list)
          break
        }
      }
      await fetchEmployees()
    } else {
      await updateDoc(doc(db, 'employees', id), data)
      await fetchEmployees()
    }
  }

  async function deleteEmployee(id) {
    if (isDemoMode()) {
      for (const dept of ['sales', 'service', 'management']) {
        const key = `employees_${dept}`
        const list = lsGet(key) || []
        const idx = list.findIndex(e => e.id === id)
        if (idx !== -1) {
          list[idx].active = false
          lsSet(key, list)
          break
        }
      }
      await fetchEmployees()
    } else {
      await updateDoc(doc(db, 'employees', id), { active: false })
      await fetchEmployees()
    }
  }

  return { employees, loading, fetchEmployees, addEmployee, updateEmployee, deleteEmployee }
})

// ════════════════════════════════════════════════════════
// Schedule Store
// ════════════════════════════════════════════════════════
export const useScheduleStore = defineStore('schedule', () => {
  const scheduleData = ref({})
  const cleaningData = ref({})
  const announcement = ref('')
  const loading = ref(false)

  async function fetchSchedule(year, month, department = 'sales') {
    loading.value = true
    try {
      if (isDemoMode()) {
        scheduleData.value = lsGet(`schedule_${department}_${year}_${month}`) || {}
        cleaningData.value = lsGet(`cleaning_${department}_${year}_${month}`) || {}
        announcement.value = lsGet(`announce_${department}_${year}_${month}`) || ''
      } else {
        const docId = `${department}_${year}_${month}`
        const docSnap = await getDoc(doc(db, 'schedules', docId))
        scheduleData.value = docSnap.exists() ? (docSnap.data().data || {}) : {}
        cleaningData.value = docSnap.exists() ? (docSnap.data().cleaningData || {}) : {}
        announcement.value = docSnap.exists() ? (docSnap.data().announcement || '') : ''
      }
    } catch (e) {
      console.error('取得排班資料失敗', e)
    } finally {
      loading.value = false
    }
  }

  async function saveSchedule(year, month, department = 'sales') {
    if (isDemoMode()) {
      lsSet(`schedule_${department}_${year}_${month}`, scheduleData.value)
      lsSet(`cleaning_${department}_${year}_${month}`, cleaningData.value)
      lsSet(`announce_${department}_${year}_${month}`, announcement.value)
    } else {
      const docId = `${department}_${year}_${month}`
      await setDoc(doc(db, 'schedules', docId), {
        data: scheduleData.value,
        cleaningData: cleaningData.value,
        announcement: announcement.value,
        updatedAt: new Date(),
        department, year, month
      })
    }
  }

  function setAnnouncement(text) { announcement.value = text }

  function setShift(employeeId, dateStr, shiftId) {
    if (!scheduleData.value[employeeId]) scheduleData.value[employeeId] = {}
    scheduleData.value[employeeId][dateStr] = shiftId
  }

  function getShift(employeeId, dateStr) {
    return scheduleData.value[employeeId]?.[dateStr] || ''
  }

  function setCleaningAssignment(areaId, empId) {
    cleaningData.value[areaId] = empId
  }

  function getCleaningAssignment(areaId) {
    return cleaningData.value[areaId] || ''
  }

  return {
    scheduleData, cleaningData, announcement, loading,
    fetchSchedule, saveSchedule,
    setShift, getShift,
    setCleaningAssignment, getCleaningAssignment,
    setAnnouncement
  }
})

// ════════════════════════════════════════════════════════
// Holiday Store
// ════════════════════════════════════════════════════════
export const useHolidayStore = defineStore('holidays', () => {
  const holidays = ref({})
  const loading = ref(false)

  async function fetchHolidays(year) {
    loading.value = true
    try {
      if (isDemoMode()) {
        holidays.value = lsGet(`holidays_${year}`) || {}
      } else {
        const docRef = doc(db, 'holidays', String(year))
        const docSnap = await getDoc(docRef)
        holidays.value = docSnap.exists() ? (docSnap.data().data || {}) : {}
      }
    } catch (e) {
      console.error('取得假日資料失敗', e)
    } finally {
      loading.value = false
    }
  }

  async function initHolidays(year, defaultHolidays) {
    const versionKey = `holidays_version_${year}`
    const dataKey = `holidays_${year}`

    if (isDemoMode()) {
      const storedVersion = localStorage.getItem(versionKey)
      // 如果版本號不符（或沒有），強制重新初始化
      if (storedVersion !== HOLIDAYS_DATA_VERSION || !lsGet(dataKey)) {
        const data = {}
        defaultHolidays.forEach(h => { data[h.date] = { name: h.name, type: h.type } })
        lsSet(dataKey, data)
        localStorage.setItem(versionKey, HOLIDAYS_DATA_VERSION)
        holidays.value = data
        console.log(`[假日] 已更新至版本 ${HOLIDAYS_DATA_VERSION}`)
      } else {
        holidays.value = lsGet(dataKey)
      }
    } else {
      const docRef = doc(db, 'holidays', String(year))
      const docSnap = await getDoc(docRef)
      if (!docSnap.exists()) {
        const data = {}
        defaultHolidays.forEach(h => { data[h.date] = { name: h.name, type: h.type } })
        await setDoc(docRef, { data, year, version: HOLIDAYS_DATA_VERSION })
        holidays.value = data
      } else {
        // 如果 Firestore 資料版本舊，更新它
        const saved = docSnap.data()
        if (saved.version !== HOLIDAYS_DATA_VERSION) {
          const data = {}
          defaultHolidays.forEach(h => { data[h.date] = { name: h.name, type: h.type } })
          await setDoc(docRef, { data, year, version: HOLIDAYS_DATA_VERSION })
          holidays.value = data
          console.log(`[假日] Firestore 已更新至版本 ${HOLIDAYS_DATA_VERSION}`)
        }
      }
    }
  }

  async function addHoliday(dateStr, name, type = 'custom') {
    holidays.value[dateStr] = { name, type }
    const year = dateStr.substring(0, 4)
    if (isDemoMode()) {
      lsSet(`holidays_${year}`, holidays.value)
    } else {
      await updateDoc(doc(db, 'holidays', year), { [`data.${dateStr}`]: { name, type } })
    }
  }

  async function removeHoliday(dateStr) {
    delete holidays.value[dateStr]
    const year = dateStr.substring(0, 4)
    if (isDemoMode()) {
      lsSet(`holidays_${year}`, holidays.value)
    } else {
      const docRef = doc(db, 'holidays', year)
      const snap = await getDoc(docRef)
      if (snap.exists()) {
        const data = snap.data().data || {}
        delete data[dateStr]
        await setDoc(docRef, { data, year: parseInt(year) })
      }
    }
  }

  function isHoliday(dateStr) { return !!holidays.value[dateStr] }
  function getHoliday(dateStr) { return holidays.value[dateStr] || null }

  return { holidays, loading, fetchHolidays, initHolidays, addHoliday, removeHoliday, isHoliday, getHoliday }
})

// ════════════════════════════════════════════════════════
// Cleaning Area Store
// ════════════════════════════════════════════════════════
const DEFAULT_CLEANING_AREAS = [
  { id: 'area_1', name: '展廳地面', order: 0 },
  { id: 'area_2', name: '廁所', order: 1 },
  { id: 'area_3', name: '展示車清潔', order: 2 },
  { id: 'area_4', name: '休息室', order: 3 },
  { id: 'area_5', name: '停車場', order: 4 },
]

export const useCleaningAreaStore = defineStore('cleaningAreas', () => {
  const areas = ref([])
  const loading = ref(false)

  async function fetchAreas() {
    loading.value = true
    try {
      if (isDemoMode()) {
        const saved = lsGet('cleaningAreas')
        if (saved) {
          areas.value = saved
        } else {
          areas.value = DEFAULT_CLEANING_AREAS
          lsSet('cleaningAreas', DEFAULT_CLEANING_AREAS)
        }
      } else {
        const q = query(collection(db, 'cleaningAreas'), orderBy('order'))
        const snapshot = await getDocs(q)
        areas.value = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      }
    } catch (e) {
      console.error('取得清掃區域失敗', e)
    } finally {
      loading.value = false
    }
  }

  async function addArea(name) {
    const order = areas.value.length
    if (isDemoMode()) {
      const newArea = { id: 'area_' + Date.now(), name: name.trim(), order }
      const list = [...areas.value, newArea]
      lsSet('cleaningAreas', list)
      areas.value = list
    } else {
      const docRef = doc(collection(db, 'cleaningAreas'))
      await setDoc(docRef, { name: name.trim(), order })
      await fetchAreas()
    }
  }

  async function updateArea(id, name) {
    if (isDemoMode()) {
      const list = areas.value.map(a => a.id === id ? { ...a, name: name.trim() } : a)
      lsSet('cleaningAreas', list)
      areas.value = list
    } else {
      await updateDoc(doc(db, 'cleaningAreas', id), { name: name.trim() })
      areas.value = areas.value.map(a => a.id === id ? { ...a, name: name.trim() } : a)
    }
  }

  async function removeArea(id) {
    if (isDemoMode()) {
      const list = areas.value.filter(a => a.id !== id)
      lsSet('cleaningAreas', list)
      areas.value = list
    } else {
      await deleteDoc(doc(db, 'cleaningAreas', id))
      areas.value = areas.value.filter(a => a.id !== id)
    }
  }

  return { areas, loading, fetchAreas, addArea, updateArea, removeArea }
})

// ════════════════════════════════════════════════════════
// Settings Store（公司名稱等系統設定）
// ════════════════════════════════════════════════════════
export const useSettingsStore = defineStore('settings', () => {
  const companyName = ref('我的公司')
  const compensatoryEnabled = ref(false)
  const loading = ref(false)

  async function fetchSettings() {
    loading.value = true
    try {
      if (isDemoMode()) {
        const saved = lsGet('settings_general')
        if (saved?.companyName) companyName.value = saved.companyName
        if (saved?.compensatoryEnabled !== undefined) compensatoryEnabled.value = saved.compensatoryEnabled
      } else {
        const docSnap = await getDoc(doc(db, 'settings', 'general'))
        if (docSnap.exists()) {
          companyName.value = docSnap.data().companyName || '我的公司'
          compensatoryEnabled.value = docSnap.data().compensatoryEnabled ?? false
        }
      }
    } catch (e) {
      console.error('取得設定失敗', e)
    } finally {
      loading.value = false
    }
  }

  async function saveSettings({ companyName: name, compensatoryEnabled: comp }) {
    companyName.value = name.trim()
    compensatoryEnabled.value = comp
    const data = { companyName: name.trim(), compensatoryEnabled: comp }
    if (isDemoMode()) {
      lsSet('settings_general', data)
    } else {
      await setDoc(doc(db, 'settings', 'general'), data, { merge: true })
    }
  }

  return { companyName, compensatoryEnabled, loading, fetchSettings, saveSettings }
})

// ════════════════════════════════════════════════════════
// Department Store（部門 CRUD）
// ════════════════════════════════════════════════════════
const DEFAULT_DEPARTMENTS = [
  { id: 'dept_default', name: '業務部', order: 0, active: true },
]

export const useDepartmentStore = defineStore('departments', () => {
  const departments = ref([])
  const loading = ref(false)

  async function fetchDepartments() {
    loading.value = true
    try {
      if (isDemoMode()) {
        const saved = lsGet('departments')
        if (saved && saved.length > 0) {
          departments.value = saved.filter(d => d.active !== false)
        } else {
          departments.value = DEFAULT_DEPARTMENTS
          lsSet('departments', DEFAULT_DEPARTMENTS)
        }
      } else {
        const q = query(collection(db, 'departments'), orderBy('order'))
        const snap = await getDocs(q)
        let depts = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.active !== false)
        if (depts.length === 0) {
          const docRef = doc(collection(db, 'departments'))
          await setDoc(docRef, { name: '業務部', order: 0, active: true })
          depts = [{ id: docRef.id, name: '業務部', order: 0, active: true }]
        }
        departments.value = depts
      }
    } catch (e) {
      console.error('取得部門失敗', e)
    } finally {
      loading.value = false
    }
  }

  async function addDepartment(name) {
    const order = departments.value.length
    if (isDemoMode()) {
      const newDept = { id: 'dept_' + Date.now(), name: name.trim(), order, active: true }
      const all = [...departments.value, newDept]
      lsSet('departments', all)
      departments.value = all
    } else {
      const docRef = doc(collection(db, 'departments'))
      await setDoc(docRef, { name: name.trim(), order, active: true })
      await fetchDepartments()
    }
  }

  async function updateDepartment(id, name) {
    if (isDemoMode()) {
      departments.value = departments.value.map(d => d.id === id ? { ...d, name: name.trim() } : d)
      lsSet('departments', departments.value)
    } else {
      await updateDoc(doc(db, 'departments', id), { name: name.trim() })
      departments.value = departments.value.map(d => d.id === id ? { ...d, name: name.trim() } : d)
    }
  }

  async function removeDepartment(id) {
    if (departments.value.length <= 1) return
    if (isDemoMode()) {
      departments.value = departments.value.filter(d => d.id !== id)
      lsSet('departments', departments.value)
    } else {
      await updateDoc(doc(db, 'departments', id), { active: false })
      departments.value = departments.value.filter(d => d.id !== id)
    }
  }

  return { departments, loading, fetchDepartments, addDepartment, updateDepartment, removeDepartment }
})
