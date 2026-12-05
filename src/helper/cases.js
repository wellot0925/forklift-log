// 질문 사례 읽기·고치기 (Firestore). 쓸 수 있는 칸은 보안 규칙과 같게:
//  본인: status / opened / linkedRecordId,  형·관리자: suspect / differs / senior
import {
  collection, doc, getDoc, getDocs, query, where, orderBy, limit, updateDoc, addDoc, arrayUnion,
} from 'firebase/firestore'
import { db } from '../firebase.js'
import { LINK_DAYS, normUnit } from './config.js'

const DAY = 86400000

export async function getCase(id) {
  const s = await getDoc(doc(db, 'helperCases', id))
  return s.exists() ? { id, ...s.data() } : null
}

export async function listMyCases(uid) {
  const owners = await getDocs(query(collection(db, 'helperCaseOwners'), where('askerUid', '==', uid)))
  const list = await Promise.all(owners.docs.map(d => getCase(d.id)))
  return list.filter(Boolean).sort((a, b) => b.askedAt - a.askedAt)
}

// 형 화면용. 이름은 형 계정만 읽을 수 있음(규칙) — 다른 계정이면 모두 "기사님"
export async function listAllCases({ canSeeNames }) {
  const snap = await getDocs(query(collection(db, 'helperCases'), orderBy('askedAt', 'desc'), limit(300)))
  const cases = snap.docs.map(d => ({ id: d.id, ...d.data() }))
  const names = new Map()
  if (canSeeNames) {
    try {
      const o = await getDocs(collection(db, 'helperCaseOwners'))
      o.docs.forEach(d => names.set(d.id, d.data().askerName || ''))
    } catch { /* 규칙에 막히면 이름 없이 */ }
  }
  return cases.map(c => ({ ...c, askerName: names.get(c.id) || '기사님' }))
}

export async function listThread(threadId) {
  const snap = await getDocs(query(collection(db, 'helperCases'), where('threadId', '==', threadId)))
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.askedAt - b.askedAt)
}

export const setCaseStatus = (id, status) => updateDoc(doc(db, 'helperCases', id), { status })

export const markOpened = (id, book, page) =>
  updateDoc(doc(db, 'helperCases', id), { opened: arrayUnion({ book, page: Number(page), at: Date.now() }) })

export const setSuspect = (id, suspect) =>
  updateDoc(doc(db, 'helperCases', id), { suspect, suspectReason: suspect ? 'manual' : null })

export const setSenior = (id, { result, memo, source }) =>
  updateDoc(doc(db, 'helperCases', id), {
    senior: { result, memo: memo || '', source: source || '', at: Date.now() },
    ...(result === '다름' ? { differs: true } : {}),
  })

export const createAskList = caseIds =>
  addDoc(collection(db, 'helperAskLists'), { caseIds, createdAt: Date.now(), copiedAt: null })

export async function getAskList(id) {
  const s = await getDoc(doc(db, 'helperAskLists', id))
  return s.exists() ? { id, ...s.data() } : null
}
export const markAskListCopied = id => updateDoc(doc(db, 'helperAskLists', id), { copiedAt: Date.now() })

export async function getUsage(month) {
  const s = await getDoc(doc(db, 'helperUsage', month))
  return s.exists() ? s.data() : null
}

// 정비일지 저장 직후: 최근 LINK_DAYS 일 안에 내가 한 질문 중 같은 모델 + 같은 차 번호인 것에 이 정비일지를 연결.
// (형이 정한 규칙: 같은 사람 · 같은 모델 · 같은 차 번호. 차 번호가 비어 있으면 연결하지 않음)
export async function linkRecordToCases({ recordId, uid, model, unitNo }) {
  const unit = normUnit(unitNo)
  if (!uid || !model || !unit) return 0
  const since = Date.now() - LINK_DAYS * DAY
  const owners = await getDocs(query(collection(db, 'helperCaseOwners'), where('askerUid', '==', uid)))
  let n = 0
  for (const d of owners.docs) {
    const o = d.data()
    if ((o.askedAt || 0) < since || o.model !== model || normUnit(o.unitNo) !== unit) continue
    const c = await getCase(d.id)
    if (!c || c.linkedRecordId) continue
    await updateDoc(doc(db, 'helperCases', d.id), { linkedRecordId: recordId })
    n++
  }
  return n
}
