// firebase-admin 준비 + 로그인 토큰 확인.
// 운영(Vercel)에서는 반드시 토큰을 확인한다. 서비스 계정 키(FIREBASE_SERVICE_ACCOUNT)가 없으면 거절.
// 노트북 로컬 시험(HELPER_LOCAL_TEST=1, Vercel 아님)에서만 확인을 건너뛰고 가짜 토큰을 받는다.
import { IS_LOCAL_TEST, helperConfig } from "./config.js"

let adminCache = null

export async function getAdmin() {
  if (adminCache) return adminCache
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) return null
  const { initializeApp, cert, getApps } = await import("firebase-admin/app")
  const { getAuth } = await import("firebase-admin/auth")
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore")
  const { getStorage } = await import("firebase-admin/storage")
  const sa = JSON.parse(raw)
  const app = getApps()[0] || initializeApp({
    credential: cert(sa),
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || `${sa.project_id}.appspot.com`,
  })
  adminCache = { auth: getAuth(app), db: getFirestore(app), storage: getStorage(app), FieldValue }
  return adminCache
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

// 요청한 사람 확인. 돌려주는 값: { uid, name, local }
// pilotOnly=true 면 시범 기간 규칙(HELPER_OWNER_UID 계정만)도 확인.
export async function requireUser(req, { pilotOnly = true } = {}) {
  const cfg = helperConfig()
  const header = req.headers?.authorization || req.headers?.Authorization || ""
  const token = header.startsWith("Bearer ") ? header.slice(7) : ""
  if (!token) throw new HttpError(401, "로그인이 필요해요.")

  let who
  if (IS_LOCAL_TEST && token.startsWith("mock-token:")) {
    // 로컬 시험 전용: 가짜 데이터 모드 브라우저가 보내는 토큰
    const [, uid, name = ""] = token.split(":")
    who = { uid, name: decodeURIComponent(name), local: true }
  } else {
    const admin = await getAdmin()
    if (!admin) throw new HttpError(503, "서버 설정(서비스 계정)이 아직 안 됐어요.")
    let decoded
    try {
      decoded = await admin.auth.verifyIdToken(token)
    } catch {
      throw new HttpError(401, "로그인이 만료됐어요. 다시 로그인해 주세요.")
    }
    const snap = await admin.db.doc(`users/${decoded.uid}`).get()
    const prof = snap.exists ? snap.data() : null
    if (!prof || prof.status !== "approved") throw new HttpError(403, "승인된 계정만 쓸 수 있어요.")
    who = { uid: decoded.uid, name: prof.name || "", role: prof.role, local: false }
  }

  if (pilotOnly) {
    // 시범 기간: 형 계정 하나만. 값이 비어 있으면 아무도 못 씀.
    if (!cfg.ownerUid || who.uid !== cfg.ownerUid) throw new HttpError(403, "정비 도우미는 아직 준비 중이에요.")
  }
  return who
}

export function sendError(res, err) {
  const status = err instanceof HttpError ? err.status : 500
  if (status === 500) console.error("helper api error:", err)
  res.status(status).json({ error: status === 500 ? "서버에서 문제가 생겼어요. 잠시 뒤 다시 해 주세요." : err.message })
}

// Vercel 은 JSON 본문을 req.body 로 풀어 준다. 로컬 서버도 같은 모양으로 맞춰 둠.
export function readBody(req) {
  const b = req.body
  if (!b) return {}
  if (typeof b === "string") { try { return JSON.parse(b) } catch { return {} } }
  return b
}
