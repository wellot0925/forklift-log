// Firestore 보안 규칙 시험 (에뮬레이터 전용: npm run test:rules)
//  - [원래 규칙과 같음] 이 붙은 항목은 origin/master 의 원래 규칙(fixtures/)과 지금 규칙 둘 다에서 같은 결과인지 봄
//  - 시험 이름 앞 번호(①-1 …)는 보고서 표 번호와 같음
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, orderBy, limit,
  serverTimestamp, arrayUnion, deleteField, setLogLevel,
} from 'firebase/firestore'
import {
  ROOT, PROJECT, PROJECT_ORIG, OWNER_UID, firestoreRulesForTest, firestoreRulesOrigin, seedUsers,
} from './common.mjs'

setLogLevel('error')

let NEW, ORIG
before(async () => {
  NEW = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: firestoreRulesForTest() } })
  ORIG = await initializeTestEnvironment({ projectId: PROJECT_ORIG, firestore: { rules: firestoreRulesOrigin() } })
})
after(async () => { await NEW?.cleanup(); await ORIG?.cleanup() })

const ok = p => assertSucceeds(p)
const no = p => assertFails(p)
const as = (env, uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore()

// ── 시험 데이터 (앱·서버가 실제로 쓰는 모양대로) ────────────────
const oldRecord = () => ({ // 옛 앱(origin/master useRecords.add) 모양: author 만 있음
  model: 'D35S-7', symptoms: '옛 증상', cause: '', solution: '옛 해결', unresolved: false,
  author: '옛닉네임', modifiedBy: null, photoUrls: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
})
const newRecord = (uid, name, extra = {}) => ({ // 지금 앱(useRecords.add) 모양
  model: 'D35S-7', symptoms: '새 증상', cause: '', solution: '새 해결', unresolved: false,
  author: name || '', ...(uid ? { authorUid: uid } : {}), ...(name ? { authorName: name } : {}),
  unitNo: '12가3456', modifiedBy: null, photoUrls: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  ...extra,
})
const appUpdate = (extra = {}) => ({ // 지금 앱(useRecords.update) 모양
  model: 'D35S-7', symptoms: '고친 증상', cause: '원인', solution: '고침', unresolved: false,
  unitNo: '34나5678', modifiedBy: '밥', photoUrls: [], updatedAt: serverTimestamp(), ...extra,
})
const oldAppUpdate = () => ({ // 옛 앱(origin/master useRecords.update) 모양
  model: 'D35S-7', symptoms: '옛 앱이 고침', cause: '', solution: 'x', unresolved: false,
  modifiedBy: '옛닉네임', photoUrls: [], updatedAt: serverTimestamp(),
})
const helperCase = (threadId, askedAt) => ({ // api/ask.js caseDoc 모양 (질문자 정보 없음)
  model: 'D35S-7', threadId, askedAt, inputType: ['text'], question: '시동이 안 걸려요', scrubbed: false,
  photoPaths: [], unitNo: '12가3456', answer: '답', notFound: false, citations: [{ book: 'SM1', page: 3 }], opened: [],
  status: 'unknown', suspect: false, suspectReason: null, differs: false, similarShown: [], linkedRecordId: null,
  senior: null, aiModel: 'mock', tokensIn: 0, tokensOut: 0, costUsd: 0, selection: { coverage: 0, candidates: [] },
})

async function reset(env) {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async ctx => {
    const fs = ctx.firestore()
    await seedUsers(fs)
    await setDoc(doc(fs, 'records', 'old1'), oldRecord())
    await setDoc(doc(fs, 'records', 'new1'), newRecord('alice', '앨리스'))
    await setDoc(doc(fs, 'tips', 't1'), { title: '팁', content: '내용', author: 'x', photoUrls: [], createdAt: 1 })
    await setDoc(doc(fs, 'settings', 'admin'), { deletePassword: '1234' })
    await setDoc(doc(fs, 'helperCases', 'c1'), helperCase('th1', 1000))
    await setDoc(doc(fs, 'helperCases', 'c2'), helperCase('th2', 2000))
    await setDoc(doc(fs, 'helperCaseOwners', 'c1'), { askerUid: 'alice', askerName: '앨리스', askedAt: 1000, model: 'D35S-7', unitNo: '12가3456' })
    await setDoc(doc(fs, 'helperCaseOwners', 'c2'), { askerUid: 'bob', askerName: '밥', askedAt: 2000, model: 'D35S-7', unitNo: '' })
    await setDoc(doc(fs, 'helperAskLists', 'l1'), { caseIds: ['c1'], createdAt: 1, copiedAt: null })
    await setDoc(doc(fs, 'helperUsage', '2026-12'), { month: '2026-12', questions: 2, costUsd: 0 })
  })
}
const setUserStatus = (env, uid, status) =>
  env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'users', uid), { status }))

