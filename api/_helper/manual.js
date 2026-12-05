// 지침서 자료 읽기. 지금(시범 1차)은 노트북 manual-helper 폴더에서만 읽는다 — 이 자료는 git 에 없음.
// 나중 [Storage 올리기] 작업에서 Firebase Storage(manuals/D35S-7/…)에서 읽도록 바꾼다.
import fs from "node:fs/promises"
import path from "node:path"
import { helperConfig } from "./config.js"
import { HttpError } from "./admin.js"

export const MODELS = { "D35S-7": { dir: "D35S-7", books: ["SM1038", "SM1008", "SM1000"] } }

const cache = new Map()

function modelDir(model) {
  const m = MODELS[model]
  if (!m) throw new HttpError(400, "아직 준비 안 된 모델이에요.")
  return path.join(helperConfig().manualDir, m.dir)
}

async function readJson(p) {
  try {
    return JSON.parse(await fs.readFile(p, "utf8"))
  } catch {
    throw new HttpError(503, "지침서 자료가 아직 서버에 올라가지 않았어요.")
  }
}

export async function loadManual(model) {
  if (cache.has(model)) return cache.get(model)
  const dir = modelDir(model)
  const index = await readJson(path.join(dir, "index.json"))
  const synonyms = await readJson(path.join(dir, "synonyms.json"))
  const pages = new Map()
  for (const b of MODELS[model].books) {
    const list = await readJson(path.join(dir, `pages_${b}.json`))
    for (const p of list) pages.set(`${p.book}:${p.page}`, p)
  }
  const data = { model, index, synonyms, pages }
  cache.set(model, data)
  return data
}

export async function readPageImage(model, book, page) {
  const n = Number(page)
  if (!MODELS[model]?.books.includes(book) || !Number.isInteger(n) || n < 1 || n > 2000) {
    throw new HttpError(400, "쪽 번호가 올바르지 않아요.")
  }
  const p = path.join(modelDir(model), "img", `${book}_p${String(n).padStart(4, "0")}.webp`)
  try {
    return await fs.readFile(p)
  } catch {
    throw new HttpError(404, "그 쪽 그림이 아직 없어요.")
  }
}
