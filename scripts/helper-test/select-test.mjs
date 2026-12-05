// 쪽 고르기 시험: 질문 30개 → "고른 쪽이 맞는지"만 본다 (답 글은 모의라 평가 안 함).
// 실행: node scripts/helper-test/select-test.mjs [결과 폴더]
// 지침서 자료는 manual-helper 폴더에서 읽고, 결과도 그 폴더(git 밖)에 쓴다.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { loadManual } from "../../api/_helper/manual.js"
import { selectPages, pickPagesMock } from "../../api/_helper/select.js"

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = process.argv[2] || "C:\\Users\\lover\\psc\\manual-helper\\test_1206"
fs.mkdirSync(outDir, { recursive: true })

const { items } = JSON.parse(fs.readFileSync(path.join(here, "questions.json"), "utf8"))
const manual = await loadManual("D35S-7")
const inRange = (c, ex) => ex.some(([b, a, z]) => c.book === b && c.page >= a && c.page <= z)

const rows = []
for (const it of items) {
  const sel = selectPages(manual, it.q)
  const picked = pickPagesMock(sel)
  const notFound = picked.length === 0
  let ok, firstOk = null
  if (it.inManual) {
    ok = !notFound && picked.some(c => inRange(c, it.expect))
    firstOk = !notFound && inRange(picked[0], it.expect)
  } else {
    ok = notFound
  }
  rows.push({
    id: it.id, q: it.q, inManual: it.inManual,
    expect: it.expect?.map(([b, a, z]) => (a === z ? `${b} ${a}` : `${b} ${a}~${z}`)).join(", ") || "못 찾았어요",
    picked: notFound ? "못 찾았어요" : picked.map(c => `${c.book} ${c.page}`).join(", "),
    coverage: sel.coverage, ok, firstOk,
  })
}

const inM = rows.filter(r => r.inManual)
const outM = rows.filter(r => !r.inManual)
const summary = {
  inManualOk: inM.filter(r => r.ok).length, inManualTotal: inM.length,
  inManualFirstOk: inM.filter(r => r.firstOk).length,
  notFoundOk: outM.filter(r => r.ok).length, notFoundTotal: outM.length,
}
fs.writeFileSync(path.join(outDir, "select_result.json"), JSON.stringify({ summary, rows }, null, 1))

const md = [
  `| # | 질문 | 기대 쪽 | 고른 쪽 | 맞춘 정도 | 결과 |`,
  `|---|---|---|---|---|---|`,
  ...rows.map(r => `| ${r.id} | ${r.q} | ${r.expect} | ${r.picked} | ${r.coverage} | ${r.ok ? "✅" : "❌"}${r.inManual && r.ok && !r.firstOk ? " (1등 쪽은 아님)" : ""} |`),
].join("\n")
fs.writeFileSync(path.join(outDir, "select_result.md"), md)
console.log(md)
console.log(`\n있는 질문 ${summary.inManualOk}/${summary.inManualTotal} 맞음 (1등 쪽이 맞음 ${summary.inManualFirstOk}) · 없는 질문 ${summary.notFoundOk}/${summary.notFoundTotal} "못 찾았어요"`)
