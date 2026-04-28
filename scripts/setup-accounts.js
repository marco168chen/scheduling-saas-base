/**
 * 初始帳號建立腳本
 * 執行：node scripts/setup-accounts.js
 *
 * 若帳號已存在 → 直接登入取得 token 並補寫 Firestore
 * 若帳號不存在 → 建立帳號並寫入 Firestore
 *
 * 帳號清單：
 *   管理員  admin@company.com   / Admin@2026
 *   主管    super@company.com   / Super@2026
 *   員工    staff@company.com   / Staff@2026
 */

import { readFileSync } from 'fs'
import { resolve } from 'path'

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
    console.error('❌ 找不到 .env 檔案')
    process.exit(1)
  }
  return vars
}

const env = loadEnv()
const API_KEY    = env.VITE_FIREBASE_API_KEY
const PROJECT_ID = env.VITE_FIREBASE_PROJECT_ID

if (!API_KEY || !PROJECT_ID) {
  console.error('❌ .env 缺少 VITE_FIREBASE_API_KEY 或 VITE_FIREBASE_PROJECT_ID')
  process.exit(1)
}

const ACCOUNTS = [
  { email: 'admin@company.com', password: 'Admin@2026', name: '系統管理員', role: 'admin',      department: 'all'   },
  { email: 'super@company.com', password: 'Super@2026', name: '業務主管',   role: 'supervisor', department: 'sales' },
  { email: 'staff@company.com', password: 'Staff@2026', name: '示範員工',   role: 'employee',   department: 'sales' },
]

// 建立新帳號
async function signUp(email, password) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  )
  return res.json()
}

// 登入已有帳號
async function signIn(email, password) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  )
  return res.json()
}

// 寫入 Firestore users/{uid}
async function writeFirestore(uid, idToken, data) {
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        fields: {
          name:       { stringValue: data.name },
          email:      { stringValue: data.email },
          role:       { stringValue: data.role },
          department: { stringValue: data.department },
          active:     { booleanValue: true },
        },
      }),
    }
  )
  return res.json()
}

async function setupAccount(account) {
  let uid, idToken, isNew = false

  // 嘗試建立帳號
  const signUpData = await signUp(account.email, account.password)

  if (signUpData.error) {
    if (signUpData.error.message === 'EMAIL_EXISTS') {
      // 帳號已存在 → 改用登入取得 token
      const signInData = await signIn(account.email, account.password)
      if (signInData.error) throw new Error('登入失敗：' + signInData.error.message)
      uid = signInData.localId
      idToken = signInData.idToken
    } else {
      throw new Error(signUpData.error.message)
    }
  } else {
    uid = signUpData.localId
    idToken = signUpData.idToken
    isNew = true
  }

  // 寫入 Firestore 使用者資料
  const fsData = await writeFirestore(uid, idToken, account)
  if (fsData.error) throw new Error('Firestore: ' + fsData.error.message)

  return { uid, isNew }
}

async function main() {
  console.log('=== 頂立汽車排班系統・帳號初始化 ===\n')

  const roleLabel = { admin: '管理員', supervisor: '主管', employee: '員工' }

  for (const account of ACCOUNTS) {
    try {
      const { uid, isNew } = await setupAccount(account)
      const tag = isNew ? '（新建）' : '（已存在，Firestore 已補寫）'
      console.log(`✅ [${roleLabel[account.role]}] ${tag}`)
      console.log(`   帳號：${account.email.split('@')[0]}　　密碼：${account.password}`)
      console.log(`   UID：${uid}\n`)
    } catch (e) {
      console.error(`❌ ${account.email} 失敗：${e.message}\n`)
    }
  }

  console.log('=== 完成！帳號清單 ===')
  console.log('管理員　帳號：admin　　密碼：Admin@2026')
  console.log('主管　　帳號：super　　密碼：Super@2026')
  console.log('員工　　帳號：staff　　密碼：Staff@2026')
}

main()