// 새 규칙에서만
function T(name, body) {
  test(name, async () => { await reset(NEW); await body(NEW) })
}
// 원래 규칙과 새 규칙 둘 다에서 같은 결과여야 함
function SAME(name, body) {
  test(`${name} [원래 규칙과 같음]`, async () => {
    for (const [label, env] of [['원래 규칙', ORIG], ['새 규칙', NEW]]) {
      await reset(env)
      try { await body(env) } catch (e) { throw new Error(`${label}에서 다름: ${e.message}`) }
    }
  })
}

const C = (db, ...p) => collection(db, ...p)
const D = (db, ...p) => doc(db, ...p)

// ── ① 옛 기록(author 만, authorUid 없음) ────────────────────────
SAME('①-1 승인된 기사가 옛 기록 한 건 읽기 → 됨', async env => { await ok(getDoc(D(as(env, 'alice'), 'records', 'old1'))) })
SAME('①-2 승인된 기사가 정비일지 목록(createdAt 순) 읽기 → 됨', async env => {
  await ok(getDocs(query(C(as(env, 'alice'), 'records'), orderBy('createdAt', 'desc'))))
})
SAME('①-3 옛 앱 모양(author 만)으로 새로 만들기 → 됨', async env => { await ok(setDoc(D(as(env, 'bob'), 'records', 'x1'), oldRecord())) })
SAME('①-4 옛 앱 모양으로 옛 기록 고치기 → 됨', async env => { await ok(updateDoc(D(as(env, 'bob'), 'records', 'old1'), oldAppUpdate())) })
SAME('①-5 지금 앱 모양(unitNo·modifiedBy)으로 옛 기록 고치기 → 됨', async env => { await ok(updateDoc(D(as(env, 'bob'), 'records', 'old1'), appUpdate())) })
SAME('①-6 옛 기록의 author(옛 닉네임 칸) 고치기 → 됨(원래대로)', async env => { await ok(updateDoc(D(as(env, 'bob'), 'records', 'old1'), { author: '바꾼닉' })) })
SAME('①-7 옛 앱이 새 기록(authorUid 있음)을 고치기 → 됨(작성자 칸 안 건드림)', async env => { await ok(updateDoc(D(as(env, 'bob'), 'records', 'new1'), oldAppUpdate())) })
SAME('①-8 승인된 기사가 옛 기록 지우기 → 됨', async env => { await ok(deleteDoc(D(as(env, 'bob'), 'records', 'old1'))) })
SAME('①-9 승인 대기·거절된 사람은 정비일지 읽기·만들기·고치기·지우기 → 거절', async env => {
  for (const uid of ['pend', 'rej']) {
    const db = as(env, uid)
    await no(getDoc(D(db, 'records', 'old1')))
    await no(getDocs(C(db, 'records')))
    await no(setDoc(D(db, 'records', 'x2'), oldRecord()))
    await no(updateDoc(D(db, 'records', 'old1'), oldAppUpdate()))
    await no(deleteDoc(D(db, 'records', 'old1')))
  }
})

