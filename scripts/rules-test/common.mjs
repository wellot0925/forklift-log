// 규칙 시험 공통: 안전장치 · 규칙 글 읽기 · 시험용 사람(users) 데이터
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(HERE, '..', '..')

// 안전장치: 에뮬레이터 안에서만 돎(npm run test:rules 로 실행). 운영 Firebase 에 닿을 길이 없게 막음.
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_EMULATOR_HUB) {
  throw new Error('에뮬레이터 밖에서는 안 돌림 — npm run test:rules 로 실행하세요')
}

export const PROJECT = 'demo-helper'            // 새 규칙(지금 저장소 규칙)
export const PROJECT_ORIG = 'demo-helper-orig'  // 원래 규칙(origin/master) — 비교용
export const OWNER_UID = 'owner-test-uid'       // 형 계정 자리(가짜)
export const PLACEHOLDER = 'PUT_HELPER_OWNER_UID_HERE'

// 저장소 firestore.rules 는 그대로 두고, 읽은 글에서만 형 계정 자리를 가짜 uid 로 바꿔 에뮬레이터에 넣음
export function firestoreRulesForTest() {
  const src = readFileSync(join(ROOT, 'firestore.rules'), 'utf8')
  const n = src.split(PLACEHOLDER).length - 1
  if (n !== 1) throw new Error(`firestore.rules 에 ${PLACEHOLDER} 가 1번 있어야 하는데 ${n}번 있음`)
  return src.replace(PLACEHOLDER, OWNER_UID)
}
export const firestoreRulesOrigin = () => readFileSync(join(HERE, 'fixtures', 'firestore.rules.origin-master'), 'utf8')
export const storageRules = () => readFileSync(join(ROOT, 'storage.rules'), 'utf8')

// 시험용 사람들
export const USERS = {
  [OWNER_UID]: { username: 'owner', name: '형', status: 'approved', role: 'user' },
  alice: { username: 'alice', name: '앨리스', status: 'approved', role: 'user' },
  bob: { username: 'bob', name: '밥', status: 'approved', role: 'user' },
  admin1: { username: 'admin1', name: '관리자', status: 'approved', role: 'admin' },
  pend: { username: 'pend', name: '대기', status: 'pending', role: 'user' },
  rej: { username: 'rej', name: '거절', status: 'rejected', role: 'user' },
}

export async function seedUsers(fs) {
  const { doc, setDoc } = await import('firebase/firestore')
  for (const [uid, u] of Object.entries(USERS)) {
    await setDoc(doc(fs, 'users', uid), { ...u, email: `${u.username}@fake.local`, createdAt: 1 })
  }
}
