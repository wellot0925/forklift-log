// 정비 도우미 서버 함수 부르기 (로그인 토큰을 붙여서)
import { doc, setDoc, updateDoc } from 'firebase/firestore'
import { auth, db } from '../firebase.js'
import { MOCK_MODE } from './config.js'

async function token() {
  const u = auth.currentUser
  if (!u) throw new Error('로그인이 필요해요.')
  return u.getIdToken()
}

async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${await token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const ct = res.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await res.json() : null
  if (!res.ok) {
    const e = new Error(data?.error || '서버에 닿지 못했어요.')
    e.status = res.status
    e.limitReached = data?.limitReached
    throw e
  }
  return data
}

// 가짜 데이터 모드: 서버가 돌려준 저장 내용을 브라우저 가짜 창고에 반영
async function applyLocalPersist(ops) {
  if (!MOCK_MODE || !Array.isArray(ops)) return
  for (const o of ops) {
    const [col, id] = o.path.split('/')
    if (o.op === 'set') await setDoc(doc(db, col, id), o.data)
    else await updateDoc(doc(db, col, id), o.data).catch(() => {})
  }
}

export async function askHelper(payload) {
  const r = await call('/api/ask', { method: 'POST', body: payload })
  await applyLocalPersist(r.localPersist)
  return r
}

export async function readPlate(imageDataUrl) {
  return call('/api/read-plate', { method: 'POST', body: { image: imageDataUrl } })
}

export async function fetchToc(model = 'D35S-7') {
  return call(`/api/manual?model=${encodeURIComponent(model)}&kind=toc`)
}

export async function fetchPageText(book, page, model = 'D35S-7') {
  return call(`/api/manual?model=${encodeURIComponent(model)}&kind=text&book=${book}&page=${page}`)
}

// 쪽 그림은 로그인 토큰이 필요해서 <img src> 로 바로 못 씀 → blob 으로 받아 주소를 만듦
const imgCache = new Map()
export async function fetchPageImage(book, page, model = 'D35S-7') {
  const key = `${model}:${book}:${page}`
  if (imgCache.has(key)) return imgCache.get(key)
  const res = await fetch(`/api/manual?model=${encodeURIComponent(model)}&kind=img&book=${book}&page=${page}`, {
    headers: { Authorization: `Bearer ${await token()}` },
  })
  if (!res.ok) {
    let msg = '쪽 그림을 못 불러왔어요.'
    try { msg = (await res.json()).error || msg } catch { /* 그림 대신 다른 응답 */ }
    throw new Error(msg)
  }
  const url = URL.createObjectURL(await res.blob())
  imgCache.set(key, url)
  return url
}
