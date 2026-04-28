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
  cleaningData = {}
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
    top: { style: 'thin', color: { rgb: 'CCCCCC' } },
    bottom: { style: 'thin', color: { rgb: 'CCCCCC' } },
    left: { style: 'thin', color: { rgb: 'CCCCCC' } },
    right: { style: 'thin', color: { rgb: 'CCCCCC' } },
  }
  const centerAlign = { horizontal: 'center', vertical: 'center', wrapText: true }
  const leftAlign   = { horizontal: 'left',   vertical: 'center', wrapText: true }
  const rotAlign    = { textRotation: 90, horizontal: 'center', vertical: 'center', wrapText: true }

  const s = {
    title:    { font: { bold: true, sz: 13 }, alignment: leftAlign },
    colHead:  { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'D6E4F0' } }, alignment: centerAlign, border },
    datHead:  { font: { bold: true, sz: 8 }, fill: { patternType: 'solid', fgColor: { rgb: 'D6E4F0' } }, alignment: rotAlign, border },
    datHdWE:  { font: { bold: true, sz: 8 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF3CD' } }, alignment: rotAlign, border },
    datHdHol: { font: { bold: true, sz: 8 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFD9D9' } }, alignment: rotAlign, border },
    statHead: { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'D5E8D4' } }, alignment: centerAlign, border },
    cell:     { font: { sz: 9 }, alignment: centerAlign, border },
    nameCell: { font: { sz: 9 }, alignment: leftAlign, border },
    statCell: { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'F0F9F0' } }, alignment: centerAlign, border },
    sectionHd:{ font: { bold: true, sz: 10 }, fill: { patternType: 'solid', fgColor: { rgb: 'E8D5F0' } }, alignment: leftAlign },
    cleanHead:{ font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'EDE0F5' } }, alignment: centerAlign, border },
    cleanDatH:{ font: { bold: true, sz: 8 }, fill: { patternType: 'solid', fgColor: { rgb: 'EDE0F5' } }, alignment: rotAlign, border },
    cleanCell:{ font: { sz: 8 }, alignment: centerAlign, border },
    summHead: { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF9C4' } }, alignment: centerAlign, border },
  }

  // ── AOA 建構 ─────────────────────────────────────────────
  const aoa = []
  const styleMap = {} // rowIdx -> colIdx -> style

  function markStyle(r, c, style) {
    if (!styleMap[r]) styleMap[r] = {}
    styleMap[r][c] = style
  }

  let rowIdx = 0

  // Row 0: 標題
  aoa.push([`${departmentName} 排班表　民國 ${rocYear} 年 ${month} 月`])
  markStyle(rowIdx, 0, s.title)
  rowIdx++

  // Row 1: 欄位標頭
  const headerRow = ['姓名', '班別']
  markStyle(rowIdx, 0, s.colHead)
  markStyle(rowIdx, 1, s.colHead)
  days.forEach((date, i) => {
    headerRow.push(`${date.getDate()}\n${WEEKDAY_NAMES[date.getDay()]}`)
    const isWE = date.getDay() === 0 || date.getDay() === 6
    const isHol = !!holidayMap[formatDate(date)]
    markStyle(rowIdx, 2 + i, isHol ? s.datHdHol : isWE ? s.datHdWE : s.datHead)
  })
  STAT_COLS.forEach((_, i) => markStyle(rowIdx, 2 + days.length + i, s.statHead))
  headerRow.push(...STAT_COLS)
  aoa.push(headerRow)
  rowIdx++

  // Employee rows + 統計收集
  const statsMap = {}
  employees.forEach(emp => {
    const row = [emp.name, emp.shiftGroup || '-']
    let work = 0, off = 0, leave = 0, holidayWork = 0

    markStyle(rowIdx, 0, s.nameCell)
    markStyle(rowIdx, 1, s.cell)

    days.forEach((date, i) => {
      const dateStr = formatDate(date)
      const shiftId = scheduleData[emp.id]?.[dateStr] || ''
      const shift = SHIFT_TYPES[shiftId]
      row.push(shift ? shift.shortName : '')
      markStyle(rowIdx, 2 + i, s.cell)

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
    STAT_COLS.forEach((_, i) => markStyle(rowIdx, 2 + days.length + i, s.statCell))

    statsMap[emp.id] = { work, off, leave, holidayWork }
    aoa.push(row)
    rowIdx++
  })

  // ── 底部統計摘要 ─────────────────────────────────────────
  aoa.push([]) // spacer
  rowIdx++

  // 統計小表頭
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
  aoa.push([]) // spacer
  rowIdx++

  // 清潔標題
  aoa.push(['🧹  清潔 & 電瓶胎壓排班'])
  markStyle(rowIdx, 0, s.sectionHd)
  rowIdx++

  // 清潔欄位標頭
  const cleanHeader = ['清掃區域 / 項目', '']
  markStyle(rowIdx, 0, s.cleanHead)
  markStyle(rowIdx, 1, s.cleanHead)
  days.forEach((date, i) => {
    cleanHeader.push(`${date.getDate()}\n${WEEKDAY_NAMES[date.getDay()]}`)
    const isWE = date.getDay() === 0 || date.getDay() === 6
    const isHol = !!holidayMap[formatDate(date)]
    markStyle(rowIdx, 2 + i, isHol ? s.datHdHol : isWE ? s.datHdWE : s.cleanDatH)
  })
  aoa.push(cleanHeader)
  rowIdx++

  // 清潔區域列
  CLEANING_SPOTS.forEach(spot => {
    const row = [spot.name, '']
    markStyle(rowIdx, 0, s.nameCell)
    days.forEach((date, i) => {
      const dateStr = formatDate(date)
      const empId = cleaningData[spot.id]?.[dateStr] || ''
      const emp = employees.find(e => e.id === empId)
      row.push(emp ? emp.name : '')
      markStyle(rowIdx, 2 + i, s.cleanCell)
    })
    aoa.push(row)
    rowIdx++
  })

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
    { wch: 11 }, // 姓名/清掃區域
    { wch: 5.5 }, // 班別
    ...days.map(() => ({ wch: 3.5 })), // 日期（直式窄欄）
    { wch: 6.5 }, { wch: 6.5 }, { wch: 6.5 }, { wch: 8 }, // 統計欄
  ]

  // 列高：標題列 + 欄位列需要高一點（讓直式文字顯示完整）
  ws['!rows'] = [
    { hpt: 22 }, // 標題
    { hpt: 58 }, // 日期欄位列（直式 60pt）
  ]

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