// ── ② 새 기록 만들기: authorUid·authorName 은 자기 것만 ─────────
T('②-1 지금 앱 모양(authorUid=내 uid, authorName=내 이름)으로 만들기 → 됨', async env => {
  await ok(setDoc(D(as(env, 'alice'), 'records', 'n1'), newRecord('alice', '앨리스')))
})
T('②-2 authorUid 를 남의 uid 로 만들기 → 거절', async env => {
  await no(setDoc(D(as(env, 'alice'), 'records', 'n2'), newRecord('bob', '앨리스')))
})
T('②-3 authorUid 는 나, authorName 은 남 이름으로 만들기 → 거절', async env => {
  await no(setDoc(D(as(env, 'alice'), 'records', 'n3'), newRecord('alice', '밥')))
})
T('②-4 authorUid 없이 authorName 만 남 이름으로 만들기 → 거절', async env => {
  await no(setDoc(D(as(env, 'alice'), 'records', 'n4'), newRecord(null, '밥')))
})
T('②-5 이름이 빈 계정: authorUid 만 넣고 만들기 → 됨', async env => {
  await ok(setDoc(D(as(env, 'alice'), 'records', 'n5'), newRecord('alice', '')))
})
T('②-6 관리자도 남의 uid 로 만들기 → 거절', async env => {
  await no(setDoc(D(as(env, 'admin1'), 'records', 'n6'), newRecord('alice', '앨리스')))
})
T('②-7 차 번호(unitNo) 41자 또는 글자 아닌 값 → 거절, 40자 → 됨', async env => {
  const db = as(env, 'alice')
  await no(setDoc(D(db, 'records', 'n7'), newRecord('alice', '앨리스', { unitNo: 'x'.repeat(41) })))
  await no(setDoc(D(db, 'records', 'n8'), newRecord('alice', '앨리스', { unitNo: 1234 })))
  await ok(setDoc(D(db, 'records', 'n9'), newRecord('alice', '앨리스', { unitNo: 'x'.repeat(40) })))
})

// ── ③ 고치기: 작성자 칸은 못 바꿈, 다른 칸은 됨 ─────────────────
T('③-1 남(밥)이 앨리스 새 기록의 내용·unitNo 고치기(앱 모양) → 됨', async env => {
  await ok(updateDoc(D(as(env, 'bob'), 'records', 'new1'), appUpdate()))
})
T('③-2 남의 기록 authorUid 를 내 uid 로 바꾸기 → 거절', async env => {
  await no(updateDoc(D(as(env, 'bob'), 'records', 'new1'), { authorUid: 'bob' }))
})
T('③-3 남의 기록 authorName 을 내 이름으로 바꾸기 → 거절', async env => {
  await no(updateDoc(D(as(env, 'bob'), 'records', 'new1'), { authorName: '밥' }))
})
T('③-4 내 기록이라도 authorName 바꾸기 → 거절', async env => {
  await no(updateDoc(D(as(env, 'alice'), 'records', 'new1'), { authorName: '앨리스2' }))
})
T('③-5 옛 기록에 authorUid 붙이기(남·자기 uid 모두) → 거절', async env => {
  await no(updateDoc(D(as(env, 'bob'), 'records', 'old1'), { authorUid: 'bob' }))
  await no(updateDoc(D(as(env, 'alice'), 'records', 'old1'), { authorUid: 'alice' }))
})
T('③-6 옛 기록에 authorName 붙이기 → 거절', async env => {
  await no(updateDoc(D(as(env, 'bob'), 'records', 'old1'), { authorName: '밥' }))
})
T('③-7 새 기록의 authorUid 지우기(deleteField) → 거절', async env => {
  await no(updateDoc(D(as(env, 'bob'), 'records', 'new1'), { authorUid: deleteField() }))
})
T('③-8 새 기록을 authorUid 없이 통째로 덮어쓰기 → 거절', async env => {
  await no(setDoc(D(as(env, 'bob'), 'records', 'new1'), oldRecord()))
})
T('③-9 관리자도 authorUid 바꾸기 → 거절', async env => {
  await no(updateDoc(D(as(env, 'admin1'), 'records', 'new1'), { authorUid: 'admin1' }))
})
T('③-10 고칠 때 unitNo 41자 → 거절', async env => {
  await no(updateDoc(D(as(env, 'bob'), 'records', 'new1'), appUpdate({ unitNo: 'x'.repeat(41) })))
})

