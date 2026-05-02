// ========== 本機試用模式 (Local Demo Mode) ==========
// 當 Firebase 尚未設定時，使用 localStorage 代替 Firestore
// 所有資料存在瀏覽器 localStorage，關閉瀏覽器不會消失

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import {
  doc, getDoc, setDoc, collection, getDocs,
  updateDoc, deleteDoc, query, orderBy,
  serverTimestamp, runTransaction
} from 'firebase/firestore'
import { auth, db, secondaryAuth } from '../firebase.js'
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

  // 建立員工帳號（合成 email = empNo@punch.local，PIN 為密碼）
  async function createEmployeeAccount(empNo, pin, { name, role, department, empId }) {
    if (isDemoMode()) throw new Error('試用模式不支援建立帳號，請使用正式 Firebase 專案')
    const email = `${empNo.toLowerCase()}@punch.local`
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, pin)
    const newUid = cred.user.uid
    await signOut(secondaryAuth)
    await setDoc(doc(db, 'users', newUid), {
      name, role: role || 'employee', department, empNo,
      createdAt: new Date(),
    })
    if (empId) await updateDoc(doc(db, 'employees', empId), { authUid: newUid })
    return newUid
  }

  // 以員工編號 + PIN 登入（打卡頁專用）
  async function loginByEmpNo(empNo, pin) {
    const email = `${empNo.toLowerCase()}@punch.local`
    const result = await signInWithEmailAndPassword(auth, email, pin)
    await fetchUserProfile(result.user.uid)
    return result
  }

  return {
    user, userProfile, loading,
    isAdmin, isSupervisor, isEmployee,
    initAuth, login, loginByEmpNo, demoLogin, logout, fetchUserProfile,
    createEmployeeAccount,
    isDemoMode: computed(() => isDemoMode())
  }
})

