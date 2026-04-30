import ExcelJS from 'exceljs'
import { SHIFT_TYPES } from './scheduleRules.js'
import { WEEKDAY_NAMES, toROCYear } from './holidays.js'

// Merge custom shifts with static SHIFT_TYPES fallback
function buildShiftMap(shifts) {
  if (!shifts || shifts.length === 0) return SHIFT_TYPES
  const map = {}
  shifts.forEach(s => { map[s.id] = s })
  return map
}

// 颜色常數（ExcelJS 用 argb 格式）
const C = {
  blue:     'FFD6E4F0',
  yellow:   'FFFFF3CD',
  red:      'FFFFD9D9',
  wkBg:     'FFEBF3FB',
  satBg:    'FFFEF9EE',
  sunBg:    'FFFFF3F3',
  holBg:    'FFFFE8E8',
  statYell: 'FFFFF9C4',
  statGrn:  'FFF0F9F0',
  cleanPurp:'FFEDE0F5',
  annPurp:  'FFE8D5F0',
  wkText:   'FF7A8A9A',
  satText:  'FFB45309',
  redText:  'FFDC2626',
  border:   'FFCCCCCC',
}

const thinBorder = {
  top:    { style: 'thin', color: { argb: C.border } },
  left:   { style: 'thin', color: { argb: C.border } },
  bottom: { style: 'thin', color: { argb: C.border } },
  right:  { style: 'thin', color: { argb: C.border } },
}

function fill(argb) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } }
}