// ── ④ 질문 사례 · 질문자 이름 ───────────────────────────────────
T('④-1 형 계정: 남의 질문자 정보(helperCaseOwners/c1) 한 건 읽기 → 됨', async env => {
  await ok(getDoc(D(as(env, OWNER_UID), 'helperCaseOwners', 'c1')))
})
T('④-2 형 계정: 질문자 정보 전체 목록(where 없이, listAllCases) → 됨', async env => {
  await ok(getDocs(C(as(env, OWNER_UID), 'helperCaseOwners')))
})
T('④-3 본인: 내 질문자 정보 한 건 읽기 → 됨', async env => {
  await ok(getDoc(D(as(env, 'alice'), 'helperCaseOwners', 'c1')))
})
T('④-4 본인: where(askerUid == 내 uid) 목록(listMyCases·linkRecordToCases) → 됨', async env => {
  await ok(getDocs(query(C(as(env, 'alice'), 'helperCaseOwners'), where('askerUid', '==', 'alice'))))
})
T('④-5 다른 기사: 남의 질문자 정보 한 건 → 거절', async env => {
  await no(getDoc(D(as(env, 'alice'), 'helperCaseOwners', 'c2')))
})
T('④-6 다른 기사: 질문자 정보 where 없이 목록 → 거절', async env => {
  await no(getDocs(C(as(env, 'alice'), 'helperCaseOwners')))
})
T('④-7 다른 기사: where(askerUid == 남 uid) 목록 → 거절', async env => {
  await no(getDocs(query(C(as(env, 'alice'), 'helperCaseOwners'), where('askerUid', '==', 'bob'))))
})
T('④-8 다른 관리자: 남의 질문자 정보 한 건·전체 목록·where 목록 → 모두 거절', async env => {
  const db = as(env, 'admin1')
  await no(getDoc(D(db, 'helperCaseOwners', 'c1')))
  await no(getDocs(C(db, 'helperCaseOwners')))
  await no(getDocs(query(C(db, 'helperCaseOwners'), where('askerUid', '==', 'alice'))))
})
T('④-9 승인된 사람: 남의 질문 사례(helperCases) 읽기 → 됨 (이름 칸 없음)', async env => {
  const s = await ok(getDoc(D(as(env, 'bob'), 'helperCases', 'c1')))
  assert.equal('askerName' in s.data() || 'askerUid' in s.data(), false)
})
T('④-10 승인된 사람: 사례 목록(askedAt 순 300건·threadId 로 찾기·전체) → 됨', async env => {
  const db = as(env, 'bob')
  await ok(getDocs(query(C(db, 'helperCases'), orderBy('askedAt', 'desc'), limit(300))))
  await ok(getDocs(query(C(db, 'helperCases'), where('threadId', '==', 'th1'))))
  await ok(getDocs(C(db, 'helperCases')))
})
test('④-11 서버가 저장하는 사례(api/ask.js caseDoc)에 질문자 칸(askerUid·askerName)이 없음 (코드 확인)', t => {
  const src = readFileSync(join(ROOT, 'api', 'ask.js'), 'utf8')
  const m = src.match(/const caseDoc = \{([\s\S]*?)\r?\n\s*\}\r?\n/)
  if (!m) { t.skip('api/ask.js 의 caseDoc 모양이 바뀌어 자동 확인 못 함 — 눈으로 확인'); return }
  assert.doesNotMatch(m[1], /asker/i)
})
T('④-12 승인 대기 사람: 사례·질문자 정보 읽기 → 거절', async env => {
  const db = as(env, 'pend')
  await no(getDoc(D(db, 'helperCases', 'c1')))
  await no(getDocs(C(db, 'helperCases')))
  await no(getDoc(D(db, 'helperCaseOwners', 'c1')))
})
T('④-13 질문자 정보는 앱에서 아무도 못 씀(본인·형 포함)', async env => {
  await no(setDoc(D(as(env, 'alice'), 'helperCaseOwners', 'c9'), { askerUid: 'alice', askerName: '앨리스' }))
  await no(updateDoc(D(as(env, 'alice'), 'helperCaseOwners', 'c1'), { askerName: '가짜' }))
  await no(updateDoc(D(as(env, OWNER_UID), 'helperCaseOwners', 'c1'), { askerName: '가짜' }))
  await no(deleteDoc(D(as(env, OWNER_UID), 'helperCaseOwners', 'c1')))
})
T('④-14 질문 사례 만들기·지우기는 앱에서 아무도 못 함(형·관리자 포함)', async env => {
  await no(setDoc(D(as(env, OWNER_UID), 'helperCases', 'c9'), helperCase('th9', 9)))
  await no(addDoc(C(as(env, 'admin1'), 'helperCases'), helperCase('th9', 9)))
  await no(deleteDoc(D(as(env, 'admin1'), 'helperCases', 'c1')))
  await no(deleteDoc(D(as(env, 'alice'), 'helperCases', 'c1')))
})
T('④-15 물어볼 목록(helperAskLists): 형·관리자 만들기·읽기·고치기 → 됨, 기사 → 거절', async env => {
  const o = as(env, OWNER_UID)
  await ok(addDoc(C(o, 'helperAskLists'), { caseIds: ['c1', 'c2'], createdAt: 1, copiedAt: null }))
  await ok(getDoc(D(o, 'helperAskLists', 'l1')))
  await ok(updateDoc(D(o, 'helperAskLists', 'l1'), { copiedAt: 2 }))
  await ok(getDoc(D(as(env, 'admin1'), 'helperAskLists', 'l1')))
  await no(getDoc(D(as(env, 'alice'), 'helperAskLists', 'l1')))
  await no(addDoc(C(as(env, 'alice'), 'helperAskLists'), { caseIds: [] }))
})
T('④-16 사용량(helperUsage): 형·관리자 읽기 → 됨, 기사 읽기·누구든 쓰기 → 거절', async env => {
  await ok(getDoc(D(as(env, OWNER_UID), 'helperUsage', '2026-12')))
  await ok(getDoc(D(as(env, 'admin1'), 'helperUsage', '2026-12')))
  await no(getDoc(D(as(env, 'alice'), 'helperUsage', '2026-12')))
  await no(setDoc(D(as(env, OWNER_UID), 'helperUsage', '2026-12'), { questions: 0 }))
  await no(setDoc(D(as(env, 'admin1'), 'helperUsage', '2026-12'), { questions: 0 }))
})

