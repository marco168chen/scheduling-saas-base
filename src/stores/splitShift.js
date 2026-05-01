/**
 * 二段班（兩頭班）打卡核心模組
 *
 * Firestore Collection: punch_sessions
 * Document ID: {uid}_{shiftDate}   例如 "abc123_2026-05-02"
 *
 * 文件結構（使用具名 map 欄位而非 array，因為 serverTimestamp 不支援陣列內使用）：
 * {
 *   uid, empName, department, shiftType, shiftDate, status,
 *   seg1: { clockIn: Timestamp, clockOut: Timestamp|null, minutes: number|null },
 *   seg2: { clockIn: Timestamp|null, clockOut: Timestamp|null, minutes: number|null } | null,
 *   lastPunchAt: Timestamp, totalMinutes: number
 * }
 *
 * 狀態機：
 *   idle → in_seg1 → break → in_seg2 → done  （二段班）
 *   idle → in_seg1 → done                     （單班）
 *
 * 跨日防呆：00:00–SHIFT_CUTOFF_HOUR 的打卡歸屬前一工作日
 * 防連點：同一員工 3 分鐘內重複打卡拋出倒數提示
 */

import { defineStore } from 'pinia'
import {
  doc, getDoc, setDoc, updateDoc, serverTimestamp, runTransaction
} from 'firebase/firestore'
import { db } from '../firebase.js'

// ── 常數 ─────────────────────────────────────────────────
const SHIFT_CUTOFF_HOUR = 6      // 00:00–05:59 歸屬前一個工作日
const ANTI_SPAM_MS = 3 * 60 * 1000   // 3 分鐘防連點

// ── Demo Mode 工具 ────────────────────────────────────────
function isDemoMode() { return localStorage.getItem('demoMode') === 'true' }
function lsGet(key, fb = null) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fb }
  catch { return fb }
}
function lsSet(key, val) { localStorage.setItem(key, JSON.stringify(val)) }

