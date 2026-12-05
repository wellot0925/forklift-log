// Claude 호출 모음. ANTHROPIC_API_KEY 가 없으면 아무것도 부르지 않는다(모의 답).
// 시범 1차에서는 키가 없으므로 이 파일의 실제 호출 부분은 아직 한 번도 돌지 않았다 — 키 넣은 뒤 시험 필요.
import Anthropic from "@anthropic-ai/sdk"
import { helperConfig, costOf } from "./config.js"
import { cleanPageText } from "./select.js"

let client = null
function getClient() {
  if (!client) client = new Anthropic({ timeout: 50_000, maxRetries: 1 })
  return client
}

// Sonnet 5.5 는 안전 분류기가 거절할 때 같은 요청을 다른 모델로 이어 주는 서버측 대체를 켠다.
async function create(params) {
  const c = getClient()
  if (params.model === "claude-sonnet-5-5" || params.model === "claude-opus-5-5") {
    return c.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
  }
  return c.messages.create(params)
}

function textOf(msg) {
  return (msg.content || []).filter(b => b.type === "text").map(b => b.text).join("\n").trim()
}

export const NOT_FOUND_TEXT = "지침서에서는 못 찾았어요."

// 답 만들 때 규칙(앞부분 고정 → 프롬프트 캐싱으로 비용 줄임)
const ANSWER_RULES = `너는 두산 지게차 정비 기사를 돕는 "정비 도우미"야. 아래 규칙을 꼭 지켜.
1. 함께 준 <page> 지침서 쪽에 있는 내용으로만 답해. 문장마다 [SM1038 p332] 처럼 근거 쪽을 달아.
2. 준 쪽에 답이 없으면 지어내지 말고 정확히 "${NOT_FOUND_TEXT}" 라고만 해.
3. 안전 주의(시동 끄기, 포크 내리기, 유압 압력 빼기, 주차 브레이크)를 먼저 한 줄로 말해.
4. 답은 번호 매긴 짧은 단계로, 쉬운 말로. 숫자(토크·압력·간극)는 쪽에 적힌 그대로 단위까지.
5. <case> 현장 사례 중 status=failed 는 "이 방법은 안 통했어요" 로 알고 첫 번째로 권하지 마.
6. 지침서와 현장 사례(선임 확인)가 다르면 둘 다 말하고 "지침서와 다름" 이라고 써.
7. 사례에 사람 이름·연락처가 있어도 말하지 마.
8. 부품번호·가격은 절대 지어내지 마. 부품번호를 물으면 번호는 쓰지 말고, 준 쪽에 있는 그 부품의 위치·교환 방법만 근거 쪽과 함께 알려 줘.`

// 답 만들 때 AI 에 넘기는 쪽 글 (부품번호 검사도 이 글과 비교함 — pipeline.js)
export function sentPageText(manual, ref) {
  const p = manual.pages.get(`${ref.book}:${ref.page}`)
  return cleanPageText(p?.text || "").slice(0, 4000)
}

function pageBlock(manual, ref) {
  const text = sentPageText(manual, ref)
  return `<page book="${ref.book}" page="${ref.page}" title="${(ref.topic || "").replace(/"/g, "'")}">\n${text}\n</page>`
}

// 2차 고르기(작은 모델): 후보 20쪽의 제목·첫 줄만 보여 주고 4~6쪽 번호를 받음
export async function pickPagesWithModel(manual, question, candidates, photos = []) {
  const cfg = helperConfig()
  const list = candidates.map(c => {
    const p = manual.pages.get(`${c.book}:${c.page}`)
    const first = cleanPageText(p?.text || "").split("\n").slice(0, 3).join(" ").slice(0, 120)
    return `${c.book} p${c.page} | ${c.chapter} | ${c.topic} | ${c.kind} | ${first}`
  }).join("\n")
  const content = [
    ...photos.map(d => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: d } })),
    { type: "text", text: `정비 질문: ${question}\n\n후보 쪽 목록:\n${list}\n\n질문에 답하는 데 꼭 필요한 쪽을 4~6개 골라. 관련 쪽이 하나도 없으면 NONE.\n답은 한 줄로만: 예) SM1038 p332, SM1038 p334` },
  ]
  const msg = await create({
    model: cfg.selectModel, max_tokens: 300,
    output_config: { effort: "low" },
    messages: [{ role: "user", content }],
  })
  const out = textOf(msg)
  const refs = []
  for (const m of out.matchAll(/(SM\d{4})\s*p\.?\s*(\d{1,4})/gi)) {
    const c = candidates.find(c => c.book === m[1].toUpperCase() && c.page === Number(m[2]))
    if (c && !refs.includes(c)) refs.push(c)
  }
  return { refs: /NONE/i.test(out) && !refs.length ? [] : refs.slice(0, 6), usage: msg.usage, model: cfg.selectModel, cost: costOf(cfg.selectModel, msg.usage) }
}

// 답 만들기(본 모델). model 을 주면 그 모델로(모델 나란히 비교용), 안 주면 환경변수 HELPER_MODEL(기본 Sonnet).
export async function answerWithModel(manual, { question, refs, cases, history, photos = [], model }) {
  const cfg = helperConfig()
  const answerModel = model || cfg.answerModel
  const pages = refs.map(r => pageBlock(manual, r)).join("\n\n")
  const caseText = cases.length
    ? cases.map(c => `<case status="${c.status || "unknown"}"${c.senior ? ` senior="${c.senior.result}"` : ""}>${c.question}${c.senior?.memo ? `\n선임 메모: ${c.senior.memo}` : ""}${c.solution ? `\n정비일지 해결: ${c.solution}` : ""}</case>`).join("\n")
    : "(없음)"
  const messages = []
  for (const h of (history || []).slice(-4)) {
    messages.push({ role: "user", content: h.question })
    messages.push({ role: "assistant", content: h.answer })
  }
  messages.push({
    role: "user",
    content: [
      ...photos.map(d => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: d } })),
      { type: "text", text: `지침서 쪽:\n${pages}\n\n현장 사례:\n${caseText}\n\n질문: ${question}` },
    ],
  })
  const msg = await create({
    model: answerModel, max_tokens: 2000,
    output_config: { effort: "medium" },
    system: [{ type: "text", text: ANSWER_RULES, cache_control: { type: "ephemeral" } }],
    messages,
  })
  if (msg.stop_reason === "refusal") return { text: NOT_FOUND_TEXT, usage: msg.usage, model: answerModel, cost: costOf(answerModel, msg.usage) }
  return { text: textOf(msg), usage: msg.usage, model: answerModel, cost: costOf(answerModel, msg.usage) }
}

// 명판 사진에서 차대번호·호기 읽기 (사진은 읽기에만 쓰고 저장 안 함)
export async function readPlateWithModel(base64Jpeg) {
  const cfg = helperConfig()
  const msg = await create({
    model: cfg.selectModel, max_tokens: 200,
    output_config: { effort: "low" },
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: base64Jpeg } },
        { type: "text", text: "지게차 명판 사진이야. 차대번호(Serial No.)를 그대로 읽어 한 줄로만 답해. 안 보이면 NONE." },
      ],
    }],
  })
  const out = textOf(msg).split("\n")[0].trim()
  return { unitNo: /NONE/i.test(out) ? "" : out.replace(/^[^A-Za-z0-9가-힣]+/, "").slice(0, 40), cost: costOf(cfg.selectModel, msg.usage) }
}