export async function exportScheduleToExcel(
  employees,
  scheduleData,
  year,
  month,
  holidayMap,
  departmentName = '業務部',
  cleaningAreas = [],
  cleaningData = {},
  announcement = '',
  shifts = []
) {
  const SHIFT_MAP = buildShiftMap(shifts)
  const daysInMonth = new Date(year, month, 0).getDate()
  const days = []
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(new Date(year, month - 1, d))
  }
  const rocYear = toROCYear(year)

  // ExcelJS 欄索引（1-indexed）
  // Col 1: 姓名, Col 2..daysInMonth+1: 日期
  // 清掃欄固定在 col 8-9（= 日期第 7-8 天，設較寬欄寬，置中顯示）
  const LAST_DAY_COL = daysInMonth + 1
  const CLEAN_COL    = 8   // 日期第 7 天欄位，設寬欄顯示清掃區域
  const PERSON_COL   = 9   // 日期第 8 天欄位，設寬欄顯示負責人
  const LAST_COL     = LAST_DAY_COL

  const wb = new ExcelJS.Workbook()
  const sheetName = `${departmentName}_${rocYear}年${month}月`.slice(0, 31)
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: {
      paperSize: 9,             // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 },
    },
  })

  // ── 欄寬 ──────────────────────────────────────────────────
  ws.getColumn(1).width = 11
  for (let i = 0; i < daysInMonth; i++) {
    const col = 2 + i
    if (col === CLEAN_COL)       ws.getColumn(col).width = 11  // 清掃區域
    else if (col === PERSON_COL) ws.getColumn(col).width = 8   // 負責人
    else                         ws.getColumn(col).width = 3.2
  }

  let r = 1  // 目前列（1-indexed）

  // ── 標題列（跨欄置中） ────────────────────────────────────
  ws.mergeCells(r, 1, r, LAST_COL)
  const titleCell = ws.getCell(r, 1)
  titleCell.value     = `${departmentName} 排班表　民國 ${rocYear} 年 ${month} 月`
  titleCell.font      = { bold: true, size: 14 }
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getRow(r).height = 26
  r++

  // ── 日期數字列 ────────────────────────────────────────────
  ws.getRow(r).height = 20
  const hCell = ws.getCell(r, 1)
  hCell.value = '姓名'; hCell.font = { bold: true, size: 10 }
  hCell.fill = fill(C.blue); hCell.alignment = { horizontal: 'center', vertical: 'middle' }
  hCell.border = thinBorder

  days.forEach((date, i) => {
    const isHol = !!holidayMap[formatDate(date)]
    const dow   = date.getDay()
    const cell  = ws.getCell(r, 2 + i)
    cell.value  = date.getDate()
    cell.font   = { bold: true, size: 11 }
    cell.fill   = fill(isHol ? C.red : (dow === 0 || dow === 6) ? C.yellow : C.blue)
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.border = thinBorder
  })
  r++

  // ── 星期名稱列 ────────────────────────────────────────────
  ws.getRow(r).height = 16
  days.forEach((date, i) => {
    const isHol = !!holidayMap[formatDate(date)]
    const dow   = date.getDay()
    const cell  = ws.getCell(r, 2 + i)
    cell.value  = WEEKDAY_NAMES[dow]
    cell.font   = { size: 10, color: { argb: isHol || dow === 0 ? C.redText : dow === 6 ? C.satText : C.wkText } }
    cell.fill   = fill(isHol ? C.holBg : dow === 0 ? C.sunBg : dow === 6 ? C.satBg : C.wkBg)
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.border = thinBorder
  })
  r++

  // ── 員工列 ────────────────────────────────────────────────
  const statsMap = {}
  employees.forEach(emp => {
    ws.getRow(r).height = 14
    const nc = ws.getCell(r, 1)
    nc.value = emp.name; nc.font = { size: 10 }
    nc.alignment = { horizontal: 'left', vertical: 'middle' }
    nc.border = thinBorder

    let work = 0, off = 0, leave = 0, holidayWork = 0
    days.forEach((date, i) => {
      const dateStr = formatDate(date)
      const shiftId = scheduleData[emp.id]?.[dateStr] || ''
      const shift   = SHIFT_MAP[shiftId]
      const cell    = ws.getCell(r, 2 + i)
      cell.value    = shift ? shift.shortName : ''
      cell.font     = { size: 10 }
      cell.alignment = { horizontal: 'center', vertical: 'middle' }
      cell.border   = thinBorder

      const isHolWknd = date.getDay() === 0 || date.getDay() === 6 || !!holidayMap[dateStr]
      if (shiftId && shiftId !== 'off' && shiftId !== 'leave') { work++; if (isHolWknd) holidayWork++ }
      else if (shiftId === 'off')   off++
      else if (shiftId === 'leave') leave++
    })
    statsMap[emp.id] = { work, off, leave, holidayWork }
    r++
  })

  // ── 統計摘要（左）+ 清掃區域（右）並排 ────────────────────
  r++  // 空列

  const statSectionStart = r
  const bodyRows = Math.max(employees.length, cleaningAreas.length)

  // 統計標頭
  ws.getRow(r).height = 16
  const slCell = ws.getCell(r, 1)
  slCell.value = '統計摘要'; slCell.font = { bold: true, size: 11 }
  slCell.fill  = fill(C.statYell); slCell.alignment = { horizontal: 'center', vertical: 'middle' }
  slCell.border = thinBorder

  const statHeaders = ['上班', '休假', '請假', '假日班']
  statHeaders.forEach((h, i) => {
    const c = ws.getCell(r, 2 + i)
    c.value = h; c.font = { bold: true, size: 9 }
    c.fill  = fill(C.statYell)
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    c.border = thinBorder
  })

  const ch1 = ws.getCell(r, CLEAN_COL)
  ch1.value = '清掃區域'; ch1.font = { bold: true, size: 10 }
  ch1.fill  = fill(C.cleanPurp); ch1.alignment = { horizontal: 'center', vertical: 'middle' }
  ch1.border = thinBorder

  const ch2 = ws.getCell(r, PERSON_COL)
  ch2.value = '負責人'; ch2.font = { bold: true, size: 10 }
  ch2.fill  = fill(C.cleanPurp); ch2.alignment = { horizontal: 'center', vertical: 'middle' }
  ch2.border = thinBorder
  r++

  // 資料列
  for (let i = 0; i < bodyRows; i++) {
    ws.getRow(r).height = 14
    const emp  = employees[i]
    const area = cleaningAreas[i]

    if (emp) {
      const st = statsMap[emp.id] || { work: 0, off: 0, leave: 0, holidayWork: 0 }
      const nc = ws.getCell(r, 1)
      nc.value = emp.name; nc.font = { size: 10 }
      nc.alignment = { horizontal: 'left', vertical: 'middle' }
      nc.border = thinBorder

      ;[st.work, st.off, st.leave, st.holidayWork].forEach((v, j) => {
        const c = ws.getCell(r, 2 + j)
        c.value = v; c.font = { bold: true, size: 10 }
        c.fill  = fill(C.statGrn); c.alignment = { horizontal: 'center', vertical: 'middle' }
        c.border = thinBorder
      })
    }

    if (area) {
      const empId = cleaningData[area.id] || ''
      const assigned = employees.find(e => e.id === empId)
      const ac = ws.getCell(r, CLEAN_COL)
      ac.value = area.name; ac.font = { size: 10 }
      ac.alignment = { horizontal: 'left', vertical: 'middle' }
      ac.border = thinBorder

      const pc = ws.getCell(r, PERSON_COL)
      pc.value = assigned ? assigned.name : '未指派'; pc.font = { size: 10 }
      pc.alignment = { horizontal: 'left', vertical: 'middle' }
      pc.border = thinBorder
    }
    r++
  }


  // ── 公告欄 ────────────────────────────────────────────────
  if (announcement && announcement.trim()) {
    r++
    ws.mergeCells(r, 1, r, LAST_COL)
    const ah = ws.getCell(r, 1)
    ah.value = '📢 公告欄'; ah.font = { bold: true, size: 12 }
    ah.fill  = fill(C.annPurp); ah.alignment = { horizontal: 'center', vertical: 'middle' }
    ah.border = thinBorder
    ws.getRow(r).height = 20
    r++

    // 每行公告拆成獨立列，避免 merged cell 高度計算問題
    const lines = announcement.trim().split('\n')
    lines.forEach(line => {
      ws.mergeCells(r, 1, r, LAST_COL)
      const lc = ws.getCell(r, 1)
      lc.value = line
      lc.font  = { size: 10 }
      lc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: false }
      lc.border = thinBorder
      ws.getRow(r).height = 14
      r++
    })
  }

  // ── 匯出下載 ──────────────────────────────────────────────
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href     = url
  a.download = `排班表_${departmentName}_${rocYear}年${month}月.xlsx`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export async function exportPayrollToExcel(payrollItems, year, month, departmentName = '業務部') {
  const rocYear = toROCYear(year)
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('薪資計算')

  ws.columns = [
    { width: 12 },
    { width: 8 },
    { width: 10 },
    { width: 8 },
    { width: 8 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
  ]

  ws.mergeCells(1, 1, 1, 8)
  const title = ws.getCell(1, 1)
  title.value = `${departmentName}・${rocYear} 年 ${month} 月 薪資計算`
  title.font = { size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
  title.alignment = { horizontal: 'center', vertical: 'middle' }
  title.fill = fill('FF4F46E5')
  ws.getRow(1).height = 24

  const headers = ['姓名', '類型', '上班天數', '假日班', '請假', '計薪時數', '底薪/時薪', '應付薪資']
  headers.forEach((h, i) => {
    const cell = ws.getCell(2, i + 1)
    cell.value = h
    cell.font = { bold: true, size: 10 }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.fill = fill('FFEDE9FE')
    cell.border = thinBorder
  })
  ws.getRow(2).height = 16

  let r = 3
  let totalPay = 0
  payrollItems.forEach(item => {
    const row = [
      item.empName,
      item.employeeType === 'parttime' ? '兼職' : '正職',
      item.workDays,
      item.holidayWork,
      item.leaveDays,
      item.employeeType === 'parttime' ? item.paidHoursTotal : '—',
      item.employeeType === 'fulltime' ? item.monthlySalary : item.hourlyRate,
      item.grossPay,
    ]
    row.forEach((val, i) => {
      const cell = ws.getCell(r, i + 1)
      cell.value = val
      cell.font = { size: 10 }
      cell.alignment = { horizontal: i === 0 ? 'left' : 'center', vertical: 'middle' }
      cell.border = thinBorder
      if (i === 6) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' }
        cell.numFmt = '#,##0'
      }
      if (i === 7) {
        cell.font = { size: 10, bold: true, color: { argb: 'FF4F46E5' } }
        cell.alignment = { horizontal: 'right', vertical: 'middle' }
        cell.fill = fill('FFF5F3FF')
        cell.numFmt = '#,##0'
      }
    })
    totalPay += item.grossPay || 0
    ws.getRow(r).height = 14
    r++
  })

  ws.mergeCells(r, 1, r, 7)
  const totalLabel = ws.getCell(r, 1)
  totalLabel.value = '合計'
  totalLabel.font = { bold: true, size: 10 }
  totalLabel.alignment = { horizontal: 'right', vertical: 'middle' }
  totalLabel.fill = fill('FFEDE9FE')
  totalLabel.border = thinBorder

  const totalCell = ws.getCell(r, 8)
  totalCell.value = totalPay
  totalCell.font = { bold: true, size: 11, color: { argb: 'FF4F46E5' } }
  totalCell.alignment = { horizontal: 'right', vertical: 'middle' }
  totalCell.fill = fill('FFF5F3FF')
  totalCell.border = thinBorder
  totalCell.numFmt = '#,##0'
  ws.getRow(r).height = 18

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `薪資計算_${departmentName}_${rocYear}年${month}月.xlsx`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export async function exportAttendanceToExcel(employees, scheduleData, year, month, holidayMap, departmentName = '業務部') {
  const rocYear = toROCYear(year)
  const daysInMonth = new Date(year, month, 0).getDate()
  const days = []
  for (let d = 1; d <= daysInMonth; d++) days.push(new Date(year, month - 1, d))

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('出勤統計')

  ws.columns = [
    { width: 12 }, // 員工
    { width: 10 }, // 上班天數
    { width: 10 }, // 假日班
    { width: 10 }, // 請假次數
    { width: 10 }, // 休假天數
    { width: 10 }, // 出勤率
  ]

  // Title
  ws.mergeCells(1, 1, 1, 6)
  const title = ws.getCell(1, 1)
  title.value = `${departmentName}・${rocYear} 年 ${month} 月 出勤統計`
  title.font = { size: 13, bold: true }
  title.alignment = { horizontal: 'center', vertical: 'middle' }
  title.fill = fill('FF00A7AF')
  title.font = { size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
  ws.getRow(1).height = 24

  // Header row
  const headers = ['員工姓名', '上班天數', '假日班', '請假次數', '休假天數', '出勤率']
  headers.forEach((h, i) => {
    const cell = ws.getCell(2, i + 1)
    cell.value = h
    cell.font = { bold: true, size: 10 }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.fill = fill('FFE8F4FD')
    cell.border = thinBorder
  })
  ws.getRow(2).height = 16

  // Data rows
  let r = 3
  employees.forEach(emp => {
    let work = 0, holidayWork = 0, leave = 0, off = 0
    days.forEach(date => {
      const dateStr = formatDate(date)
      const shiftId = scheduleData[emp.id]?.[dateStr] || ''
      const isHolWknd = date.getDay() === 0 || date.getDay() === 6 || !!holidayMap[dateStr]
      if (shiftId && shiftId !== 'off' && shiftId !== 'leave') {
        work++
        if (isHolWknd) holidayWork++
      } else if (shiftId === 'leave') {
        leave++
      } else if (shiftId === 'off') {
        off++
      }
    })
    const workdays = days.filter(d => d.getDay() !== 0 && d.getDay() !== 6 && !holidayMap[formatDate(d)]).length
    const rate = workdays > 0 ? Math.round(((work - holidayWork) / workdays) * 100) : 0

    const rowData = [emp.name, work, holidayWork, leave, off, `${rate}%`]
    rowData.forEach((val, i) => {
      const cell = ws.getCell(r, i + 1)
      cell.value = val
      cell.font = { size: 10 }
      cell.alignment = { horizontal: i === 0 ? 'left' : 'center', vertical: 'middle' }
      cell.border = thinBorder
      if (i === 1) cell.fill = fill('FFEBF8F8')
      if (i === 2) cell.fill = fill('FFFFF3CD')
      if (i === 3) cell.fill = fill('FFFCE4EC')
    })
    ws.getRow(r).height = 14
    r++
  })

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `出勤統計_${departmentName}_${rocYear}年${month}月.xlsx`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
