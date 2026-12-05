// 가짜 데이터 모드(시험 전용): 운영 Firebase 대신 브라우저 안에 둔 작은 데이터 창고.
// `npm run dev:mock` 일 때만 vite 가 firebase/* 대신 이 폴더를 씀 → 운영 Firebase 읽기·쓰기 0.
// 새로고침해도 남도록 localStorage 에 저장. 처음 열면 시험용 사용자·기록을 채움.
const KEY = 'mockdb_v1'
const listeners = new Set()

export class Timestamp {
  constructor(ms) { this._ms = ms }
  toDate() { return new Date(this._ms) }
  toMillis() { return this._ms }
  get seconds() { return Math.floor(this._ms / 1000) }
  static now() { return new Timestamp(Date.now()) }
  static fromMillis(ms) { return new Timestamp(ms) }
}

const DAY = 86400000
function seed() {
  const now = Date.now()
  const ts = ms => ({ __ts: ms })
  return {
    users: {
      'mock-hyung': { username: 'hyung', name: '김형', email: 'hyung@test.local', status: 'approved', role: 'admin', createdAt: ts(now - 300 * DAY) },
      'mock-admin2': { username: 'admin2', name: '박관리', email: 'admin2@test.local', status: 'approved', role: 'admin', createdAt: ts(now - 200 * DAY) },
      'mock-gisa1': { username: 'gisa1', name: '이기사', email: 'gisa1@test.local', status: 'approved', role: 'user', createdAt: ts(now - 100 * DAY) },
    },
    settings: { admin: { password: '0000' } },
    records: {
      // 옛 기록: 기기 닉네임 author 만 있음 (authorUid·authorName·unitNo 없음)
      'old-rec-1': { model: 'D35S-7', symptoms: '포크 상승 속도 느림', cause: '작동유 부족', solution: '작동유 보충 후 정상', unresolved: false, author: '현장닉네임', modifiedBy: null, photoUrls: [], createdAt: ts(now - 40 * DAY), updatedAt: ts(now - 40 * DAY) },
      'old-rec-2': { model: 'D50S-7', symptoms: '엔진 과열 경고등', cause: '', solution: '', unresolved: true, author: '', modifiedBy: null, photoUrls: [], createdAt: ts(now - 30 * DAY), updatedAt: ts(now - 30 * DAY) },
    },
    tips: {},
    helperCases: {},
    helperCaseOwners: {},
    helperAskLists: {},
    helperUsage: {},
  }
}

let data = null
function load() {
  if (data) return data
  try { data = JSON.parse(localStorage.getItem(KEY) || 'null') } catch { data = null }
  if (!data) { data = seed(); save() }
  return data
}
function save() { localStorage.setItem(KEY, JSON.stringify(data)) }

// 저장된 {__ts} → Timestamp 로 바꿔서 돌려줌
export function revive(v) {
  if (v && typeof v === 'object') {
    if ('__ts' in v && Object.keys(v).length === 1) return new Timestamp(v.__ts)
    if (Array.isArray(v)) return v.map(revive)
    const o = {}
    for (const [k, x] of Object.entries(v)) o[k] = revive(x)
    return o
  }
  return v
}
export function freeze(v) {
  if (v instanceof Timestamp) return { __ts: v._ms }
  if (v && typeof v === 'object') {
    if (Array.isArray(v)) return v.map(freeze)
    const o = {}
    for (const [k, x] of Object.entries(v)) o[k] = freeze(x)
    return o
  }
  return v
}

export function getCol(col) { const d = load(); return d[col] || (d[col] = {}) }
export function getDocData(col, id) { return getCol(col)[id] }
export function putDoc(col, id, value) { getCol(col)[id] = value; save(); notify() }
export function delDoc(col, id) { delete getCol(col)[id]; save(); notify() }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }
// 진짜 Firestore 처럼 로컬 쓰기 직후 바로 구독자에게 알림
function notify() { for (const fn of [...listeners]) fn() }

export function resetMockDb() { data = seed(); save(); notify() }
if (typeof window !== 'undefined') window.__mockdb = { reset: resetMockDb, raw: () => load(), put: putDoc }
