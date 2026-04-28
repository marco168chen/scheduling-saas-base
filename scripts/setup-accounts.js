/**
 * 初始帳號建立腳本
 * 執行：node scripts/setup-accounts.js
 *
 * 會建立以下 3 個帳號（若已存在則跳過）：
 *   管理員  admin@company.com   / Admin@2026
 *   主管    super@company.com   / Super@2026
 *   員工    staff@company.com   / Staff@2026
 */

import { readFileSync } from 'fs'
import { resolve } from 'path'

// 讀取 .env 取得 API Key 與 Project ID
function loadEnv() {
  const vars = {}
  try {
    const content = readFileSync(resolve(process.cwd(), '.env'), 'utf-8')
    content.split('\n').forEach(line => {
      const eq = line.indexOf('=')
      if (eq > 0) {
        const k = line.slice(0, eq).trim()
        const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '')
        vars[k] = v
      }
    })
  } catch {
    console.error('❌ 找不到 .env 檔案，請確認已建立 .env')
    process.exit(1)
  }
  return vars
}

const env = loadEnv()
const API_KEY    = env.VITE_FIREBASE_API_KEY
const PROJECT_ID = env.VITE_FIREBASE_PROJECT_ID

if (!API_KEY || !PROJECT_ID) {
  console.error('❌ .env 中缺少 VITE_FIREBASE_API_KEY 或 VITE_FIREBASE_PROJECT_ID')
  process.exit(1)
}

const ACCOUNTS = [
  { email: 'admin@company.com', password: 'Admin@2026', name: '系統管理員', role: 'admin',       department: 'all'   },
  { email: 'super@company.com', password: 'Super@2026', name: '業務主管',   role: 'supervisor',  department: 'sales' },
  { email: 'staff@company.com', password: 'Staff@2026', name: '示範員工',   role: 'employee',    department: 'sales' },
]

async function createAccount(account) {
  // 1. 建立 Firebase Auth 帳號
  const authRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: account.email, password: account.password, returnSecureToken: true }),
    }
  )
  const authData = await authRes.json()
  if (authData.error) throw new Error(authData.error.message)

  const uid = authData.localId
  const idToken = authData.idToken

  // 2. 寫入 Firestore users/{uid}
  const fsRes = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
      body: JSON.stringify({
        fields: {
          name:       { stringValue: account.name },
          email:      { stringValue: account.email },
          role:       { stringValue: account.role },
          department: { stringValue: account.department },
          active:     { booleanValue: true },
        },
      }),
    }
  )
  const fsData = await fsRes.json()
  if (fsData.error) throw new Error('Firestore: ' + fsData.error.message)

  return uid
}

async function main() {
  console.log('=== 排班系統初始帳號建立 ===\n')

  for (const account of ACCOUNTS) {
    try {
      const uid = await createAccount(account)
      const roleLabel = { admin: '管理員', supervisor: '主管', employee: '員工' }[account.role]
      console.log(`✅ [${roleLabel}] ${account.name}`)
      console.log(`   Email   : ${account.email}`)
      console.log(`   密碼    : ${account.password}`)
      console.log(`   UID     : ${uid}\n`)
    } catch (e) {
      if (e.message === 'EMAIL_EXISTS') {
        console.log(`⚠️  ${account.email} 已存在，跳過\n`)
      } else {
        console.error(`❌ 建立 ${account.email} 失敗: ${e.message}\n`)
      }
    }
  }

  console.log('完成！請妥善保存以上帳號資訊。')
}

main()
