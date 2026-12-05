// 쪽 고르기 시험: 질문 → "고른 쪽이 맞는지"만 본다 (답 글은 모의라 평가 안 함).
// 실행: node scripts/helper-test/select-test.mjs [결과 폴더] [--xlsx <형 시험질문 엑셀>]
// - /api/ask 와 같은 흐름(api/_helper/pipeline.js 의 answerQuestion)을 모의 답으로 돌린다 — Claude API 호출 0.
// - 질문: questions.json(1~30 기존 + 31~35 시트 스위치 + 36~40 부품번호) + 형 엑셀(시험질문_형.xlsx, 질문 칸이 채워진 줄)
// 지침서 자료는 manual-helper 폴더에서 읽고, 결과도 그 폴더(git 밖)에 쓴다.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { loadManual } from "../../api/_helper/manual.js"
import { answerQuestion } from "../../api/_helper/pipeline.js"
import { PART_NOTICE } from "../../api/_helper/parts.js"
import { readFieldQuestions, DEFAULT_XLSX } from "./field-questions.mjs"

// 시험은 언제나 모의로: 노트북에 키가 있어도 부르지 않음
delete process.env.ANTHROPIC_API_KEY

const here = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const xi = args.indexOf("--xlsx")
const xlsx = xi >= 0 ? args[xi + 1] : DEFAULT_XLSX
const outDir = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--xlsx") || "C:\\Users\\lover\\psc\\manual-helper\\test_1206"
fs.mkdirSync(outDir, { recursive: true })

const { items } = JSON.parse(fs.readFileSync(path.join(here, "questions.json"), "utf8"))
const field = readFieldQuestions(xlsx)
const manual = await loadManual("D35S-7")
const inRange = (c, ex) => (ex || []).some(([b, a, z]) => c.book === b && c.page >= a && c.page <= z)
const fmtExpect = ex => ex?.map(([b, a, z]) => (a === z ? `${b} ${a}` : `${b} ${a}~${z}`)).join(", ")
const fmtPages = list => list.map(c => `${c.book} ${c.page}`).join(", ")

async function run(q) {
  const r = await answerQuestion({ manual, question: q })
  // 모의 2차 고르기 = 점수 순 앞 5쪽(답에 넘기는 쪽). 부품번호 안내는 답 첫 줄로 확인
  return { r, picked: r.refs, notice: r.answer.split("\n")[0] === PART_NOTICE, cites: r.citations }
}

const rows = []
for (const it of items) {
  const { r, picked, notice, cites } = await run(it.q)
  const group = it.group || "base"
  const row = {
    id: it.id, q: it.q, inManual: it.inManual, group, parts: Boolean(it.parts),
    expect: fmtExpect(it.expect) || (it.parts ? "근거 쪽 없음" : "못 찾았어요"),
    picked: picked.length ? fmtPages(picked) : (it.parts ? "(근거 쪽 없음)" : "못 찾았어요"),
    coverage: r.sel.coverage, notice, cites: fmtPages(cites),
  }
  if (it.parts) {
    // 부품번호 질문: 안내가 첫 줄 + (기대 쪽이 있으면 그 쪽이 근거로 같이 / 없으면 근거 쪽 없음)
    row.ok = notice && (it.expect ? cites.some(c => inRange(c, it.expect)) : cites.length === 0)
    row.firstOk = it.expect ? Boolean(picked[0] && inRange(picked[0], it.expect)) : null
  } else if (group === "seat") {
    row.has157 = picked.some(c => c.book === "SM1008" && c.page === 157)
    row.has158 = picked.some(c => c.book === "SM1008" && c.page === 158)
    row.ok = row.has157 && row.has158
    row.firstOk = Boolean(picked[0] && inRange(picked[0], it.expect))
  } else if (it.inManual) {
    row.ok = !r.notFound && picked.some(c => inRange(c, it.expect))
    row.firstOk = !r.notFound && Boolean(picked[0] && inRange(picked[0], it.expect))
  } else {
    row.ok = r.notFound
    row.firstOk = null
  }
  rows.push(row)
}

// 형 엑셀 질문: 맞는 쪽이 있으면 판정, 없으면 참고
const fieldRows = []
for (const f of field) {
  const { r, picked, notice } = await run(f.q)
  fieldRows.push({
    no: f.no, q: f.q, expect: f.expect ? fmtExpect(f.expect) : "", judged: Boolean(f.expect),
    picked: picked.length ? fmtPages(picked) : (notice ? "(부품번호 안내)" : "못 찾았어요"),
    coverage: r.sel.coverage,
    ok: f.expect ? picked.some(c => inRange(c, f.expect)) : null,
    firstOk: f.expect ? Boolean(picked[0] && inRange(picked[0], f.expect)) : null,
  })
}