// ════════════════════════════════════════════════════════
// Employee Store
// ════════════════════════════════════════════════════════
export const useEmployeeStore = defineStore('employees', () => {
  const employees = ref([])
  const loading = ref(false)
  const _lastDept = ref('sales')  // 記住最後查詢的部門

  async function fetchEmployees(department = _lastDept.value, includeInactive = false) {
    _lastDept.value = department
    loading.value = true
    try {
      if (isDemoMode()) {
        const all = lsGet(`employees_${department}`) || []
        employees.value = includeInactive ? all : all.filter(e => e.active !== false)
      } else {
        const q = query(collection(db, 'employees'), orderBy('name'))
        const snapshot = await getDocs(q)
        employees.value = snapshot.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(e => e.department === department && (includeInactive || e.active !== false))
      }
    } catch (e) {
      console.error('取得員工資料失敗', e)
    } finally {
      loading.value = false
    }
  }

  // 產生下一個員工編號（查全部員工取最大流水號 +1）
  async function generateNextEmpNo() {
    const settingsStore = useSettingsStore()
    const prefixEnabled = settingsStore.empNoPrefixEnabled
    const prefix = prefixEnabled ? (settingsStore.empNoPrefix || '').toUpperCase() : ''
    let maxNum = 0
    const extractNum = (empNo) => {
      if (!empNo) return 0
      const numStr = prefix ? empNo.replace(new RegExp('^' + prefix, 'i'), '') : empNo
      const n = parseInt(numStr, 10)
      return isNaN(n) ? 0 : n
    }
    if (isDemoMode()) {
      employees.value.forEach(e => { maxNum = Math.max(maxNum, extractNum(e.empNo)) })
    } else {
      const snap = await getDocs(collection(db, 'employees'))
      snap.docs.forEach(d => { maxNum = Math.max(maxNum, extractNum(d.data().empNo)) })
    }
    return prefix + String(maxNum + 1).padStart(4, '0')
  }

  async function addEmployee(data) {
    const { pin, ...empData } = data  // PIN 不儲存至 Firestore

    if (isDemoMode()) {
      const key = `employees_${empData.department}`
      const list = lsGet(key) || []
      const newEmp = { ...empData, id: 'emp_' + Date.now(), active: true, createdAt: new Date().toISOString() }
      list.push(newEmp)
      lsSet(key, list)
      await fetchEmployees(empData.department)
      return
    }

    const docRef = doc(collection(db, 'employees'))
    await setDoc(docRef, { ...empData, active: true, createdAt: new Date() })

    if (pin && empData.empNo) {
      const authStore = useAuthStore()
      await authStore.createEmployeeAccount(empData.empNo, pin, {
        name: empData.name,
        role: 'employee',
        department: empData.department,
        empId: docRef.id,
      })
    }

    await fetchEmployees(empData.department)
  }

  async function updateEmployee(id, data) {
    if (isDemoMode()) {
      const key = `employees_${_lastDept.value}`
      const list = lsGet(key) || []
      const idx = list.findIndex(e => e.id === id)
      if (idx !== -1) { list[idx] = { ...list[idx], ...data }; lsSet(key, list) }
    } else {
      await updateDoc(doc(db, 'employees', id), data)
    }
    await fetchEmployees()
  }

  async function deleteEmployee(id) {
    if (isDemoMode()) {
      const key = `employees_${_lastDept.value}`
      const list = lsGet(key) || []
      const idx = list.findIndex(e => e.id === id)
      if (idx !== -1) { list[idx].active = false; lsSet(key, list) }
    } else {
      await updateDoc(doc(db, 'employees', id), { active: false })
    }
    await fetchEmployees()
  }

  async function activateEmployee(id) {
    if (isDemoMode()) {
      const key = `employees_${_lastDept.value}`
      const list = lsGet(key) || []
      const idx = list.findIndex(e => e.id === id)
      if (idx !== -1) { list[idx].active = true; lsSet(key, list) }
    } else {
      await updateDoc(doc(db, 'employees', id), { active: true })
    }
    await fetchEmployees(_lastDept.value, true)  // 保持顯示停用員工狀態
  }

  return { employees, loading, fetchEmployees, generateNextEmpNo, addEmployee, updateEmployee, deleteEmployee, activateEmployee }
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

  async function fetchScheduleRaw(year, month, department = 'sales') {
    try {
      if (isDemoMode()) {
        return lsGet(`schedule_${department}_${year}_${month}`) || {}
      } else {
        const docId = `${department}_${year}_${month}`
        const docSnap = await getDoc(doc(db, 'schedules', docId))
        return docSnap.exists() ? (docSnap.data().data || {}) : {}
      }
    } catch (e) {
      console.error('取得排班資料失敗', e)
      return {}
    }
  }

  return {
    scheduleData, cleaningData, announcement, loading,
    fetchSchedule, fetchScheduleRaw, saveSchedule,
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
// Shift Store（班別自訂）
// ════════════════════════════════════════════════════════
const SYSTEM_SHIFTS = [
  { id: 'off',   name: '休假', shortName: '休', color: '#616161', bgColor: '#F5F5F5', timeRange: '', order: 98, isSystem: true },
  { id: 'leave', name: '請假', shortName: '假', color: '#AD1457', bgColor: '#FCE4EC', timeRange: '', order: 99, isSystem: true },
]
const DEFAULT_SHIFTS = [
  { id: 'shift1', name: '1班', shortName: '1', color: '#1565C0', bgColor: '#E3F2FD', timeRange: '', order: 0, isSystem: false, active: true },
  { id: 'shift2', name: '2班', shortName: '2', color: '#4527A0', bgColor: '#EDE7F6', timeRange: '', order: 1, isSystem: false, active: true },
  { id: 'shift3', name: '3班', shortName: '3', color: '#E65100', bgColor: '#FFF8E1', timeRange: '', order: 2, isSystem: false, active: true },
]

export const useShiftStore = defineStore('shifts', () => {
  const customShifts = ref([])
  const loading = ref(false)

  const allShifts = computed(() => [...customShifts.value, ...SYSTEM_SHIFTS])
  const activeShifts = computed(() => customShifts.value.filter(s => s.active !== false))
  const shiftsMap = computed(() => {
    const map = {}
    allShifts.value.forEach(s => { map[s.id] = s })
    return map
  })

  function getShift(id) {
    return shiftsMap.value[id] || null
  }

  async function fetchShifts() {
    loading.value = true
    try {
      if (isDemoMode()) {
        const saved = lsGet('shifts_custom')
        customShifts.value = saved ?? DEFAULT_SHIFTS.map(s => ({ ...s }))
      } else {
        const snap = await getDocs(collection(db, 'shifts'))
        if (snap.empty) {
          // 初次使用：把預設班別寫進 Firestore
          const defaults = DEFAULT_SHIFTS.map(s => ({ ...s }))
          await Promise.all(defaults.map(s => setDoc(doc(db, 'shifts', s.id), s)))
          customShifts.value = defaults
        } else {
          customShifts.value = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
        }
      }
    } catch (e) {
      console.error('取得班別失敗', e)
      customShifts.value = DEFAULT_SHIFTS.map(s => ({ ...s }))
    } finally {
      loading.value = false
    }
  }

  async function addShift(data) {
    const newId = 'shift_' + Date.now()
    const shift = {
      id: newId,
      name: data.name.trim(),
      shortName: data.shortName?.trim() || data.name.trim().charAt(0),
      color: data.color || '#1565C0',
      bgColor: data.bgColor || '#E3F2FD',
      timeRange: data.timeRange || '',
      order: customShifts.value.length,
      isSystem: false,
      active: true,
    }
    if (isDemoMode()) {
      const list = [...customShifts.value, shift]
      lsSet('shifts_custom', list)
      customShifts.value = list
    } else {
      await setDoc(doc(db, 'shifts', newId), shift)
      customShifts.value = [...customShifts.value, shift]
    }
    return shift
  }

  async function updateShift(id, data) {
    const updated = { ...data }
    if (isDemoMode()) {
      const list = customShifts.value.map(s => s.id === id ? { ...s, ...updated } : s)
      lsSet('shifts_custom', list)
      customShifts.value = list
    } else {
      // setDoc + merge 確保文件不存在時也能寫入
      await setDoc(doc(db, 'shifts', id), updated, { merge: true })
      customShifts.value = customShifts.value.map(s => s.id === id ? { ...s, ...updated } : s)
    }
  }

  async function removeShift(id) {
    if (isDemoMode()) {
      const list = customShifts.value.filter(s => s.id !== id)
      lsSet('shifts_custom', list)
      customShifts.value = list
    } else {
      await deleteDoc(doc(db, 'shifts', id))
      customShifts.value = customShifts.value.filter(s => s.id !== id)
    }
  }

  return { customShifts, allShifts, activeShifts, shiftsMap, loading, fetchShifts, addShift, updateShift, removeShift, getShift }
})

// ════════════════════════════════════════════════════════
// Settings Store（公司名稱等系統設定）
// ════════════════════════════════════════════════════════
export const useSettingsStore = defineStore('settings', () => {
  const companyName          = ref('我的公司')
  const compensatoryEnabled  = ref(false)
  const minDutyStaff         = ref(0)
  const empNoPrefixEnabled   = ref(false)
  const empNoPrefix          = ref('A')
  const timelineStartHour    = ref(6)   // 時間軸起始小時（0-23），預設 06:00
  const timelineEndHour      = ref(6)   // 時間軸結束小時（0-23），與起始相同 = 24h 整天
  const loading = ref(false)

  async function fetchSettings() {
    loading.value = true
    try {
      if (isDemoMode()) {
        const saved = lsGet('settings_general')
        if (saved?.companyName) companyName.value = saved.companyName
        if (saved?.compensatoryEnabled !== undefined) compensatoryEnabled.value = saved.compensatoryEnabled
        if (saved?.minDutyStaff !== undefined) minDutyStaff.value = saved.minDutyStaff
        if (saved?.empNoPrefixEnabled !== undefined) empNoPrefixEnabled.value = saved.empNoPrefixEnabled
        if (saved?.empNoPrefix !== undefined) empNoPrefix.value = saved.empNoPrefix
        if (saved?.timelineStartHour !== undefined) timelineStartHour.value = saved.timelineStartHour
        if (saved?.timelineEndHour   !== undefined) timelineEndHour.value   = saved.timelineEndHour
      } else {
        const docSnap = await getDoc(doc(db, 'settings', 'general'))
        if (docSnap.exists()) {
          const d = docSnap.data()
          companyName.value         = d.companyName || '我的公司'
          compensatoryEnabled.value = d.compensatoryEnabled ?? false
          minDutyStaff.value        = d.minDutyStaff ?? 0
          empNoPrefixEnabled.value  = d.empNoPrefixEnabled ?? false
          empNoPrefix.value         = d.empNoPrefix ?? 'A'
          timelineStartHour.value   = d.timelineStartHour ?? 6
          timelineEndHour.value     = d.timelineEndHour   ?? 6
        }
      }
    } catch (e) {
      console.error('取得設定失敗', e)
    } finally {
      loading.value = false
    }
  }

  async function saveSettings({ companyName: name, compensatoryEnabled: comp, minDutyStaff: minStaff,
    empNoPrefixEnabled: prefixEnabled, empNoPrefix: prefix,
    timelineStartHour: tlStart, timelineEndHour: tlEnd }) {
    companyName.value         = name.trim()
    compensatoryEnabled.value = comp
    minDutyStaff.value        = minStaff ?? 0
    empNoPrefixEnabled.value  = prefixEnabled ?? false
    empNoPrefix.value         = prefix ?? 'A'
    timelineStartHour.value   = tlStart ?? 6
    timelineEndHour.value     = tlEnd   ?? 6
    const data = {
      companyName: name.trim(), compensatoryEnabled: comp, minDutyStaff: minStaff ?? 0,
      empNoPrefixEnabled: prefixEnabled ?? false, empNoPrefix: prefix ?? 'A',
      timelineStartHour: tlStart ?? 6, timelineEndHour: tlEnd ?? 6,
    }
    if (isDemoMode()) {
      lsSet('settings_general', data)
    } else {
      await setDoc(doc(db, 'settings', 'general'), data, { merge: true })
    }
  }

  return {
    companyName, compensatoryEnabled, minDutyStaff, empNoPrefixEnabled, empNoPrefix,
    timelineStartHour, timelineEndHour,
    loading, fetchSettings, saveSettings,
  }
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

// ════════════════════════════════════════════════════════
// Payroll Store（計薪核心）
// ════════════════════════════════════════════════════════
export const usePayrollStore = defineStore('payroll', () => {

  function calculate(employees, scheduleData, shifts, year, month, holidayMap, attendanceData = {}) {
    const shiftMap = {}
    shifts.forEach(s => { shiftMap[s.id] = s })

    const allDays = []
    const daysInMonth = new Date(year, month, 0).getDate()
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month - 1, d)
      const y = date.getFullYear()
      const m = String(date.getMonth() + 1).padStart(2, '0')
      const dd = String(date.getDate()).padStart(2, '0')
      const dateStr = `${y}-${m}-${dd}`
      allDays.push({ dateStr, dow: date.getDay(), isHol: !!holidayMap[dateStr] })
    }

    // 計算實際計薪分鐘（整數，避免浮點數累積誤差）
    const calcMins = (ci, co, brk = 0) => {
      if (!ci || !co) return 0
      const a = ci.toDate ? ci.toDate() : new Date(ci)
      const b = co.toDate ? co.toDate() : new Date(co)
      return Math.max(0, Math.floor((b - a) / 60000) - (Number(brk) || 0))
    }

    return employees.map(emp => {
      let workDays = 0, leaveDays = 0, holidayWork = 0
      let scheduledMinutes = 0  // 從班別定義累加（整數）
      let actualMinutes = 0     // 從打卡記錄累加（整數）
      let anomalyDays = 0       // 兼職：已排班但無打卡紀錄

      const isParttime = emp.employeeType === 'parttime'
      const empUid = emp.authUid || null
      const empAtt = empUid ? (attendanceData[empUid] || {}) : null

      allDays.forEach(({ dateStr, dow, isHol }) => {
        const shiftId = scheduleData[emp.id]?.[dateStr] || ''
        if (shiftId && shiftId !== 'off' && shiftId !== 'leave') {
          workDays++
          if (dow === 0 || dow === 6 || isHol) holidayWork++
          const s = shiftMap[shiftId]
          const shiftMins = s?.paidHours ? Math.round(Number(s.paidHours) * 60) : 0
          scheduledMinutes += shiftMins

          if (isParttime) {
            const rec = empAtt?.[dateStr]
            if (rec) {
              if (rec.totalMinutes != null && rec.totalMinutes > 0) {
                // 新格式（二段班）：直接使用計算好的合計分鐘
                actualMinutes += rec.totalMinutes
              } else if (rec.clockIn || rec.clockInManual) {
                // 舊格式：從打卡時間計算
                actualMinutes += calcMins(rec.clockIn, rec.clockOut, rec.breakMinutes)
              }
            } else if (empUid) {
              anomalyDays++  // 有帳號但沒打卡 → 異常
            } else {
              actualMinutes += shiftMins  // 無帳號：以排班時數計
            }
          }
        } else if (shiftId === 'leave') {
          leaveDays++
        }
      })

      const paidMinutesTotal = isParttime ? actualMinutes : scheduledMinutes
      const grossPay = isParttime
        ? Math.round(paidMinutesTotal / 60 * (emp.hourlyRate || 0))
        : (emp.monthlySalary || 0)

      return {
        empId: emp.id,
        empName: emp.name,
        employeeType: emp.employeeType || 'fulltime',
        monthlySalary: emp.monthlySalary || 0,
        hourlyRate: emp.hourlyRate || 0,
        workDays, leaveDays, holidayWork,
        paidMinutesTotal,  // 整數分鐘，無浮點數
        grossPay,
        anomalyDays,       // 兼職：需主管確認的天數
      }
    })
  }

  async function savePayroll(year, month, department, items) {
    const data = {
      year, month, department,
      calculatedAt: new Date().toISOString(),
      items,
    }
    if (isDemoMode()) {
      lsSet(`payroll_${department}_${year}_${month}`, data)
    } else {
      const docId = `${department}_${year}_${month}`
      await setDoc(doc(db, 'payrolls', docId), data)
    }
  }

  async function fetchPayroll(year, month, department) {
    try {
      if (isDemoMode()) {
        return lsGet(`payroll_${department}_${year}_${month}`)
      } else {
        const docId = `${department}_${year}_${month}`
        const docSnap = await getDoc(doc(db, 'payrolls', docId))
        return docSnap.exists() ? docSnap.data() : null
      }
    } catch (e) {
      console.error('取得薪資快照失敗', e)
      return null
    }
  }

  return { calculate, savePayroll, fetchPayroll }
})

// ════════════════════════════════════════════════════════
// Attendance Store（打卡系統）
// ════════════════════════════════════════════════════════
export const useAttendanceStore = defineStore('attendance', () => {

  // 台灣時間 YYYY-MM-DD
  function getTodayDate() {
    return new Date().toLocaleDateString('sv', { timeZone: 'Asia/Taipei' })
  }

  // 將 Firestore Timestamp 或 ISO 字串轉為 HH:MM 顯示
  function formatTs(ts) {
    if (!ts) return null
    const d = ts.toDate ? ts.toDate() : new Date(ts)
    return d.toLocaleTimeString('zh-TW', {
      timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false
    })
  }

  // 計算計薪分鐘（整數，避免浮點數）
  function calcPaidMinutes(clockIn, clockOut, breakMinutes = 0) {
    if (!clockIn || !clockOut) return 0
    const ci = clockIn.toDate ? clockIn.toDate() : new Date(clockIn)
    const co = clockOut.toDate ? clockOut.toDate() : new Date(clockOut)
    return Math.max(0, Math.floor((co - ci) / 60000) - (Number(breakMinutes) || 0))
  }

  // 取得今日打卡記錄
  async function fetchTodayRecord(uid, department) {
    const date = getTodayDate()
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth() + 1
    if (isDemoMode()) {
      return lsGet(`attendance_${department}_${year}_${month}`)?.data?.[uid]?.[date] || null
    }
    const snap = await getDoc(doc(db, 'attendances', `${department}_${year}_${month}`))
    return snap.exists() ? (snap.data()?.data?.[uid]?.[date] || null) : null
  }

  // 上班打卡（Transaction 防止重複）
  async function clockIn(uid, empName, department) {
    const date = getTodayDate()
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth() + 1

    if (isDemoMode()) {
      const key = `attendance_${department}_${year}_${month}`
      const stored = lsGet(key) || { data: {} }
      if (stored.data[uid]?.[date]?.clockIn) throw new Error('今日已打上班卡')
      if (!stored.data[uid]) stored.data[uid] = {}
      stored.data[uid][date] = { clockIn: new Date().toISOString(), clockOut: null, empName, note: '', breakMinutes: 0 }
      lsSet(key, stored)
      return
    }

    const docRef = doc(db, 'attendances', `${department}_${year}_${month}`)
    await runTransaction(db, async (txn) => {
      const snap = await txn.get(docRef)
      if (snap.exists() && snap.data()?.data?.[uid]?.[date]?.clockIn) {
        throw new Error('今日已打上班卡')
      }
      const record = { clockIn: serverTimestamp(), clockOut: null, empName, note: '', breakMinutes: 0 }
      if (!snap.exists()) {
        txn.set(docRef, { department, year, month, data: { [uid]: { [date]: record } } })
      } else {
        txn.update(docRef, { [`data.${uid}.${date}`]: record })
      }
    })
  }

  // 下班打卡
  async function clockOut(uid, department) {
    const date = getTodayDate()
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth() + 1

    if (isDemoMode()) {
      const key = `attendance_${department}_${year}_${month}`
      const stored = lsGet(key)
      if (!stored?.data?.[uid]?.[date]?.clockIn) throw new Error('尚未打上班卡')
      if (stored.data[uid][date].clockOut) throw new Error('今日已打下班卡')
      stored.data[uid][date].clockOut = new Date().toISOString()
      lsSet(key, stored)
      return
    }

    const docRef = doc(db, 'attendances', `${department}_${year}_${month}`)
    const snap = await getDoc(docRef)
    const record = snap.data()?.data?.[uid]?.[date]
    if (!record?.clockIn) throw new Error('尚未打上班卡')
    if (record?.clockOut) throw new Error('今日已打下班卡')
    await updateDoc(docRef, { [`data.${uid}.${date}.clockOut`]: serverTimestamp() })
  }

  // 取得整月考勤資料（主管用）
  async function fetchMonthlyAttendance(department, year, month) {
    if (isDemoMode()) {
      return lsGet(`attendance_${department}_${year}_${month}`)?.data || {}
    }
    const snap = await getDoc(doc(db, 'attendances', `${department}_${year}_${month}`))
    return snap.exists() ? (snap.data()?.data || {}) : {}
  }

  // 主管手動補打卡
  async function manualEntry(uid, empName, department, date, clockInStr, clockOutStr, note = '', breakMinutes = 0) {
    const [yearStr, monthStr] = date.split('-')
    const year = Number(yearStr)
    const month = Number(monthStr)
    const record = {
      clockIn: null, clockOut: null,
      clockInManual: clockInStr || null,
      clockOutManual: clockOutStr || null,
      empName, note,
      breakMinutes: Number(breakMinutes) || 0,
    }
    if (isDemoMode()) {
      const key = `attendance_${department}_${year}_${month}`
      const stored = lsGet(key) || { data: {} }
      if (!stored.data[uid]) stored.data[uid] = {}
      stored.data[uid][date] = record
      lsSet(key, stored)
      return
    }
    const docRef = doc(db, 'attendances', `${department}_${year}_${month}`)
    const snap = await getDoc(docRef)
    if (!snap.exists()) {
      await setDoc(docRef, { department, year, month, data: { [uid]: { [date]: record } } })
    } else {
      await updateDoc(docRef, { [`data.${uid}.${date}`]: record })
    }
  }

  return {
    getTodayDate, formatTs, calcPaidMinutes,
    fetchTodayRecord, clockIn, clockOut,
    fetchMonthlyAttendance, manualEntry
  }
})

// 二段班模組（獨立 store，從 splitShift.js 匯入）
export { useSplitShiftStore } from './splitShift.js'
