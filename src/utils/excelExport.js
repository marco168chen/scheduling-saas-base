import XLSX from 'xlsx-js-style'
import { SHIFT_TYPES } from './scheduleRules.js'
import { WEEKDAY_NAMES, toROCYear } from './holidays.js'

export function exportScheduleToExcel(
  employees,
  scheduleData,
  year,
  month,
  holidayMap,
  departmentName = '業務部',
  cleaningAreas = [],
  cleaningData = {},
  announcement = ''
) {
  const wb = XLSX.utils.book_new()
  const daysInMonth = new Date(year, month, 0).getDate()
  const days = []
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(new Date(year, month - 1, d))
  }

  const rocYear = toROCYear(year)

  // ── Styles ───────────────────────────────────────────────
  const border = {
    top:    { style: 'thin', color: { rgb: 'CCCCCC' } },
    bottom: { style: 'thin', color: { rgb: 'CCCCCC' } },
    left:   { style: 'thin', color: { rgb: 'CCCCCC' } },
    right:  { style: 'thin', color: { rgb: 'CCCCCC' } },
  }
  const centerAlign = { horizontal: 'center', vertical: 'center', wrapText: true }
  const leftAlign   = { horizontal: 'left',   vertical: 'center', wrapText: true }

  const s = {
    title:     { font: { bold: true, sz: 14 }, alignment: centerAlign },
    colHead:   { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'D6E4F0' } }, alignment: centerAlign, border },
    dayNum:    { font: { bold: true, sz: 11 }, fill: { patternType: 'solid', fgColor: { rgb: 'D6E4F0' } }, alignment: centerAlign, border },
    dayNumWE:  { font: { bold: true, sz: 11 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF3CD' } }, alignment: centerAlign, border },
    dayNumHol: { font: { bold: true, sz: 11 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFD9D9' } }, alignment: centerAlign, border },
    dayWk:     { font: { sz: 10, color: { rgb: '7A8A9A' } }, fill: { patternType: 'solid', fgColor: { rgb: 'EBF3FB' } }, alignment: centerAlign, border },
    dayWkSat:  { font: { sz: 10, color: { rgb: 'B45309' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FEF9EE' } }, alignment: centerAlign, border },
    dayWkSun:  { font: { sz: 10, color: { rgb: 'DC2626' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF3F3' } }, alignment: centerAlign, border },
    dayWkHol:  { font: { sz: 10, color: { rgb: 'DC2626' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FFE8E8' } }, alignment: centerAlign, border },
    cell:      { font: { sz: 10 }, alignment: centerAlign, border },
    nameCell:  { font: { sz: 10 }, alignment: leftAlign, border },
    statCell:  { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'F0F9F0' } }, alignment: centerAlign, border },
    summLabel: { font: { bold: true, sz: 11 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF9C4' } }, alignment: centerAlign, border },
    summHead:  { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF9C4' } }, alignment: centerAlign, border },
    cleanHead: { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'EDE0F5' } }, alignment: centerAlign, border },
    cleanCell: { font: { sz: 10 }, alignment: leftAlign, border },
    annHead:   { font: { bold: true, sz: 11 }, fill: { patternType: 'solid', fgColor: { rgb: 'E8D5F0' } }, alignment: centerAlign, border },
    annCell:   { font: { sz: 10 }, alignment: { horizontal: 'left', vertical: 'top', wrapText: true }, border },
  }

  // ── AOA 建構 ─────────────────────────────────────────────
  const aoa = []
  const styleMap = {}

  function markStyle(r, c, style) {
    if (!styleMap[r]) styleMap[r] = {}
    styleMap[r][c] = style
  }

  function dayNumStyle(date) {
    const isHol = !!holidayMap[formatDate(date)]
    const dow = date.getDay()
    return isHol ? s.dayNumHol : (dow === 0 || dow === 6) ? s.dayNumWE : s.dayNum
  }

  function dayWkStyle(date) {
    const isHol = !!holidayMap[formatDate(date)]
    const dow = date.getDay()
    if (isHol) return s.dayWkHol
    if (dow === 0) return s.dayWkSun
    if (dow === 6) return s.dayWkSat
    return s.dayWk
  }

  let rowIdx = 0

  // Row 0: 標題（跨欄置中）
  aoa.push([`${departmentName} 排班表　民國 ${rocYear} 年 ${month} 月`])
  markStyle(rowIdx, 0, s.title)
  rowIdx++

  // Row 1: 欄位名稱 + 日期數字
  const numRow = ['姓名']
  markStyle(rowIdx, 0, s.colHead)
  days.forEach((date, i) => {
    numRow.push(date.getDate())
    markStyle(rowIdx, 1 + i, dayNumStyle(date))
  })
  aoa.push(numRow)
  rowIdx++

  // Row 2: 星期名稱
  const wkRow = ['']
  days.forEach((date, i) => {
    wkRow.push(WEEKDAY_NAMES[date.getDay()])
    markStyle(rowIdx, 1 + i, dayWkStyle(date))
  })
  aoa.push(wkRow)
  rowIdx++

  // ── 員工列 + 統計收集 ────────────────────────────────────
  const statsMap = {}
  employees.forEach(emp => {
    const row = [emp.name]
    let work = 0, off = 0, leave = 0, holidayWork = 0

    markStyle(rowIdx, 0, s.nameCell)
    days.forEach((date, i) => {
      const dateStr = formatDate(date)
      const shiftId = scheduleData[emp.id]?.[dateStr] || ''
      const shift = SHIFT_TYPES[shiftId]
      row.push(shift ? shift.shortName : '')
      markStyle(rowIdx, 1 + i, s.cell)

      const isHolidayOrWeekend = date.getDay() === 0 || date.getDay() === 6 || !!holidayMap[dateStr]
      if (shiftId && shiftId !== 'off' && shiftId !== 'leave') {
        work++
        if (isHolidayOrWeekend) holidayWork++
      } else if (shiftId === 'off') {
        off++
      } else if (shiftId === 'leave') {
        leave++
      }
    })

    statsMap[emp.id] = { work, off, leave, holidayWork }
    aoa.push(row)
    rowIdx++
  })

  // ── 統計摘要 + 清掃區域（並排，統計左、清掃右）──────────
  aoa.push([])
  rowIdx++

  // 欄位定義：stats 用 cols 0-5，gap at 6，cleaning 用 cols 7-8
  const STAT_START  = 1   // 姓名欄
  const CLEAN_START = 7   // 清掃區域欄

  const statCleanHeaderRow = rowIdx

  // 標頭列
  const hRow = new Array(CLEAN_START + 2).fill('')
  hRow[0]             = '統計摘要'
  hRow[STAT_START]     = '姓名'
  hRow[STAT_START + 1] = '上班日'
  hRow[STAT_START + 2] = '休假日'
  hRow[STAT_START + 3] = '請假日'
  hRow[STAT_START + 4] = '假日上班'
  hRow[CLEAN_START]    = '清掃區域'
  hRow[CLEAN_START + 1] = '負責人'

  markStyle(rowIdx, 0, s.summLabel)
  ;[STAT_START, STAT_START+1, STAT_START+2, STAT_START+3, STAT_START+4]
    .forEach(c => markStyle(rowIdx, c, s.summHead))
  markStyle(rowIdx, CLEAN_START,     s.cleanHead)
  markStyle(rowIdx, CLEAN_START + 1, s.cleanHead)
  aoa.push(hRow)
  rowIdx++

  // 資料列（員工統計 + 清掃區域並排）
  const bodyRows = Math.max(employees.length, cleaningAreas.length)
  for (let i = 0; i < bodyRows; i++) {
    const emp  = employees[i]
    const area = cleaningAreas[i]
    const row  = new Array(CLEAN_START + 2).fill('')

    if (emp) {
      const st = statsMap[emp.id] || { work: 0, off: 0, leave: 0, holidayWork: 0 }
      row[STAT_START]     = emp.name
      row[STAT_START + 1] = st.work
      row[STAT_START + 2] = st.off
      row[STAT_START + 3] = st.leave
      row[STAT_START + 4] = st.holidayWork
      markStyle(rowIdx, STAT_START, s.nameCell)
      ;[STAT_START+1, STAT_START+2, STAT_START+3, STAT_START+4]
        .forEach(c => markStyle(rowIdx, c, s.statCell))
    }

    if (area) {
      const empId = cleaningData[area.id] || ''
      const assignedEmp = employees.find(e => e.id === empId)
      row[CLEAN_START]     = area.name
      row[CLEAN_START + 1] = assignedEmp ? assignedEmp.name : '未指派'
      markStyle(rowIdx, CLEAN_START,     s.nameCell)
      markStyle(rowIdx, CLEAN_START + 1, s.cleanCell)
    }

    aoa.push(row)
    rowIdx++
  }

  // ── 公告欄（跨欄置中）────────────────────────────────────
  let annHeaderRow = -1, annTextRow = -1
  if (announcement && announcement.trim()) {
    aoa.push([])
    rowIdx++

    annHeaderRow = rowIdx
    aoa.push(['📢 公告欄'])
    markStyle(rowIdx, 0, s.annHead)
    rowIdx++

    annTextRow = rowIdx
    aoa.push([announcement.trim()])
    markStyle(rowIdx, 0, s.annCell)
    rowIdx++
  }

  // ── 建立工作表 ────────────────────────────────────────────
  const ws = XLSX.utils.aoa_to_sheet(aoa)

  // 套用樣式
  Object.entries(styleMap).forEach(([r, cols]) => {
    Object.entries(cols).forEach(([c, style]) => {
      const addr = XLSX.utils.encode_cell({ r: Number(r), c: Number(c) })
      if (ws[addr]) ws[addr].s = style
    })
  })

  // ── 合併儲存格 ────────────────────────────────────────────
  const merges = [
    // 標題跨欄置中
    { s: { r: 0, c: 0 }, e: { r: 0, c: daysInMonth } },
    // 統計摘要 垂直合併（標頭列 + 所有資料列）
    { s: { r: statCleanHeaderRow, c: 0 }, e: { r: statCleanHeaderRow + bodyRows, c: 0 } },
  ]
  if (annHeaderRow >= 0) {
    merges.push({ s: { r: annHeaderRow, c: 0 }, e: { r: annHeaderRow, c: daysInMonth } })
    merges.push({ s: { r: annTextRow,   c: 0 }, e: { r: annTextRow,   c: daysInMonth } })
  }
  ws['!merges'] = merges

  // 欄寬
  ws['!cols'] = [
    { wch: 9 },                          // col 0: 姓名/統計摘要
    ...days.map(() => ({ wch: 3.0 })),   // 日期欄
  ]

  // 列高
  ws['!rows'] = [
    { hpt: 24 }, // 標題
    { hpt: 20 }, // 日期數字列
    { hpt: 16 }, // 星期名列
  ]

  ws['!pageSetup'] = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
  }
  ws['!margins'] = {
    left: 0.25, right: 0.25,
    top: 0.3,  bottom: 0.3,
    header: 0.1, footer: 0.1,
  }

  const sheetName = `${departmentName}_${rocYear}年${month}月`.slice(0, 31)
  XLSX.utils.book_append_sheet(wb, ws, sheetName)

  XLSX.writeFile(wb, `排班表_${departmentName}_${rocYear}年${month}月.xlsx`)
}

function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
