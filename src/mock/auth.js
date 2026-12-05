// 가짜 데이터 모드용 firebase/auth 대역. 시험 계정 비밀번호는 모두 test1234.
import { getCol, getDocData } from './db.js'

const KEY = 'mock_auth_uid'
export const MOCK_PASSWORD = 'test1234'
const subs = new Set()
let current = null

function makeUser(uid) {
  const prof = getDocData('users', uid)
  if (!prof) return null
  return {
    uid,
    email: prof.email,
    displayName: prof.name,
    reload: async () => {},
    // 서버(로컬 시험 모드)만 받아 주는 가짜 토큰. 운영 서버는 이 토큰을 거절함.
    getIdToken: async () => `mock-token:${uid}:${encodeURIComponent(getDocData('users', uid)?.name || '')}`,
  }
}

function restore() {
  if (current === null && typeof localStorage !== 'undefined') {
    const uid = localStorage.getItem(KEY)
    current = uid ? makeUser(uid) : null
  }
  return current
}

export function currentUid() { return restore()?.uid || null }

const authObj = {
  get currentUser() { return restore() },
  setPersistence: async () => {},
}
export function getAuth() { return authObj }
export const browserLocalPersistence = {}

function setCurrent(u) {
  current = u
  if (u) localStorage.setItem(KEY, u.uid); else localStorage.removeItem(KEY)
  for (const fn of subs) setTimeout(() => fn(current), 0)
}

export function onAuthStateChanged(_auth, fn) {
  subs.add(fn)
  setTimeout(() => fn(restore()), 0)
  return () => subs.delete(fn)
}

function authErr(code) { const e = new Error(code); e.code = code; return e }

export async function signInWithEmailAndPassword(_auth, email, password) {
  const users = getCol('users')
  const uid = Object.keys(users).find(id => users[id].email === email || `${users[id].username}@forklift-log.internal` === email)
  if (!uid || password !== MOCK_PASSWORD) throw authErr('auth/invalid-credential')
  const u = makeUser(uid)
  setCurrent(u)
  return { user: u }
}
export async function createUserWithEmailAndPassword() { throw authErr('auth/operation-not-allowed') }
export async function signOut() { setCurrent(null) }
export async function updateProfile() {}
export async function deleteUser() {}
export const EmailAuthProvider = { credential: (email, password) => ({ email, password }) }
export async function reauthenticateWithCredential() {}
export async function updatePassword() {}
export async function verifyBeforeUpdateEmail() {}
export async function sendPasswordResetEmail() {}
