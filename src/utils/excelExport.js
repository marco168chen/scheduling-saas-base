import * as XLSX from 'xlsx'
import { SHIFT_TYPES } from './scheduleRules.js'
import { WEEKDAY_NAMES, toROCYear } from './holidays.js'

// 匯出排班表為 Excel
export function exportScheduleToExcel(employees, scheduleData, year, month, holidayMap, departmentName = '業務部') {
  const workbook = XLSX.utils.book_new()

  // 取得當月所有日期
  const daysInMonth = new Date(year, month, 0).getDate()
  const days = []
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(new Date(year, month - 1, d))
  }

  // 建立表頭
  const headers = ['員工姓名', '班別']
  days.forEach(date => {
    const dateStr = `${date.getDate()}日\n(${WEEKDAY_NAMES[date.getDay()]})`
    headers.push(dateStr)
  })
  headers.push('上班天數', '備註')

  // 建立資料列
  const rows = [headers]

  employees.forEach(emp => {
    const row = [emp.name, emp.shiftGroup || '-']
    let workDays = 0

    days.forEach(date => {
      const dateStr = formatDate(date)
      const shiftId = scheduleData[emp.id]?.[dateStr] || ''
      const shift = SHIFT_TYPES[shiftId]
      const cellValue = shift ? shift.shortName : ''
      if (shiftId && shiftId !== 'off' && shiftId !== 'leave') workDays++
      row.push(cellValue)
    })

    row.push(workDays, '')
    rows.push(row)
  })

  // 建立工作表
  const ws = XLSX.utils.aoa_to_sheet(rows)

  // 設定欄寬
  const colWidths = [
    { wch: 10 }, // 員工姓名
    { wch: 6 },  // 班別
    ...days.map(() => ({ wch: 6 })),
    { wch: 8 },  // 上班天數
    { wch: 15 }, // 備註
  ]
  ws['!cols'] = colWidths

  // 加入工作表
  const sheetName = `${departmentName}_${toROCYear(year)}年${month}月`
  XLSX.utils.book_append_sheet(workbook, ws, sheetName)

  // 下載
  const fileName = `排班表_${departmentName}_${toROCYear(year)}年${month}月.xlsx`
  XLSX.writeFile(workbook, fileName)
}

function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