// ── ⑤ 로그인 안 한 사람 ─────────────────────────────────────────
SAME('⑤-1 로그인 안 함: 정비일지 읽기·목록·만들기·고치기·지우기 → 거절', async env => {
  const db = as(env, null)
  await no(getDoc(D(db, 'records', 'old1')))
  await no(getDocs(C(db, 'records')))
  await no(setDoc(D(db, 'records', 'u1'), oldRecord()))
  await no(updateDoc(D(db, 'records', 'old1'), oldAppUpdate()))
  await no(deleteDoc(D(db, 'records', 'old1')))
})
SAME('⑤-2 로그인 안 함: 정비팁 읽기·목록·만들기 → 거절', async env => {
  const db = as(env, null)
  await no(getDoc(D(db, 'tips', 't1')))
  await no(getDocs(C(db, 'tips')))
  await no(setDoc(D(db, 'tips', 'u1'), { title: 'x' }))
})
SAME('⑤-3 로그인 안 함: 설정 읽기·쓰기 → 거절', async env => {
  const db = as(env, null)
  await no(getDoc(D(db, 'settings', 'admin')))
  await no(setDoc(D(db, 'settings', 'admin'), { deletePassword: '0' }))
})
T('⑤-4 로그인 안 함: helperCases 읽기·목록·고치기 → 거절', async env => {
  const db = as(env, null)
  await no(getDoc(D(db, 'helperCases', 'c1')))
  await no(getDocs(C(db, 'helperCases')))
  await no(updateDoc(D(db, 'helperCases', 'c1'), { status: 'resolved' }))
})
T('⑤-5 로그인 안 함: helperCaseOwners 읽기·목록·where 목록 → 거절', async env => {
  const db = as(env, null)
  await no(getDoc(D(db, 'helperCaseOwners', 'c1')))
  await no(getDocs(C(db, 'helperCaseOwners')))
  await no(getDocs(query(C(db, 'helperCaseOwners'), where('askerUid', '==', 'alice'))))
})
T('⑤-6 로그인 안 함: helperAskLists·helperUsage 읽기·쓰기 → 거절', async env => {
  const db = as(env, null)
  await no(getDoc(D(db, 'helperAskLists', 'l1')))
  await no(addDoc(C(db, 'helperAskLists'), { caseIds: [] }))
  await no(getDoc(D(db, 'helperUsage', '2026-12')))
  await no(setDoc(D(db, 'helperUsage', '2026-12'), { questions: 0 }))
})
SAME('⑤-7 로그인 안 함: users 는 아이디·이메일 중복 확인용 limit 1 목록만 됨', async env => {
  const db = as(env, null)
  await ok(getDocs(query(C(db, 'users'), where('username', '==', 'alice'), limit(1))))
  await ok(getDocs(query(C(db, 'users'), where('email', '==', 'alice@fake.local'), limit(1))))
})
SAME('⑤-8 로그인 안 함: users limit 없는 목록·limit 2·한 건 읽기·만들기 → 거절', async env => {
  const db = as(env, null)
  await no(getDocs(C(db, 'users')))
  await no(getDocs(query(C(db, 'users'), limit(2))))
  await no(getDoc(D(db, 'users', 'alice')))
  await no(setDoc(D(db, 'users', 'x'), { status: 'pending', role: 'user', username: 'x', name: 'x' }))
})

