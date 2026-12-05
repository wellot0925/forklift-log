// 정비 도우미 모델 나란히 비교 (노트북에서 돌림)
// 같은 질문 목록을 모델 둘(A·B)로 각각 답하게 하고, 한 화면 HTML 로 나란히 보여 준다. 형이 A 나음 / B 나음 / 같음을 고르고 CSV 로 내려받음.
//
// 실행: node scripts/compare/compare.mjs [--a claude-sonnet-5-5] [--b claude-opus-5-5] [--xlsx <시험질문_형.xlsx>] [--out <폴더>] [--limit N]
//  - 쪽 고르기·답 만들기·부품번호 검사·근거 쪽 검사는 /api/ask 와 같은 코드(api/_helper/pipeline.js 의 answerQuestion)를 그대로 씀.
//    B 모델은 A 가 고른 쪽을 그대로 받아 답함(같은 근거로 비교, 2차 고르기 비용은 질문마다 한 번).
//  - 키는 노트북 환경변수 ANTHROPIC_API_KEY 에서만 읽음. 없으면 "모의 답"으로 끝까지 돌아 화면 모양만 확인(비용 0원).
//  - 키가 있으면 돌리기 전에 예상 비용(원)을 먼저 보여 주고 "계속할까요(y/n)" 를 물음.
//  - 결과(HTML·JSON)는 git 밖 C:\Users\lover\psc\manual-helper\비교\ 에 저장(지침서 쪽 제목이 들어감).
import fs from "node:fs"
import path from "node:path"
import readline from "node:readline/promises"
import { fileURLToPath } from "node:url"
import { loadManual } from "../../api/_helper/manual.js"
import { answerQuestion } from "../../api/_helper/pipeline.js"
import { selectPages, pickPagesMock, NOT_FOUND_COVERAGE } from "../../api/_helper/select.js"
import { sentPageText } from "../../api/_helper/claude.js"
import { PRICES, costOf, helperConfig } from "../../api/_helper/config.js"
import { scrub } from "../../api/_helper/scrub.js"
import { readFieldQuestions, DEFAULT_XLSX } from "../helper-test/field-questions.mjs"
import { renderHtml } from "./render.mjs"

const WON_PER_USD = 1450
const here = path.dirname(fileURLToPath(import.meta.url))

// ── 옵션 ─────────────────────────────────────────
const argv = process.argv.slice(2)
const opt = (name, def) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : def }
const A = opt("a", "claude-sonnet-5-5")
const B = opt("b", "claude-opus-5-5")
const xlsx = opt("xlsx", DEFAULT_XLSX)
const outDir = opt("out", "C:\\Users\\lover\\psc\\manual-helper\\비교")
const limit = Number(opt("limit", 0)) || 0
for (const m of [A, B]) if (!PRICES[m]) console.log(`⚠ ${m} 는 config.js 의 PRICES 에 없어요 — 비용은 Sonnet 가격으로 계산돼요.`)

const cfg = helperConfig()
const hasKey = cfg.hasApiKey

// ── 질문 목록: questions.json + 형 엑셀(질문 칸이 채워진 줄) ──────────
const { items } = JSON.parse(fs.readFileSync(path.join(here, "..", "helper-test", "questions.json"), "utf8"))
let questions = [
  ...items.map(it => ({ key: `시험 ${it.id}`, q: it.q })),
  ...readFieldQuestions(xlsx).map(f => ({ key: `형 엑셀 ${f.no}`, q: f.q, fieldPages: f.pages, fieldAnswer: f.answer })),
]
if (limit) questions = questions.slice(0, limit)
const manual = await loadManual("D35S-7")

// ── 예상 비용 (쪽 고르기는 공짜 글자 찾기로 미리 해 보고 토큰을 넉넉히 잡음) ──────
// 한글 위주라 글자 1.2개 = 토큰 1개로 넉넉하게 잡음. 캐시 할인은 빼고 계산(실제는 더 쌀 수 있음).
const tok = chars => Math.ceil(chars / 1.2)
const RULES_CHARS = 700, ANSWER_OUT = 800, SELECT_OUT = 60
let est = { selIn: 0, selOut: 0, ansIn: 0, ansOut: 0, answers: 0 }
for (const { q } of questions) {
  const sel = selectPages(manual, q)
  if (!sel.candidates.length || sel.coverage < NOT_FOUND_COVERAGE * 0.6) continue
  est.selIn += tok(q.length + sel.candidates.length * 160 + 200)
  est.selOut += SELECT_OUT
  const refs = pickPagesMock({ ...sel, coverage: Math.max(sel.coverage, NOT_FOUND_COVERAGE) })
  const pagesChars = refs.reduce((n, r) => n + sentPageText(manual, r).length + 80, 0)
  est.ansIn += tok(RULES_CHARS + pagesChars + q.length + 100)
  est.ansOut += ANSWER_OUT
  est.answers++
}
const usd = {
  select: costOf(cfg.selectModel, { input_tokens: est.selIn, output_tokens: est.selOut }),
  a: costOf(A, { input_tokens: est.ansIn, output_tokens: est.ansOut }),
  b: costOf(B, { input_tokens: est.ansIn, output_tokens: est.ansOut }),
}
const won = x => Math.round(x * WON_PER_USD).toLocaleString("ko-KR")
const totalUsd = usd.select + usd.a + usd.b
// 최대: 답 출력이 max_tokens(2000)까지 가고, 2차 고르기가 6쪽(모의 5쪽보다 1.2배)을 고를 때
const MAX_OUT = 2000
const maxUsd = usd.select
  + costOf(A, { input_tokens: Math.ceil(est.ansIn * 1.2), output_tokens: est.answers * MAX_OUT })
  + costOf(B, { input_tokens: Math.ceil(est.ansIn * 1.2), output_tokens: est.answers * MAX_OUT })

