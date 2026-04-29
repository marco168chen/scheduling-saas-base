import XLSX from 'xlsx-js-style'
import { SHIFT_TYPES } from './scheduleRules.js'
import { WEEKDAY_NAMES, toROCYear } from './holidays.js'

// 匯出排班表為 Excel（排班 + 清潔/電瓶胎壓，同一頁）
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
    title:     { font: { bold: true, sz: 13 }, alignment: centerAlign },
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
    cleanHead: { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'EDE0F5' } }, alignment: centerAlign, border },
    cleanCell: { font: { sz: 9 }, alignment: leftAlign, border },
    summHead:  { font: { bold: true, sz: 9 }, fill: { patternType: 'solid', fgColor: { rgb: 'FFF9C4' } }, alignment: centerAlign, border },
  }

  // ── AOA 建構 ─────────────────────────────────────────────
  const aoa = []
  const styleMap = {} // rowIdx -> colIdx -> style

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

  // ── 清掃區域分配（右側，與排班表並排）──────────────────────
  const cleanColBase = 1 + daysInMonth + 1  // 名字欄 + 日期欄 + 1 格空隙

  // Row 1: 清掃區域分配標題（橫跨兩欄）
  const cleanTitleAddr1 = XLSX.utils.encode_cell({ r: 1, c: cleanColBase })
  const cleanTitleAddr2 = XLSX.utils.encode_cell({ r: 1, c: cleanColBase + 1 })
  ws[cleanTitleAddr1] = { v: '🧹 清掃區域分配', t: 's', s: s.sectionHd }
  ws[cleanTitleAddr2] = { v: '', t: 's', s: s.sectionHd }

  // Row 2: 欄位標頭
  const cleanH1 = XLSX.utils.encode_cell({ r: 2, c: cleanColBase })
  const cleanH2 = XLSX.utils.encode_cell({ r: 2, c: cleanColBase + 1 })
  ws[cleanH1] = { v: '清掃區域', t: 's', s: s.cleanHead }
  ws[cleanH2] = { v: '負責人',   t: 's', s: s.cleanHead }

  // Row 3+: 各區域資料（與員工列平行）
  cleaningAreas.forEach((area, idx) => {
    const r = 3 + idx
    const empId = cleaningData[area.id] || ''
    const emp = employees.find(e => e.id === empId)
    const a1 = XLSX.utils.encode_cell({ r, c: cleanColBase })
    const a2 = XLSX.utils.encode_cell({ r, c: cleanColBase + 1 })
    ws[a1] = { v: area.name,             t: 's', s: s.nameCell  }
    ws[a2] = { v: emp ? emp.name : '未指派', t: 's', s: s.cleanCell }
  })

  // 更新 !ref 以涵蓋清掃欄
  const lastDataRow = aoa.length - 1
  const lastDataCol = cleanColBase + 1
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: lastDataRow, c: lastDataCol } })

  // 合併儲存格
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: lastDataCol } },              // 標題列跨欄置中
    { s: { r: 1, c: cleanColBase }, e: { r: 1, c: cleanColBase + 1 } }, // 清掃小標題
  ]

  // 欄寬
  ws['!cols'] = [
    { wch: 9 },                           // 姓名
    ...days.map(() => ({ wch: 2.8 })),    // 日期（窄欄）
    { wch: 1 },                           // 空隙
    { wch: 10 },                          // 清掃區域
    { wch: 9 },                           // 負責人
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
