// 형 현장 말투 시험 질문 엑셀 읽기 (select-test.mjs, scripts/compare/compare.mjs 가 같이 씀)
// 엑셀은 git 밖(manual-helper)에 있음. 읽기는 python openpyxl 도우미(read_field_questions.py)로 — 새 npm 패키지 없음.
import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
export const DEFAULT_XLSX = "C:\\Users\\lover\\psc\\manual-helper\\시험질문_형.xlsx"

// 돌려주는 값: [{no, model, q, answer, pages, memo, expect:[[책, 시작, 끝]] | null}]  (엑셀이 없으면 [])
export function readFieldQuestions(xlsxPath = DEFAULT_XLSX) {
  if (!xlsxPath || !fs.existsSync(xlsxPath)) return []
  const py = process.env.PYTHON || "python"
  const out = execFileSync(py, ["-X", "utf8", "-I", path.join(here, "read_field_questions.py"), xlsxPath], { encoding: "utf8" })
  return JSON.parse(out || "[]").map(r => ({ ...r, expect: parseExpect(r.pages) }))
}

// "SM1038 325-328, SM1000 54" → [["SM1038",325,328],["SM1000",54,54]]. 못 읽으면 null(참고로만 씀)
export function parseExpect(s) {
  const text = String(s || "").trim()
  if (!text) return null
  const out = []
  let book = null
  for (const part of text.split(/[,;/\n]+/)) {
    const m = part.trim().match(/^(SM\s*\d{4})?\s*p?\.?\s*(\d{1,4})(?:\s*[-~]\s*(\d{1,4}))?$/i)
    if (!m) continue
    if (m[1]) book = m[1].replace(/\s+/g, "").toUpperCase()
    if (!book) continue
    const a = Number(m[2]), z = Number(m[3] || m[2])
    out.push([book, Math.min(a, z), Math.max(a, z)])
  }
  return out.length ? out : null
}
