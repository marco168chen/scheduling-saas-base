// 中華民國 2026 年 (民國115年) 行政院核定國定假日
// 資料來源：行政院人事行政總處公告
// 版本：v2（已依官方行事曆圖校正）

// ★ 每次修改假日資料，請更新此版本號，系統會自動清除舊快取
export const HOLIDAYS_DATA_VERSION = '2026_v2'

export const ROC_HOLIDAYS_2026 = [
  // ── 元旦 ──────────────────────────────────────────────
  { date: '2026-01-01', name: '開國紀念日', type: 'national' },

  // ── 農曆春節連假 2/14(六)~2/22(日)，共9天 ───────────────
  { date: '2026-02-14', name: '農曆春節連假', type: 'national' },
  { date: '2026-02-15', name: '農曆春節連假', type: 'national' },
  { date: '2026-02-16', name: '農曆春節連假（年假）', type: 'national' },
  { date: '2026-02-17', name: '農曆春節 初一', type: 'national' },
  { date: '2026-02-18', name: '農曆春節 初二', type: 'national' },
  { date: '2026-02-19', name: '農曆春節 初三', type: 'national' },
  { date: '2026-02-20', name: '農曆春節連假', type: 'national' },
  { date: '2026-02-21', name: '農曆春節連假', type: 'national' },
  { date: '2026-02-22', name: '農曆春節連假', type: 'national' },

  // ── 和平紀念日 2/27(五)~3/1(日)，共3天 ──────────────────
  { date: '2026-02-27', name: '和平紀念日連假', type: 'national' },
  { date: '2026-02-28', name: '和平紀念日', type: 'national' },
  { date: '2026-03-01', name: '和平紀念日連假', type: 'national' },

  // ── 兒童節、清明節 4/3(五)~4/6(一)，共4天 ───────────────
  { date: '2026-04-03', name: '兒童節/清明節連假', type: 'national' },
  { date: '2026-04-04', name: '兒童節', type: 'national' },
  { date: '2026-04-05', name: '清明節', type: 'national' },
  { date: '2026-04-06', name: '兒童節/清明節連假', type: 'national' },

  // ── 勞動節 5/1(五)~5/3(日)，共3天 ───────────────────────
  { date: '2026-05-01', name: '勞動節', type: 'national' },
  { date: '2026-05-02', name: '勞動節連假', type: 'national' },
  { date: '2026-05-03', name: '勞動節連假', type: 'national' },
  // 5/4(一) 正常上班

  // ── 端午節 6/19(五)~6/21(日)，共3天 ─────────────────────
  { date: '2026-06-19', name: '端午節連假', type: 'national' },
  { date: '2026-06-20', name: '端午節', type: 'national' },
  { date: '2026-06-21', name: '端午節連假', type: 'national' },

  // ── 中秋節、教師節 9/25(五)~9/28(一)，共4天 ─────────────
  { date: '2026-09-25', name: '中秋節/教師節連假', type: 'national' },
  { date: '2026-09-26', name: '教師節', type: 'national' },
  { date: '2026-09-27', name: '中秋節', type: 'national' },
  { date: '2026-09-28', name: '中秋節/教師節連假', type: 'national' },

  // ── 國慶日 10/9(五)~10/11(日)，共3天 ────────────────────
  { date: '2026-10-09', name: '國慶日連假', type: 'national' },
  { date: '2026-10-10', name: '國慶日', type: 'national' },
  { date: '2026-10-11', name: '國慶日連假', type: 'national' },

  // ── 台灣光復節 10/24(六)~10/26(一)，共3天 ───────────────
  { date: '2026-10-24', name: '台灣光復節連假', type: 'national' },
  { date: '2026-10-25', name: '台灣光復節', type: 'national' },
  { date: '2026-10-26', name: '台灣光復節連假', type: 'national' },

  // ── 行憲紀念日 12/25(五)~12/27(日)，共3天 ───────────────
  { date: '2026-12-25', name: '行憲紀念日', type: 'national' },
  { date: '2026-12-26', name: '行憲紀念日連假', type: 'national' },
  { date: '2026-12-27', name: '行憲紀念日連假', type: 'national' },
]

// 將假日轉換成以日期為 key 的 Map，方便查詢
export function buildHolidayMap(holidays) {
  const map = {}
  holidays.forEach(h => { map[h.date] = h })
  return map
}

export function getHoliday(dateStr, holidayMap) {
  return holidayMap[dateStr] || null
}

// 判斷日期類型（依一例一休）
// 回傳: 'weekday' | 'restDay' | 'fixedHoliday'
export function getDayType(dateObj) {
  const day = dateObj.getDay()
  if (day === 0) return 'fixedHoliday'  // 週日 = 例假日
  if (day === 6) return 'restDay'        // 週六 = 休息日
  return 'weekday'
}

// 格式化日期為 YYYY-MM-DD
export function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// 取得某月所有日期
export function getMonthDays(year, month) {
  const days = []
  const firstDay = new Date(year, month - 1, 1)
  const lastDay = new Date(year, month, 0)
  for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
    days.push(new Date(d))
  }
  return days
}

// 民國年
export function toROCYear(year) { return year - 1911 }

// 週幾中文
export const WEEKDAY_NAMES = ['日', '一', '二', '三', '四', '五', '六']

// 月份中文
export const MONTH_NAMES = ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月']
