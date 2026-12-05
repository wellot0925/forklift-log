// 질문 1건 → 답 만들기 공통 흐름. /api/ask 와 모델 나란히 비교 도구(scripts/compare/compare.mjs)가 같이 쓴다.
// 쪽 고르기(1차 글자 찾기) → (2차 고르기: 작은 모델) → 답 만들기 → 부품번호 검사 → 근거 쪽 검사
// ANTHROPIC_API_KEY 가 없으면 2차 고르기는 모의(점수 순), 답은 "모의 답". 쪽 고르기·검사는 똑같이 진짜로 한다.
import { helperConfig } from "./config.js"
import { selectPages, pickPagesMock, verifyCitations, NOT_FOUND_COVERAGE } from "./select.js"
import { pickPagesWithModel, answerWithModel, sentPageText, NOT_FOUND_TEXT } from "./claude.js"
import { scrub } from "./scrub.js"
import { isPartNumberQuestion, stripPartWords, checkPartNumbers, PART_NOTICE } from "./parts.js"

export function mockAnswer(refs) {
  const lines = [
    "【시험용 모의 답 — 실제 AI 답이 아니에요】",
    "1. 먼저 시동을 끄고 포크를 바닥까지 내린 뒤 주차 브레이크를 채우세요.",
  ]
  refs.forEach((r, i) => lines.push(`${i + 2}. 지침서 "${r.topic || r.chapter}" 부분을 확인하세요. [${r.book} p${r.page}]`))
  lines.push("(키를 넣으면 이 자리에 지침서를 근거로 한 진짜 답이 나와요.)")
  return lines.join("\n")
}

const EMPTY_SEL = { candidates: [], coverage: 0, engine: false, expanded: [], words: [], codes: [] }
const PART_HINT = "\n\n(이 질문은 부품번호를 묻고 있어요. 번호는 쓰지 말고, 준 쪽에 있는 그 부품의 위치·교환 방법만 근거 쪽과 함께 알려 주세요.)"

// manual: loadManual() 결과 / question: 연락처 등을 지운 질문 글
// cases: 비슷한 사례 배열, 또는 (refs) => 사례 배열 (고른 쪽을 보고 사례를 찾을 때)
// history: [{question, answer}] 같은 대화 앞부분 / answerModel: 답 모델(안 주면 환경변수)
// preset: { sel, refs } — 이미 고른 쪽을 그대로 쓸 때(비교 도구에서 B 모델이 A 와 같은 쪽으로 답하게)
export async function answerQuestion({ manual, question, photos = [], cases = [], history = [], answerModel, preset } = {}) {
  const cfg = helperConfig()
  const partQuestion = isPartNumberQuestion(question)
  // 지운 자리 표시([연락처 지움] 등)는 쪽 고르기에서 뺌. 부품번호 질문은 "그 부품"만 남겨 위치·교환 쪽을 찾음
  let selQuestion = String(question || "").replace(/\[(연락처|금액|주소) 지움\]/g, " ")
  if (partQuestion) selQuestion = stripPartWords(selQuestion)

  let costUsd = 0, tokensIn = 0, tokensOut = 0
  let selectCostUsd = 0, answerCostUsd = 0
  const aiModels = []
  const addUsage = (r) => {
    costUsd += r.cost; tokensIn += r.usage?.input_tokens || 0; tokensOut += r.usage?.output_tokens || 0
    aiModels.push(r.model)
  }

  // ① 쪽 고르기
  const t0 = Date.now()
  let sel, refs = []
  if (preset) {
    sel = preset.sel
    refs = preset.refs
  } else {
    sel = selQuestion.trim() ? selectPages(manual, selQuestion) : EMPTY_SEL
    if (cfg.hasApiKey && sel.candidates.length && (sel.coverage >= NOT_FOUND_COVERAGE * 0.6 || photos.length)) {
      const r = await pickPagesWithModel(manual, partQuestion ? selQuestion : question, sel.candidates, photos)
      refs = r.refs
      addUsage(r); selectCostUsd = r.cost
    } else if (!cfg.hasApiKey) {
      refs = pickPagesMock(sel)
    }
  }
  const selectMs = Date.now() - t0

  // ② 비슷한 사례 (고른 쪽을 보고 찾을 수 있게 함수도 받음)
  const caseList = typeof cases === "function" ? await cases(refs) : (cases || [])

  // ③ 답 만들기
  const t1 = Date.now()
  let answer
  let answerModelUsed = null
  if (!refs.length) {
    answer = partQuestion ? PART_NOTICE : NOT_FOUND_TEXT
  } else if (cfg.hasApiKey) {
    const r = await answerWithModel(manual, {
      question: partQuestion ? question + PART_HINT : question,
      refs, photos,
      cases: caseList.map(s => ({ ...s, question: scrub(s.question).text })),
      history: (Array.isArray(history) ? history : []).map(h => ({ question: scrub(h.question).text, answer: String(h.answer || "") })),
      model: answerModel,
    })
    answer = r.text
    addUsage(r); answerCostUsd = r.cost; answerModelUsed = r.model
  } else {
    answer = mockAnswer(refs)
  }
  const answerMs = Date.now() - t1

  // ④ 부품번호 검사: 넘긴 쪽 글에 없는 부품번호 모양 → 그 줄 지우고 안내를 맨 위에 한 번
  const source = refs.map(r => sentPageText(manual, r)).join("\n")
  const parts = checkPartNumbers(answer, source, { partQuestion })
  answer = parts.text

  // ⑤ 근거 쪽 검사: 답에 적힌 쪽이 실제로 넘긴 쪽인지
  const v = verifyCitations(answer, refs)
  let notFound = false
  let citeKeys = v.citations
  if (partQuestion) {
    // 부품번호 질문은 "못 찾았어요"로 바꾸지 않음 — 근거 쪽이 없으면 안내 한 줄만
    if (!refs.length || answer.includes("못 찾았어요") || v.citations.length === 0) { answer = PART_NOTICE; citeKeys = [] }
    else answer = v.text
  } else {
    notFound = !refs.length || answer.includes("못 찾았어요") || v.citations.length === 0
    if (notFound) { answer = NOT_FOUND_TEXT; citeKeys = [] }
    else answer = v.text
  }
  const citations = citeKeys.map(k => {
    const [book, page] = k.split(":")
    const r = refs.find(r => r.book === book && r.page === Number(page))
    return { book, page: Number(page), title: [r?.chapter, r?.topic].filter(Boolean).join(" · ") }
  })

  return {
    sel, refs, cases: caseList, answer, notFound, citations, removedCitations: v.removed,
    partQuestion, partCheck: { removedLines: parts.removedLines, removedNumbers: parts.removedNumbers, noticeAdded: parts.noticeAdded },
    mock: !cfg.hasApiKey, costUsd, tokensIn, tokensOut, aiModels,
    selectCostUsd, answerCostUsd, answerModel: answerModelUsed || answerModel || cfg.answerModel,
    selectMs, answerMs,
  }
}