// ── ⑥ 해결됐어요/아니요(status) · 근거 쪽 · 정비일지 연결 ─────────
T('⑥-1 본인: status 를 resolved → failed → unknown 으로 바꾸기 → 됨', async env => {
  const db = as(env, 'alice')
  for (const s of ['resolved', 'failed', 'unknown']) await ok(updateDoc(D(db, 'helperCases', 'c1'), { status: s }))
})
T('⑥-2 본인: 이상한 status 값(done·빈칸·null·숫자) → 거절', async env => {
  const db = as(env, 'alice')
  for (const s of ['done', '', null, 1]) await no(updateDoc(D(db, 'helperCases', 'c1'), { status: s }))
})
T('⑥-3 다른 기사: 남의 사례 status 바꾸기 → 거절', async env => {
  await no(updateDoc(D(as(env, 'bob'), 'helperCases', 'c1'), { status: 'resolved' }))
})
T('⑥-4 관리자: 남의 사례 status 바꾸기 → 거절', async env => {
  await no(updateDoc(D(as(env, 'admin1'), 'helperCases', 'c1'), { status: 'resolved' }))
})
T('⑥-5 형 계정: 남의 사례 status 바꾸기 → 거절', async env => {
  await no(updateDoc(D(as(env, OWNER_UID), 'helperCases', 'c1'), { status: 'resolved' }))
})
T('⑥-6 본인: 근거 쪽 눌러 봄(opened arrayUnion, markOpened) → 됨 / 남 → 거절', async env => {
  await ok(updateDoc(D(as(env, 'alice'), 'helperCases', 'c1'), { opened: arrayUnion({ book: 'SM1', page: 3, at: 1 }) }))
  await no(updateDoc(D(as(env, 'bob'), 'helperCases', 'c1'), { opened: arrayUnion({ book: 'SM1', page: 3, at: 1 }) }))
})
T('⑥-7 본인: 정비일지 연결(linkedRecordId) → 됨 / 남·관리자 → 거절', async env => {
  await ok(updateDoc(D(as(env, 'alice'), 'helperCases', 'c1'), { linkedRecordId: 'new1' }))
  await no(updateDoc(D(as(env, 'bob'), 'helperCases', 'c1'), { linkedRecordId: 'old1' }))
  await no(updateDoc(D(as(env, 'admin1'), 'helperCases', 'c1'), { linkedRecordId: 'old1' }))
})
T('⑥-8 본인: 허용 안 된 칸(suspect·question·answer)이나 status 와 섞어 바꾸기 → 거절', async env => {
  const db = as(env, 'alice')
  await no(updateDoc(D(db, 'helperCases', 'c1'), { suspect: true }))
  await no(updateDoc(D(db, 'helperCases', 'c1'), { question: '바꿈' }))
  await no(updateDoc(D(db, 'helperCases', 'c1'), { status: 'resolved', answer: '바꿈' }))
})
T('⑥-9 관리자: suspect 표시·해제(setSuspect) → 됨', async env => {
  const db = as(env, 'admin1')
  await ok(updateDoc(D(db, 'helperCases', 'c1'), { suspect: true, suspectReason: 'manual' }))
  await ok(updateDoc(D(db, 'helperCases', 'c1'), { suspect: false, suspectReason: null }))
})
T('⑥-10 관리자: 선배 답(senior)+다름(differs) 적기(setSenior) → 됨', async env => {
  await ok(updateDoc(D(as(env, 'admin1'), 'helperCases', 'c1'), { senior: { result: '다름', memo: '', source: '', at: 1 }, differs: true }))
})
T('⑥-11 형 계정(관리자 아님): setSenior·setSuspect → 됨', async env => {
  const db = as(env, OWNER_UID)
  await ok(updateDoc(D(db, 'helperCases', 'c1'), { senior: { result: '같음', memo: '', source: '', at: 1 } }))
  await ok(updateDoc(D(db, 'helperCases', 'c1'), { suspect: true, suspectReason: 'manual' }))
})
T('⑥-12 관리자: status 를 suspect 와 섞어 바꾸기, 답(answer) 고치기, opened 바꾸기 → 거절', async env => {
  const db = as(env, 'admin1')
  await no(updateDoc(D(db, 'helperCases', 'c1'), { status: 'resolved', suspect: true }))
  await no(updateDoc(D(db, 'helperCases', 'c1'), { answer: '바꿈' }))
  await no(updateDoc(D(db, 'helperCases', 'c1'), { opened: arrayUnion({ book: 'SM1', page: 1, at: 1 }) }))
})
T('⑥-13 다른 기사: suspect·senior 바꾸기 → 거절', async env => {
  const db = as(env, 'bob')
  await no(updateDoc(D(db, 'helperCases', 'c1'), { suspect: true, suspectReason: 'manual' }))
  await no(updateDoc(D(db, 'helperCases', 'c1'), { senior: { result: '같음' } }))
})
T('⑥-14 질문한 본인이 승인 대기로 바뀌면 status 바꾸기 → 거절', async env => {
  await setUserStatus(env, 'alice', 'pending')
  await no(updateDoc(D(as(env, 'alice'), 'helperCases', 'c1'), { status: 'resolved' }))
})
T('⑥-15 질문자 정보가 없는 사례(c9)를 기사가 고치기 → 거절(오류 없이 막힘)', async env => {
  await env.withSecurityRulesDisabled(ctx => setDoc(D(ctx.firestore(), 'helperCases', 'c9'), helperCase('th9', 9)))
  await no(updateDoc(D(as(env, 'alice'), 'helperCases', 'c9'), { status: 'resolved' }))
})