const base = rows.filter(r => r.group === "base")
const inM = base.filter(r => r.inManual)
const outM = base.filter(r => !r.inManual)
const seat = rows.filter(r => r.group === "seat")
const parts = rows.filter(r => r.group === "parts")
const partsAll = rows.filter(r => r.parts) // 28번 + 36~40
const judged = fieldRows.filter(r => r.judged)
const summary = {
  inManualOk: inM.filter(r => r.ok).length, inManualTotal: inM.length,
  inManualFirstOk: inM.filter(r => r.firstOk).length,
  notFoundOk: outM.filter(r => r.ok).length, notFoundTotal: outM.length,
  seatOk: seat.filter(r => r.ok).length, seatTotal: seat.length,
  partsOk: parts.filter(r => r.ok).length, partsTotal: parts.length,
  partsNoticeOk: partsAll.filter(r => r.notice).length, partsNoticeTotal: partsAll.length,
  fieldOk: judged.filter(r => r.ok).length, fieldTotal: judged.length, fieldReference: fieldRows.length - judged.length,
}
fs.writeFileSync(path.join(outDir, "select_result.json"), JSON.stringify({ summary, rows, fieldRows }, null, 1))

const mark = r => `${r.ok ? "✅" : "❌"}${r.ok && r.firstOk === false ? " (1등 쪽은 아님)" : ""}`
const md = [
  `## 1~30 기존 질문`, ``,
  `| # | 질문 | 기대 쪽 | 고른 쪽 | 맞춘 정도 | 결과 |`,
  `|---|---|---|---|---|---|`,
  ...base.map(r => `| ${r.id} | ${r.q} | ${r.expect} | ${r.picked} | ${r.coverage} | ${r.parts ? `${r.ok ? "✅" : "❌"} (부품번호 안내${r.notice ? " 나옴" : " 안 나옴"})` : mark(r)} |`),
  ``, `## 31~35 시트 스위치·리프트 락·언로드 (SM1008 157·158 이 앞 5쪽 안에 둘 다 들어야 맞음)`, ``,
  `| # | 질문 | 고른 쪽(앞 5개) | 157 | 158 | 결과 |`,
  `|---|---|---|---|---|---|`,
  ...seat.map(r => `| ${r.id} | ${r.q} | ${r.picked} | ${r.has157 ? "✅" : "❌"} | ${r.has158 ? "✅" : "❌"} | ${r.ok ? "✅" : "❌"} |`),
  ``, `## 부품번호 질문 (28번 + 36~40)`, ``,
  `| # | 질문 | 안내 나옴 | 같이 보여 준 근거 쪽 | 기대 쪽 | 결과 |`,
  `|---|---|---|---|---|---|`,
  ...partsAll.map(r => `| ${r.id} | ${r.q} | ${r.notice ? "✅" : "❌"} | ${r.cites || "(없음)"} | ${r.expect} | ${r.ok ? "✅" : "❌"} |`),
  ``, `## 형 엑셀 질문 — 맞는 쪽이 적힌 것 (${path.basename(xlsx)})`, ``,
  judged.length
    ? [`| 번호 | 질문 | 맞는 쪽 | 고른 쪽 | 결과 |`, `|---|---|---|---|---|`,
      ...judged.map(r => `| ${r.no} | ${r.q} | ${r.expect} | ${r.picked} | ${mark(r)} |`)].join("\n")
    : "(맞는 쪽이 적힌 줄 없음)",
  ``, `## 형 엑셀 질문 — 참고 (맞는 쪽 칸이 비어 점수에 안 넣음)`, ``,
  fieldRows.some(r => !r.judged)
    ? [`| 번호 | 질문 | 고른 쪽 | 맞춘 정도 |`, `|---|---|---|---|`,
      ...fieldRows.filter(r => !r.judged).map(r => `| ${r.no} | ${r.q} | ${r.picked} | ${r.coverage} |`)].join("\n")
    : "(없음)",
].join("\n")
fs.writeFileSync(path.join(outDir, "select_result.md"), md)
console.log(md)
console.log(`\n[1~30] 있는 질문 ${summary.inManualOk}/${summary.inManualTotal} 맞음 (1등 쪽이 맞음 ${summary.inManualFirstOk}) · 없는 질문 ${summary.notFoundOk}/${summary.notFoundTotal} (28번은 부품번호 안내 + 근거 쪽 없음으로 판정)`)
console.log(`[31~35] 시트 스위치 ${summary.seatOk}/${summary.seatTotal} (157·158 둘 다 앞 5쪽 안)`)
console.log(`[36~40] 부품번호 ${summary.partsOk}/${summary.partsTotal} (안내 + 근거 쪽) · 안내 나옴 ${summary.partsNoticeOk}/${summary.partsNoticeTotal} (28번 포함)`)
console.log(`[형 엑셀] 맞는 쪽 적힌 것 ${summary.fieldOk}/${summary.fieldTotal} · 참고 ${summary.fieldReference}개`)