console.log(`질문 ${questions.length}개 (시험 ${items.length}${limit ? ` 중 앞 ${limit}` : ""} + 형 엑셀 ${questions.filter(x => x.key.startsWith("형")).length})`)
console.log(`모델 A = ${A} / B = ${B} / 2차 고르기 = ${cfg.selectModel}`)
if (hasKey) {
  console.log(`\n이번 실행 예상 비용 = 질문 ${questions.length}개 × (2차 고르기 + A 답 + B 답) — 답이 나올 질문 ${est.answers}개 기준`)
  console.log(`  2차 고르기(${cfg.selectModel}): 입력 ${est.selIn.toLocaleString()} 토큰 / 출력 ${est.selOut.toLocaleString()} 토큰 → 약 ${won(usd.select)}원`)
  console.log(`  A 답(${A}): 입력 ${est.ansIn.toLocaleString()} / 출력 ${est.ansOut.toLocaleString()} 토큰 → 약 ${won(usd.a)}원`)
  console.log(`  B 답(${B}): 입력 ${est.ansIn.toLocaleString()} / 출력 ${est.ansOut.toLocaleString()} 토큰 → 약 ${won(usd.b)}원`)
  console.log(`  합계 약 ${won(totalUsd)}원 (약 $${totalUsd.toFixed(2)}, 1달러=${WON_PER_USD.toLocaleString()}원, 보통 이 정도)`)
  console.log(`  답이 길게 나오면 최대 약 ${won(maxUsd)}원 (약 $${maxUsd.toFixed(2)}, 답마다 출력 ${MAX_OUT} 토큰·근거 6쪽으로 잡은 값)`)
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const yn = (await rl.question("\n계속할까요(y/n) ")).trim().toLowerCase()
  rl.close()
  if (yn !== "y" && yn !== "yes") { console.log("그만둘게요. (비용 0원)"); process.exit(0) }
} else {
  console.log("\nANTHROPIC_API_KEY 가 없어요 → 모의 답으로 끝까지 돌려 화면 모양만 확인해요. 모의라 비용 0원.")
}

// ── 돌리기 ───────────────────────────────────────
const rows = []
let n = 0
for (const item of questions) {
  n++
  const question = scrub(item.q).text
  const row = { no: n, key: item.key, q: item.q, fieldPages: item.fieldPages || "", fieldAnswer: item.fieldAnswer || "" }
  try {
    const t0 = Date.now()
    const a = await answerQuestion({ manual, question, answerModel: A })
    row.selectMs = a.selectMs
    row.selectWon = a.selectCostUsd * WON_PER_USD
    row.pages = a.refs.map(r => ({ book: r.book, page: r.page, title: [r.chapter, r.topic].filter(Boolean).join(" · ") }))
    row.partQuestion = a.partQuestion
    row.a = pack(a, Date.now() - t0 - a.selectMs)
    try {
      const t1 = Date.now()
      const b = await answerQuestion({ manual, question, answerModel: B, preset: { sel: a.sel, refs: a.refs } })
      row.b = pack(b, Date.now() - t1)
    } catch (e) { row.b = { error: String(e.message || e) } }
  } catch (e) {
    row.a = { error: String(e.message || e) }
    row.b = { error: "A 에서 멈춰 B 는 안 돌렸어요" }
    row.pages = []
  }
  rows.push(row)
  process.stdout.write(`\r${n}/${questions.length} 돌림`)
}
process.stdout.write("\n")

function pack(r, ms) {
  return {
    model: r.answerModel, answer: r.answer, notFound: r.notFound, mock: r.mock,
    citations: r.citations.map(c => `${c.book} p${c.page}`),
    sec: Math.round(ms / 100) / 10, chars: r.answer.length,
    won: Math.round(r.answerCostUsd * WON_PER_USD * 10) / 10,
    tokensIn: r.tokensIn, tokensOut: r.tokensOut,
    removedParts: r.partCheck.removedNumbers,
  }
}

// ── 저장 ─────────────────────────────────────────
const k = new Date(Date.now() + 9 * 3600 * 1000).toISOString() // 한국 시간
const stamp = `${k.slice(0, 10).replace(/-/g, "")}_${k.slice(11, 19).replace(/:/g, "")}`
const run = {
  runId: stamp, when: `${k.slice(0, 10)} ${k.slice(11, 16)}`, modelA: A, modelB: B, selectModel: cfg.selectModel,
  mock: !hasKey, wonPerUsd: WON_PER_USD,
  totalWon: Math.round(rows.reduce((s, r) => s + (r.selectWon || 0) + (r.a?.won || 0) + (r.b?.won || 0), 0)),
  estimateWon: hasKey ? Math.round(totalUsd * WON_PER_USD) : 0,
  rows,
}
fs.mkdirSync(outDir, { recursive: true })
const base = path.join(outDir, `비교_${stamp}${hasKey ? "" : "_모의"}`)
fs.writeFileSync(`${base}.json`, JSON.stringify(run, null, 1))
fs.writeFileSync(`${base}.html`, renderHtml(run))
console.log(`\n결과 화면: ${base}.html`)
console.log(`결과 자료: ${base}.json`)
console.log(`실제 쓴 비용 약 ${run.totalWon.toLocaleString("ko-KR")}원${hasKey ? "" : " (모의)"}`)
