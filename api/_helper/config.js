// 정비 도우미 서버 설정. 값은 모두 환경변수(Vercel 설정)에서 읽는다 — 키 값은 코드·git 에 절대 넣지 않음.
import path from "node:path"

export const IS_VERCEL = Boolean(process.env.VERCEL)
// 로컬 시험(노트북의 dev-api-server)일 때만 true. Vercel(미리보기·운영)에서는 항상 false.
export const IS_LOCAL_TEST = !IS_VERCEL && process.env.HELPER_LOCAL_TEST === "1"

export function helperConfig() {
  return {
    // 답 만드는 모델 — 환경변수 하나로 바꿈 (싼 모델: claude-haiku-5-5)
    answerModel: process.env.HELPER_MODEL || "claude-sonnet-5-5",
    // 쪽 2차 고르기·명판 읽기용 작은 모델
    selectModel: process.env.HELPER_SELECT_MODEL || "claude-haiku-5-5",
    monthlyLimitUsd: Number(process.env.HELPER_MONTHLY_LIMIT_USD || 30),
    ownerUid: (process.env.HELPER_OWNER_UID || "").trim(),
    hasApiKey: Boolean(process.env.ANTHROPIC_API_KEY),
    hasServiceAccount: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT),
    // 지침서 자료 폴더 (시험 때는 노트북 manual-helper, 나중엔 Storage). git 에 안 들어가는 경로.
    manualDir: process.env.HELPER_MANUAL_DIR || path.join("C:\\Users\\lover\\psc\\manual-helper"),
  }
}

// 1백만 토큰당 달러 (2026-12 공식 가격). 캐시 읽기는 입력의 10%, 캐시 쓰기는 1.25배로 계산.
export const PRICES = {
  "claude-sonnet-5-5": { in: 2.0, out: 10.0, cacheRead: 0.1 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01 },
  "claude-opus-5-5": { in: 4.0, out: 20.0, cacheRead: 0.2 },
}

export function costOf(model, usage) {
  if (!usage) return 0
  const p = PRICES[model] || PRICES["claude-sonnet-5-5"]
  const inTok = usage.input_tokens || 0
  const outTok = usage.output_tokens || 0
  const cr = usage.cache_read_input_tokens || 0
  const cw = usage.cache_creation_input_tokens || 0
  return (inTok * p.in + cw * p.in * 1.25 + cr * p.cacheRead + outTok * p.out) / 1e6
}

export function monthKey(d = new Date()) {
  // 한국 시간 기준 달
  const k = new Date(d.getTime() + 9 * 3600 * 1000)
  return `${k.getUTCFullYear()}-${String(k.getUTCMonth() + 1).padStart(2, "0")}`
}