// ── ⑦ 1차에서 안 바뀐 원래 규칙 ─────────────────────────────────
SAME('⑦-1 가입: 내 문서를 pending·user 로 만들기 → 됨', async env => {
  await ok(setDoc(D(as(env, 'newbie'), 'users', 'newbie'), { username: 'newbie', name: '새사람', status: 'pending', role: 'user', email: 'n@fake.local', createdAt: 1 }))
})
SAME('⑦-2 가입: 스스로 approved 또는 admin 으로 만들기, 남의 문서 만들기 → 거절', async env => {
  const db = as(env, 'newbie')
  await no(setDoc(D(db, 'users', 'newbie'), { username: 'n', name: 'n', status: 'approved', role: 'user' }))
  await no(setDoc(D(db, 'users', 'newbie'), { username: 'n', name: 'n', status: 'pending', role: 'admin' }))
  await no(setDoc(D(db, 'users', 'other'), { username: 'n', name: 'n', status: 'pending', role: 'user' }))
})
SAME('⑦-3 자가 승인 막힘: 대기·일반 사용자가 자기 status·role 바꾸기 → 거절', async env => {
  await no(updateDoc(D(as(env, 'pend'), 'users', 'pend'), { status: 'approved' }))
  await no(updateDoc(D(as(env, 'alice'), 'users', 'alice'), { role: 'admin' }))
})
SAME('⑦-4 본인: 이름·이메일·pendingEmail 바꾸기 → 됨, 거절된 본인 → pending 되돌리기 됨', async env => {
  await ok(updateDoc(D(as(env, 'alice'), 'users', 'alice'), { name: '앨리스2' }))
  await ok(updateDoc(D(as(env, 'alice'), 'users', 'alice'), { email: 'a2@fake.local', pendingEmail: 'p@fake.local' }))
  await ok(updateDoc(D(as(env, 'rej'), 'users', 'rej'), { status: 'pending' }))
})
SAME('⑦-5 관리자: 남의 status·role 바꾸기(승인·관리자 지정·해제) → 됨, 지우기 → 거절', async env => {
  const db = as(env, 'admin1')
  await ok(updateDoc(D(db, 'users', 'pend'), { status: 'approved' }))
  await ok(updateDoc(D(db, 'users', 'alice'), { role: 'admin' }))
  await ok(updateDoc(D(db, 'users', 'alice'), { status: 'pending', role: 'user' }))
  await no(deleteDoc(D(db, 'users', 'bob')))
})
SAME('⑦-6 users 읽기: 본인 됨·남 거절·관리자 남 됨·관리자 전체 목록 됨·일반 전체 목록 거절', async env => {
  await ok(getDoc(D(as(env, 'alice'), 'users', 'alice')))
  await no(getDoc(D(as(env, 'alice'), 'users', 'bob')))
  await ok(getDoc(D(as(env, 'admin1'), 'users', 'bob')))
  await ok(getDocs(query(C(as(env, 'admin1'), 'users'), orderBy('createdAt', 'desc'))))
  await no(getDocs(C(as(env, 'alice'), 'users')))
})
SAME('⑦-7 설정(settings): 승인자 읽기 됨·대기 읽기 거절·일반 쓰기 거절·관리자 쓰기 됨', async env => {
  await ok(getDoc(D(as(env, 'alice'), 'settings', 'admin')))
  await no(getDoc(D(as(env, 'pend'), 'settings', 'admin')))
  await no(setDoc(D(as(env, 'alice'), 'settings', 'admin'), { deletePassword: '0' }))
  await ok(setDoc(D(as(env, 'admin1'), 'settings', 'admin'), { deletePassword: '9' }))
})
SAME('⑦-8 정비팁(tips): 승인자 읽기·목록·만들기·고치기·지우기 → 됨', async env => {
  const db = as(env, 'alice')
  await ok(getDoc(D(db, 'tips', 't1')))
  await ok(getDocs(query(C(db, 'tips'), orderBy('createdAt', 'desc'))))
  await ok(setDoc(D(db, 'tips', 't2'), { title: '새 팁', author: 'a', photoUrls: [], createdAt: 2 }))
  await ok(updateDoc(D(db, 'tips', 't1'), { title: '고침' }))
  await ok(deleteDoc(D(db, 'tips', 't1')))
})
SAME('⑦-9 정비팁: 승인 대기·거절된 사람 읽기·목록·만들기 → 거절', async env => {
  for (const uid of ['pend', 'rej']) {
    const db = as(env, uid)
    await no(getDoc(D(db, 'tips', 't1')))
    await no(getDocs(C(db, 'tips')))
    await no(setDoc(D(db, 'tips', 't3'), { title: 'x' }))
  }
})
