// 排班規則工具函數

// 班別設定
export const SHIFT_TYPES = {
  shift1: {
    id: 'shift1',
    name: '1班',
    shortName: '1',
    timeRange: '第一組（備援值班）',
    color: '#1565C0',
    bgColor: '#E8F4FD',
    textColor: '#1565C0'
  },
  shift2: {
    id: 'shift2',
    name: '2班',
    shortName: '2',
    timeRange: '第二組（備援值班）',
    color: '#4527A0',
    bgColor: '#EDE7F6',
    textColor: '#4527A0'
  },
  shift3: {
    id: 'shift3',
    name: '3班',
    shortName: '3',
    timeRange: '週六或連假期間 14:00–18:00',
    color: '#E65100',
    bgColor: '#FFF8E1',
    textColor: '#E65100'
  },
  off: {
    id: 'off',
    name: '休',
    shortName: '休',
    timeRange: '',
    color: '#757575',
    bgColor: '#F5F5F5',
    textColor: '#757575'
  },
  leave: {
    id: 'leave',
    name: '請假',
    shortName: '假',
    timeRange: '',
    color: '#AD1457',
    bgColor: '#FCE4EC',
    textColor: '#AD1457'
  }
}

// 排班驗證（規則由各公司系統設定控制，此處保留擴充入口）
export function validateSchedule(scheduleData, employees, year, month, holidayMap = {}, rules = {}) {
  const warnings = []
  const errors = []

  // minDutyStaff：最低值班人數，0 表示不檢查
  const minStaff = rules.minDutyStaff ?? 0

  if (minStaff > 0) {
    const daysInMonth = new Date(year, month, 0).getDate()
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month - 1, day)
      const dateStr = formatDate(date)
      const dayOfWeek = date.getDay()
      const isHoliday = !!holidayMap[dateStr]
      if (dayOfWeek === 0 || isHoliday) continue

      let onDutyCount = 0
      employees.forEach(emp => {
        const shift = scheduleData[emp.id]?.[dateStr]
        if (shift && shift !== 'off' && shift !== 'leave' && shift !== '') onDutyCount++
      })

      if (onDutyCount > 0 && onDutyCount < minStaff) {
        warnings.push({
          date: dateStr,
          message: `${dateStr} 值班人數不足（目前 ${onDutyCount} 人，至少需要 ${minStaff} 人）`
        })
      }
    }
  }

  return { warnings, errors }
}

// 自動補週二休假（若週六或週日有值班）
export function getCompensatoryDays(scheduleData, employeeId, year, month) {
  const compensatoryDays = []
  const daysInMonth = new Date(year, month, 0).getDate()

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day)
    const dateStr = formatDate(date)
    const dayOfWeek = date.getDay()

    // 如果週六或週日有值班
    if ((dayOfWeek === 6 || dayOfWeek === 0)) {
      const shift = scheduleData[employeeId]?.[dateStr]
      if (shift && shift !== 'off' && shift !== 'leave' && shift !== '') {
        // 找當週的週二
        const tuesday = new Date(date)
        if (dayOfWeek === 6) {
          tuesday.setDate(date.getDate() + 3) // 週六 -> 下週二
        } else {
          tuesday.setDate(date.getDate() + 2) // 週日 -> 本週二... actually 週日+2=週二
        }
        compensatoryDays.push({
          workedDate: dateStr,
          compensatoryDate: formatDate(tuesday),
          employeeId
        })
      }
    }
  }
  return compensatoryDays
}

function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
