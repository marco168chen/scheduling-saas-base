import XLSX from 'xlsx-js-style'
import { SHIFT_TYPES, CLEANING_SPOTS } from './scheduleRules.js'
import { WEEKDAY_NAMES, toROCYear } from './holidays.js'

// 匯出排班表為 Excel（排班 + 清潔/電瓶胎壓，同一頁）
export function exportScheduleToExcel(
  employees,
  scheduleData,
  year,
  month,
  holidayMap,
  departmentName = '業務部',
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
  const STAT_COLS = ['上班日', '休假日', '請假日', '🌈假日上班']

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
    title:     { font: { bold: true, sz: 13 }, alignment: leftAlign },
    colHead:   { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'D6E4F0' } }, alignment: centerAlign, border },
    // Day-number row: bold + background
    dayNum:    { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'D6E4F0' } }, alignment: centerAlign, border },
    dayNumWE:  { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF3CD' } }, alignment: centerAlign, border },
    dayNumHol: { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFD9D9' } }, alignment: centerAlign, border },
    // Weekday-name row: smaller, colored text
    dayWk:     { font: { sz: 9, color: { rgb: '7A8A9A' } }, fill: { patternType: 'solid', fgColor: { rgb: 'EBF3FB' } }, alignment: centerAlign, border },
    dayWkSat:  { font: { sz: 9, color: { rgb: 'B45309' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FEF9EE' } }, alignment: centerAlign, border },
    dayWkSun:  { font: { sz: 9, color: { rgb: 'DC2626' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF3F3' } }, alignment: centerAlign, border },
    dayWkHol:  { font: { sz: 9, color: { rgb: 'DC2626' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FFE8E8' } }, alignment: centerAlign, border },
    statHead:  { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'D5E8D4' } }, alignment: centerAlign, border },
    cell:      { font: { sz: 9 }, alignment: centerAlign, border },
    nameCell:  { font: { sz: 9 }, alignment: leftAlign, border },
    statCell:  { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'F0F9F0' } }, alignment: centerAlign, border },
    sectionHd: { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'E8D5F0' } }, alignment: leftAlign },
    // Cleaning section – same pattern but purple tint
    cleanHead: { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'EDE0F5' } }, alignment: centerAlign, border },
    cleanDayNum:   { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'EDE0F5' } }, alignment: centerAlign, border },
    cleanDayNumWE: { font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF3CD' } }, alignment: centerAlign, border },
    cleanDayNumHol:{ font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFD9D9' } }, alignment: centerAlign, border },
    cleanDayWk:    { font: { sz: 9, color: { rgb: '7A5FA0' } }, fill: { patternType: 'solid', fgColor: { rgb: 'F5EFFD' } }, alignment: centerAlign, border },
    cleanDayWkSat: { font: { sz: 9, color: { rgb: 'B45309' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FEF9EE' } }, alignment: centerAlign, border },
    cleanDayWkSun: { font: { sz: 9, color: { rgb: 'DC2626' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF3F3' } }, alignment: centerAlign, border },
    cleanDayWkHol: { font: { sz: 9, color: { rgb: 'DC2626' } }, fill: { patternType: 'solid', fgColor: { rgb: 'FFE8E8' } }, alignment: centerAlign, border },
    cleanCell: { font: { sz: 8 }, alignment: centerAlign, border },
    summHead:  { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF9C4' } }, alignment: centerAlign, border },
  }

  // ── AOA 建構 ─────────────────────────────────────────────
  const aoa = []
  const styleMap = {} // rowIdx -> colIdx -> style

  function markStyle(r, c, style) {
    if (!styleMap[r]) styleMap[r] = {}
    styleMap[r][c] = style
  }

  function dayNumStyle(date, isClean = false) {
    const isHol = !!holidayMap[formatDate(date)]
    const dow = date.getDay()
    if (isClean) return isHol ? s.cleanDayNumHol : (dow === 0 || dow === 6) ? s.cleanDayNumWE : s.cleanDayNum
    return isHol ? s.dayNumHol : (dow === 0 || dow === 6) ? s.dayNumWE : s.dayNum
  }

  function dayWkStyle(date, isClean = false) {
    const isHol = !!holidayMap[formatDate(date)]
    const dow = date.getDay()
    if (isClean) {
      if (isHol) return s.cleanDayWkHol
      if (dow === 0) return s.cleanDayWkSun
      if (dow === 6) return s.cleanDayWkSat
      return s.cleanDayWk
    }
    if (isHol) return s.dayWkHol
    if (dow === 0) return s.dayWkSun
    if (dow === 6) return s.dayWkSat
    return s.dayWk
  }

  let rowIdx = 0

  // Row 0: 標題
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
  STAT_COLS.forEach((col, i) => {
    numRow.push(col)
    markStyle(rowIdx, 1 + days.length + i, s.statHead)
  })
  aoa.push(numRow)
  rowIdx++

  // Row 2: 星期名稱
  const wkRow = ['']
  days.forEach((date, i) => {
    wkRow.push(WEEKDAY_NAMES[date.getDay()])
    markStyle(rowIdx, 1 + i, dayWkStyle(date))
  })
  STAT_COLS.forEach((_, i) => {
    wkRow.push('')
    markStyle(rowIdx, 1 + days.length + i, s.statHead)
  })
  aoa.push(wkRow)
  rowIdx++

  // Employee rows + 統計收集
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

    row.push(work, off, leave, holidayWork)
    STAT_COLS.forEach((_, i) => markStyle(rowIdx, 1 + days.length + i, s.statCell))

    statsMap[emp.id] = { work, off, leave, holidayWork }
    aoa.push(row)
    rowIdx++
  })

  // ── 底部統計摘要 ─────────────────────────────────────────
  aoa.push([])
  rowIdx++

  const summHeaderRow = ['統計摘要', '姓名', '上班日', '休假日', '請假日', '🌈假日上班']
  summHeaderRow.forEach((_, i) => markStyle(rowIdx, i, s.summHead))
  aoa.push(summHeaderRow)
  rowIdx++

  employees.forEach(emp => {
    const st = statsMap[emp.id] || { work: 0, off: 0, leave: 0, holidayWork: 0 }
    aoa.push(['', emp.name, st.work, st.off, st.leave, st.holidayWork])
    markStyle(rowIdx, 1, s.nameCell)
    ;[2, 3, 4, 5].forEach(c => markStyle(rowIdx, c, s.statCell))
    rowIdx++
  })

  // ── 清潔 & 電瓶胎壓排班 ──────────────────────────────────
  aoa.push([])
  rowIdx++

  aoa.push(['🧹  清潔 & 電瓶胎壓排班'])
  markStyle(rowIdx, 0, s.sectionHd)
  rowIdx++

  // 清潔欄位標頭：第1列 區域名稱 + 日期數字
  const cleanNumRow = ['清掃區域 / 項目']
  markStyle(rowIdx, 0, s.cleanHead)
  days.forEach((date, i) => {
    cleanNumRow.push(date.getDate())
    markStyle(rowIdx, 1 + i, dayNumStyle(date, true))
  })
  aoa.push(cleanNumRow)
  rowIdx++

  // 清潔欄位標頭：第2列 星期名稱
  const cleanWkRow = ['']
  days.forEach((date, i) => {
    cleanWkRow.push(WEEKDAY_NAMES[date.getDay()])
    markStyle(rowIdx, 1 + i, dayWkStyle(date, true))
  })
  aoa.push(cleanWkRow)
  rowIdx++

  // 清潔區域列
  CLEANING_SPOTS.forEach(spot => {
    const row = [spot.name]
    markStyle(rowIdx, 0, s.nameCell)
    days.forEach((date, i) => {
      const dateStr = formatDate(date)
      const empId = cleaningData[spot.id]?.[dateStr] || ''
      const emp = employees.find(e => e.id === empId)
      row.push(emp ? emp.name : '')
      markStyle(rowIdx, 1 + i, s.cleanCell)
    })
    aoa.push(row)
    rowIdx++
  })

  // ── 公告欄 ────────────────────────────────────────────────
  if (announcement && announcement.trim()) {
    aoa.push([])
    rowIdx++
    aoa.push(['📢 公告欄'])
    markStyle(rowIdx, 0, s.sectionHd)
    rowIdx++
    aoa.push([announcement.trim()])
    markStyle(rowIdx, 0, { font: { sz: 11 }, alignment: { horizontal: 'left', vertical: 'top', wrapText: true }, border })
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

  // 欄寬
  ws['!cols'] = [
    { wch: 9 },   // 姓名/清掃區域
    ...days.map(() => ({ wch: 2.8 })), // 日期（窄欄）
    { wch: 5.5 }, { wch: 5.5 }, { wch: 5.5 }, { wch: 7 }, // 統計欄
  ]

  // 列高
  ws['!rows'] = [
    { hpt: 22 }, // 標題
    { hpt: 18 }, // 日期數字列
    { hpt: 15 }, // 星期名列
  ]

  // A4 橫式 列印設定：縮放至 1 頁寬 × 1 頁高
  ws['!pageSetup'] = {
    paperSize: 9,          // A4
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
