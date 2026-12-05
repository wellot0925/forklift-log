// 가짜 데이터 모드용 firebase/firestore 대역. 앱이 쓰는 함수만 흉내 냄.
import { getCol, getDocData, putDoc, delDoc, subscribe, revive, freeze, Timestamp } from './db.js'
import { currentUid } from './auth.js'

export { Timestamp }
/* global __HELPER_OWNER_UID__ */
const OWNER = typeof __HELPER_OWNER_UID__ !== 'undefined' ? __HELPER_OWNER_UID__ : ''

export function initializeFirestore() { return { type: 'db' } }
export function getFirestore() { return { type: 'db' } }
export function persistentLocalCache() { return {} }
export function persistentMultipleTabManager() { return {} }

const rid = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4)

export function collection(_db, name) { return { type: 'col', col: name } }
export function doc(a, b, c) {
  if (a?.type === 'col') return { type: 'doc', col: a.col, id: b ?? rid() }
  return { type: 'doc', col: b, id: c }
}
export function where(field, op, value) { return { kind: 'where', field, op, value } }
export function orderBy(field, dir = 'asc') { return { kind: 'orderBy', field, dir } }
export function limit(n) { return { kind: 'limit', n } }
export function query(ref, ...cons) { return { type: 'query', col: ref.col, cons: [...(ref.cons || []), ...cons] } }

const SENT = '__mock_sentinel'
export function serverTimestamp() { return { [SENT]: 'ts' } }
export function deleteField() { return { [SENT]: 'del' } }
export function arrayUnion(...items) { return { [SENT]: 'union', items } }
export function increment(n) { return { [SENT]: 'inc', n } }

class PermissionError extends Error {
  constructor() { super('Missing or insufficient permissions.'); this.code = 'permission-denied' }
}

// 규칙 흉내: 질문자 정보는 본인 것 또는 형 계정만 읽기
function canRead(col, data) {
  if (col !== 'helperCaseOwners') return true
  const me = currentUid()
  return Boolean(me) && (data?.askerUid === me || (OWNER && me === OWNER))
}

function snap(col, id) {
  const raw = getDocData(col, id)
  return {
    id, ref: { type: 'doc', col, id },
    exists: () => raw !== undefined,
    data: () => (raw === undefined ? undefined : revive(raw)),
  }
}

function plain(v) { return v instanceof Timestamp ? v.toMillis() : v }
function cmp(a, b) { a = plain(a); b = plain(b); return a < b ? -1 : a > b ? 1 : 0 }

function runQuery(q) {
  const all = Object.keys(getCol(q.col)).map(id => snap(q.col, id)).filter(s => canRead(q.col, s.data()))
  let rows = all
  for (const c of q.cons || []) {
    if (c.kind === 'where') {
      rows = rows.filter(s => {
        const v = s.data()[c.field]
        switch (c.op) {
          case '==': return cmp(v, c.value) === 0
          case '!=': return cmp(v, c.value) !== 0
          case '>=': return cmp(v, c.value) >= 0
          case '<=': return cmp(v, c.value) <= 0
          case '>': return cmp(v, c.value) > 0
          case '<': return cmp(v, c.value) < 0
          case 'in': return c.value.includes(v)
          case 'array-contains': return Array.isArray(v) && v.includes(c.value)
          default: return true
        }
      })
    }
  }
  const ob = (q.cons || []).filter(c => c.kind === 'orderBy')
  if (ob.length) rows.sort((a, b) => { for (const o of ob) { const r = cmp(a.data()[o.field], b.data()[o.field]); if (r) return o.dir === 'desc' ? -r : r } return 0 })
  const lim = (q.cons || []).find(c => c.kind === 'limit')
  if (lim) rows = rows.slice(0, lim.n)
  return { docs: rows, empty: rows.length === 0, size: rows.length, forEach: fn => rows.forEach(fn) }
}

export async function getDoc(ref) {
  const s = snap(ref.col, ref.id)
  if (s.exists() && !canRead(ref.col, s.data())) throw new PermissionError()
  return s
}
export async function getDocs(q) { return runQuery(q.type === 'col' ? { col: q.col, cons: [] } : q) }

export function onSnapshot(ref, next, onErr) {
  const emit = () => {
    try {
      if (ref.type === 'doc') {
        const s = snap(ref.col, ref.id)
        if (s.exists() && !canRead(ref.col, s.data())) throw new PermissionError()
        next(s)
      } else next(runQuery(ref.type === 'col' ? { col: ref.col, cons: [] } : ref))
    } catch (e) { onErr?.(e) }
  }
  setTimeout(emit, 0)
  return subscribe(emit)
}

function applyWrite(prev, data) {
  const out = { ...(prev || {}) }
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && v[SENT]) {
      if (v[SENT] === 'ts') out[k] = { __ts: Date.now() }
      else if (v[SENT] === 'del') delete out[k]
      else if (v[SENT] === 'union') out[k] = [...(out[k] || []), ...v.items.map(freeze).filter(x => !(out[k] || []).some(y => JSON.stringify(y) === JSON.stringify(x)))]
      else if (v[SENT] === 'inc') out[k] = (out[k] || 0) + v.n
    } else out[k] = freeze(v)
  }
  return out
}

export async function setDoc(ref, data, opts) {
  putDoc(ref.col, ref.id, applyWrite(opts?.merge ? getDocData(ref.col, ref.id) : {}, data))
}
export async function updateDoc(ref, data) {
  const prev = getDocData(ref.col, ref.id)
  if (prev === undefined) { const e = new Error('No document to update'); e.code = 'not-found'; throw e }
  putDoc(ref.col, ref.id, applyWrite(prev, data))
}
export async function deleteDoc(ref) { delDoc(ref.col, ref.id) }
export async function addDoc(colRef, data) { const ref = doc(colRef); await setDoc(ref, data); return ref }
export function writeBatch() {
  const ops = []
  return {
    set: (r, d, o) => ops.push(() => setDoc(r, d, o)),
    update: (r, d) => ops.push(() => updateDoc(r, d)),
    delete: r => ops.push(() => deleteDoc(r)),
    commit: async () => { for (const op of ops) await op() },
  }
}