// ════════════════════════════════════════════════════════
export const useSplitShiftStore = defineStore('splitShift', () => {

  // ── 台灣時間 Date（避免時區影響日期判斷）────────────
  function getNowTW() {
    return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }))
  }

  /**
   * 計算班別日（shiftDate）
   * 00:00–SHIFT_CUTOFF_HOUR 打卡 → 歸屬前一個工作日
   */
  function calcShiftDate(now = getNowTW()) {
    const hour = now.getHours()
    if (hour < SHIFT_CUTOFF_HOUR) {
      const prev = new Date(now)
      prev.setDate(prev.getDate() - 1)
      return prev.toLocaleDateString('sv', { timeZone: 'Asia/Taipei' })
    }
    return now.toLocaleDateString('sv', { timeZone: 'Asia/Taipei' })
  }

  function lsKey(uid, shiftDate) { return `punch_session_${uid}_${shiftDate}` }

  // ── Timestamp 或 ISO 字串 → Date ──────────────────────
  function toDate(ts) {
    if (!ts) return null
    return ts.toDate ? ts.toDate() : new Date(ts)
  }

  // ── 計算分鐘數（從已知 clockIn 到現在）────────────────
  function minsFromNow(clockIn) {
    const ci = toDate(clockIn)
    if (!ci) return null
    return Math.max(0, Math.floor((Date.now() - ci.getTime()) / 60000))
  }

  // ── 防連點檢查 ────────────────────────────────────────
  function checkAntiSpam(lastPunchAt) {
    if (!lastPunchAt) return
    const last = toDate(lastPunchAt)
    if (!last) return
    const elapsed = Date.now() - last.getTime()
    if (elapsed < ANTI_SPAM_MS) {
      const remain = Math.ceil((ANTI_SPAM_MS - elapsed) / 1000)
      throw new Error(`操作過於頻繁，請 ${remain} 秒後再試`)
    }
  }

  // ── 狀態合法性驗證 ────────────────────────────────────
  function validateTransition(status) {
    if (status === 'done') throw new Error('今日班別已結束，無法繼續打卡')
    if (!['idle', 'in_seg1', 'break', 'in_seg2'].includes(status)) {
      throw new Error(`打卡狀態異常：${status}`)
    }
  }

  /**
   * 取得員工當日 Session
   */
  async function fetchSession(uid, shiftDate = null) {
    const sd = shiftDate || calcShiftDate()
    if (isDemoMode()) return lsGet(lsKey(uid, sd))
    const snap = await getDoc(doc(db, 'punch_sessions', `${uid}_${sd}`))
    return snap.exists() ? snap.data() : null
  }

  /**
   * 核心打卡（狀態機 + 防連點 + 跨日）
   */
  async function punch({ uid, empName, department, shiftType = 'single' }) {
    const shiftDate = calcShiftDate()
    const nowISO = new Date().toISOString()   // 客戶端時間（月份彙整與 Demo 用）

    // ── Demo Mode ─────────────────────────────────────
    if (isDemoMode()) {
      const key = lsKey(uid, shiftDate)
      const sess = lsGet(key) || newSession(uid, empName, department, shiftType, shiftDate)
      checkAntiSpam(sess.lastPunchAt)
      const updated = applyPunchDemo(sess, shiftType, nowISO)
      updated.lastPunchAt = nowISO
      lsSet(key, updated)
      return updated
    }

    // ── Firestore Transaction ─────────────────────────
    const sessionRef = doc(db, 'punch_sessions', `${uid}_${shiftDate}`)

    return await runTransaction(db, async (txn) => {
      const snap = await txn.get(sessionRef)
      const existing = snap.exists() ? snap.data() : null
      const status = existing?.status ?? 'idle'

      checkAntiSpam(existing?.lastPunchAt)
      validateTransition(status)

      // 依狀態決定要寫入的欄位（使用 serverTimestamp 安全的具名欄位）
      if (!existing) {
        // 首次打卡：建立新文件
        txn.set(sessionRef, {
          uid, empName, department, shiftType, shiftDate,
          status: 'in_seg1',
          seg1: { clockIn: serverTimestamp(), clockOut: null, minutes: null },
          seg2: null,
          lastPunchAt: serverTimestamp(),
          totalMinutes: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      } else {
        const update = buildFirestoreUpdate(existing, shiftType)
        update.lastPunchAt = serverTimestamp()
        update.updatedAt = serverTimestamp()
        txn.update(sessionRef, update)
      }

      // 同步月份彙整（供考勤頁讀取，使用客戶端時間）
      const finalStatus = existing ? nextStatus(existing.status, existing.shiftType ?? shiftType) : 'in_seg1'
      syncMonthlyDoc(txn, uid, empName, department, shiftDate, existing, finalStatus, shiftType, nowISO)

      // 回傳預期狀態（transaction commit 後 Firestore 才會有真實 Timestamp，
      // 這裡回傳客戶端版本讓 UI 立即更新）
      return buildClientSession(existing, uid, empName, department, shiftType, shiftDate, nowISO)
    })
  }

  // ── 計算下一個 status ─────────────────────────────────
  function nextStatus(current, shiftType) {
    if (current === 'idle')    return 'in_seg1'
    if (current === 'in_seg1') return shiftType === 'split' ? 'break' : 'done'
    if (current === 'break')   return 'in_seg2'
    if (current === 'in_seg2') return 'done'
    return current
  }

  // ── Firestore update object（dot-notation，支援 serverTimestamp）──
  function buildFirestoreUpdate(session, shiftType) {
    const { status } = session
    switch (status) {
      case 'in_seg1': {
        const mins = minsFromNow(session.seg1?.clockIn)
        const next = shiftType === 'split' ? 'break' : 'done'
        return {
          status: next,
          'seg1.clockOut': serverTimestamp(),
          'seg1.minutes': mins,
          ...(next === 'done' ? { totalMinutes: mins ?? 0 } : {}),
        }
      }
      case 'break':
        return {
          status: 'in_seg2',
          seg2: { clockIn: serverTimestamp(), clockOut: null, minutes: null },
        }
      case 'in_seg2': {
        const mins = minsFromNow(session.seg2?.clockIn)
        return {
          status: 'done',
          'seg2.clockOut': serverTimestamp(),
          'seg2.minutes': mins,
          totalMinutes: (session.seg1?.minutes ?? 0) + (mins ?? 0),
        }
      }
      default:
        throw new Error(`無法從狀態 ${status} 更新`)
    }
  }

  // ── Demo Mode：直接操作 JS 物件 ───────────────────────
  function applyPunchDemo(sess, shiftType, nowISO) {
    const s = JSON.parse(JSON.stringify(sess))
    const { status } = s
    switch (status) {
      case 'idle':
        s.status = 'in_seg1'
        s.shiftType = shiftType
        s.seg1 = { clockIn: nowISO, clockOut: null, minutes: null }
        s.seg2 = null
        s.totalMinutes = 0
        break
      case 'in_seg1': {
        const mins = minsFromNow(s.seg1.clockIn)
        s.seg1.clockOut = nowISO
        s.seg1.minutes = mins
        s.status = shiftType === 'split' ? 'break' : 'done'
        if (s.status === 'done') s.totalMinutes = mins ?? 0
        break
      }
      case 'break':
        s.status = 'in_seg2'
        s.seg2 = { clockIn: nowISO, clockOut: null, minutes: null }
        break
      case 'in_seg2': {
        const mins = minsFromNow(s.seg2.clockIn)
        s.seg2.clockOut = nowISO
        s.seg2.minutes = mins
        s.totalMinutes = (s.seg1?.minutes ?? 0) + (mins ?? 0)
        s.status = 'done'
        break
      }
    }
    return s
  }

  // ── 初始 session 物件 ─────────────────────────────────
  function newSession(uid, empName, department, shiftType, shiftDate) {
    return { uid, empName, department, shiftType, shiftDate, status: 'idle', seg1: null, seg2: null, lastPunchAt: null, totalMinutes: 0 }
  }

  // ── 回傳給 UI 的客戶端版本 Session（transaction 立即可用）──
  function buildClientSession(existing, uid, empName, department, shiftType, shiftDate, nowISO) {
    const base = existing ?? newSession(uid, empName, department, shiftType, shiftDate)
    return applyPunchDemo({ ...base }, existing?.shiftType ?? shiftType, nowISO)
  }

  /**
   * 同步月份彙整文件（讓舊考勤頁可直接讀到資料）
   * 使用客戶端 ISO 時間字串（精度足夠顯示用途）
   */
  function syncMonthlyDoc(txn, uid, empName, department, shiftDate, existing, finalStatus, shiftType, nowISO) {
    const [year, month] = shiftDate.split('-').map(Number)
    const monthlyRef = doc(db, 'attendances', `${department}_${year}_${month}`)

    // 根據狀態轉移重建 seg1/seg2 快照
    let seg1 = existing?.seg1 ? { ...existing.seg1 } : null
    let seg2 = existing?.seg2 ? { ...existing.seg2 } : null

    if (!existing) {
      seg1 = { clockIn: nowISO, clockOut: null, minutes: null }
    } else if (existing.status === 'in_seg1') {
      const mins = minsFromNow(existing.seg1?.clockIn)
      seg1 = { ...existing.seg1, clockOut: nowISO, minutes: mins }
    } else if (existing.status === 'break') {
      seg2 = { clockIn: nowISO, clockOut: null, minutes: null }
    } else if (existing.status === 'in_seg2') {
      const mins = minsFromNow(existing.seg2?.clockIn)
      seg2 = { ...existing.seg2, clockOut: nowISO, minutes: mins }
    }

    const totalMinutes = (seg1?.minutes ?? 0) + (seg2?.minutes ?? 0)

    txn.set(monthlyRef, {
      department, year, month,
      data: {
        [uid]: {
          [shiftDate]: {
            sessionId: `${uid}_${shiftDate}`,
            empName, shiftType,
            status: finalStatus,
            totalMinutes,
            seg1, seg2,
          }
        }
      }
    }, { merge: true })
  }

  /**
   * 主管補打卡（整筆覆寫）
   * segments: [{ clockIn: 'HH:MM', clockOut: 'HH:MM' }, ...]
   */
  async function manualEntry({ uid, empName, department, shiftDate, shiftType, segments, note = '' }) {
    const toISO = (dateStr, timeStr, addDay = false) => {
      if (!timeStr) return null
      const d = new Date(`${dateStr}T${timeStr}:00+08:00`)
      if (addDay) d.setDate(d.getDate() + 1)
      return d.toISOString()
    }

    const builtSegs = segments.map((seg, i) => {
      const ci = toISO(shiftDate, seg.clockIn)
      let co = toISO(shiftDate, seg.clockOut)
      if (ci && co && new Date(co) < new Date(ci)) {
        co = toISO(shiftDate, seg.clockOut, true)  // 跨日
      }
      const minutes = ci && co
        ? Math.max(0, Math.floor((new Date(co) - new Date(ci)) / 60000))
        : null
      return { clockIn: ci, clockOut: co, minutes }
    })

    const totalMinutes = builtSegs.reduce((a, s) => a + (s.minutes ?? 0), 0)
    const [seg1, seg2] = [builtSegs[0] ?? null, builtSegs[1] ?? null]

    const session = {
      uid, empName, department, shiftType, shiftDate,
      status: 'done',
      seg1, seg2,
      totalMinutes, lastPunchAt: null, note, manualEntry: true,
    }

    if (isDemoMode()) {
      lsSet(lsKey(uid, shiftDate), session)
      return session
    }

    const sessionRef = doc(db, 'punch_sessions', `${uid}_${shiftDate}`)
    await setDoc(sessionRef, { ...session, updatedAt: serverTimestamp() })

    const [year, month] = shiftDate.split('-').map(Number)
    const monthlyRef = doc(db, 'attendances', `${department}_${year}_${month}`)
    const summary = { sessionId: `${uid}_${shiftDate}`, empName, shiftType, status: 'done', totalMinutes, seg1, seg2, note, manualEntry: true }
    await setDoc(monthlyRef, { department, year, month, data: { [uid]: { [shiftDate]: summary } } }, { merge: true })

    return session
  }

  /**
   * 取得整月考勤（主管用）→ 讀月份彙整文件
   */
  async function fetchMonthlyAttendance(department, year, month) {
    if (isDemoMode()) {
      const result = {}
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key.startsWith('punch_session_')) continue
        const sess = lsGet(key)
        if (!sess || sess.department !== department) continue
        const [sy, sm] = sess.shiftDate.split('-').map(Number)
        if (sy !== year || sm !== month) continue
        if (!result[sess.uid]) result[sess.uid] = {}
        result[sess.uid][sess.shiftDate] = sess
      }
      return result
    }
    const snap = await getDoc(doc(db, 'attendances', `${department}_${year}_${month}`))
    return snap.exists() ? (snap.data()?.data ?? {}) : {}
  }

  // ── UI 輔助 ───────────────────────────────────────────

  /** session.seg1/seg2 → 陣列（供 v-for 使用）*/
  function getSegments(session) {
    if (!session) return []
    return [session.seg1, session.seg2].filter(Boolean)
  }

  function getStatusLabel(status) {
    return { idle: '未打卡', in_seg1: '第一段上班中', break: '休息中（空班）', in_seg2: '第二段上班中', done: '今日已完成' }[status] ?? '—'
  }

  function getNextActionLabel(status, shiftType = 'single') {
    if (status === 'done')    return null
    if (status === 'idle')    return '開始上班（第一段）'
    if (status === 'in_seg1') return shiftType === 'split' ? '第一段下班（去休息）' : '下班打卡'
    if (status === 'break')   return '開始上班（第二段）'
    if (status === 'in_seg2') return '第二段下班'
    return null
  }

  return {
    calcShiftDate,
    fetchSession,
    punch,
    manualEntry,
    fetchMonthlyAttendance,
    getSegments,
    getStatusLabel,
    getNextActionLabel,
    toDate,
  }
})
