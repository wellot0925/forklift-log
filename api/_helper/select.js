// 지침서 쪽 고르기 (1차: 글자 찾기 — AI 안 씀, 공짜).
// 질문 낱말 + 비슷한 말 사전으로 점수를 매겨 후보 쪽을 고른다.
// 근거 책 규칙(형이 정함):
//   SM1038(2022판) = 기본.
//   SM1008(옛 판) = SM1038 에 없는 부분만: G2 SCAN 245~284, 엔진 고장코드 285~290, 캐빈·에어컨 회로도 291~292,
//                   ISO 3691(시트 스위치·리프트 락·언로드) 고장 진단 157~160 (12/6 추가: SM1038 에는 이 회로도·점검 순서가 없음.
//                   SM1038 은 리프트 락 솔레노이드 설명(194·201)과 고장 표(284)만 있고, 전기 회로도 396~411 에도 시트 스위치 회로가 따로 없음).
//   SM1000(엔진) = 엔진 질문일 때만.
// SM1008 에서 근거로 쓸 쪽 범위는 이 한 곳에서만 정한다.
export const SM1008_ONLY = [[157, 160], [245, 292]]
const SKIP_KINDS = new Set(["빈 쪽"])
const ENGINE_WORDS = [
  "엔진", "시동", "연료", "인젝터", "커먼레일", "예열", "글로우", "냉각수", "과열", "오버히트", "서모스탯",
  "라디에이터", "터보", "과급", "ecu", "ecm", "배기", "매연", "흑연", "rpm", "알피엠", "스타트모터", "셀모터",
  "스타터", "시동전동기", "오일압력", "엔진오일", "흡기", "에어클리너", "노크", "크랭크", "캠축", "실린더헤드",
  "헤드가스켓", "dtc", "g2", "고장코드", "에러코드", "워터펌프", "팬벨트", "발전기", "알터네이터",
]

// 단어 끝 조사 떼기 (아주 단순하게)
const JOSA = /(으로|에서|에게|까지|부터|처럼|이랑|하고|이나|이고|이요|은|는|이|가|을|를|에|의|도|만|로|와|과|요|랑)$/

export function normalize(s) {
  return String(s || "").toLowerCase().replace(/\s+/g, " ").trim()
}

// 뜻 없는 말(질문 꼬리)은 찾기에서 뺌
const STOP = new Set([
  "어떻게", "어떡해", "해요", "해야", "하나요", "하는", "하면", "방법", "알려줘", "알려", "주세요", "보여줘", "뭐예요", "뭔가요",
  "뭐", "있어요", "있나요", "돼요", "되나요", "나요", "떠요", "떴어요", "뜸", "떠", "좀", "지금", "그냥", "자꾸", "계속", "너무",
  "법", "순서", "지게차", "d35s", "어디", "어디에", "몇", "언제", "얼마", "얼마예요", "같아요", "같은데", "싶어요", "거", "것",
])

function tokens(s) {
  return normalize(s).split(/[^0-9a-z가-힣]+/).filter(t => t && !STOP.has(t) && !STOP.has(t.replace(JOSA, "")))
}

// 낱말 → 찾기 단위(2글자 조각 + 영문/숫자 낱말 통째)
export function terms(s) {
  const out = []
  for (let t of tokens(s)) {
    if (/^[0-9a-z]+$/.test(t)) {
      if (t.length >= 2) out.push(t)
      continue
    }
    if (t.length > 2) t = t.replace(JOSA, "")
    if (t.length === 1) continue
    for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2))
  }
  return out
}

// 쪽 글 정리: 세로로 찍힌 장 이름 글자(한 글자 줄)와 머리 줄 빼기
export function cleanPageText(text) {
  return String(text || "")
    .split("\n")
    .filter(l => l.trim().length > 1 && !/^D35\/40\/45S/.test(l.trim()))
    .join("\n")
}

// 쪽 제목(절) 뽑기 — SM1038 은 목차에 절이 없어 쪽 머리의 "2-61 / 고장 진단" 모양에서 꺼냄
export function pageTopic(p) {
  if (p.section) return p.section
  const lines = String(p.text || "").split("\n").map(l => l.trim())
  const ok = l => l && l.length > 1 && !/^D35\/40\/45S/.test(l) && !/^\d{1,2}-\d{1,3}$/.test(l)
  for (let i = 0; i < Math.min(lines.length, 8); i++) {
    if (/^\d{1,2}-\d{1,3}$/.test(lines[i])) {
      if (i > 0 && ok(lines[i - 1])) return lines[i - 1]
      for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) if (ok(lines[j])) return lines[j]
    }
  }
  return ""
}

export function shortChapter(ch) {
  return String(ch || "").replace(/^D45S-7\s*/, "").replace(/^제\s*/, "")
}

function allowedPage(p, engine) {
  if (SKIP_KINDS.has(p.kind)) return false
  if (p.book === "SM1038") return p.page > 6 && p.page !== 393 // 앞 목차 쪽·9장 표지 빼기
  if (p.book === "SM1008") return SM1008_ONLY.some(([a, b]) => p.page >= a && p.page <= b)
  if (p.book === "SM1000") return engine && p.page > 8
  return false
}

// 색인(점수 매기기용) 한 번만 만들기
const built = new WeakMap()
export function buildSearch(manual) {
  if (built.has(manual)) return built.get(manual)
  const docs = []
  const df = new Map()
  for (const p of manual.pages.values()) {
    const topic = pageTopic(p)
    const body = cleanPageText(p.text)
    const tf = new Map()
    const add = (s, w) => { for (const t of terms(s)) tf.set(t, (tf.get(t) || 0) + w) }
    add(body, 1)
    add(topic, 4)
    add(shortChapter(p.chapter), 2)
    // 색인 보정표(manual-helper\_work\index_fixes_*.json)에서 넣은 찾기용 관련 말 — 그림 속에만 글이 있는 회로도 쪽 등
    if (Array.isArray(p.tags)) add(p.tags.join(" "), 3)
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1)
    let len = 0
    for (const v of tf.values()) len += v
    docs.push({ p, topic, tf, len })
  }
  const avg = docs.reduce((a, d) => a + d.len, 0) / Math.max(docs.length, 1)
  const syn = (manual.synonyms?.groups || []).map(g => ({
    term: g.term,
    aliases: g.aliases,
    keys: [g.term, ...g.aliases].map(a => a.toLowerCase().replace(/\s+/g, "")).filter(a => a.length >= 2),
  }))
  const s = { docs, df, avg, N: docs.length, syn }
  built.set(manual, s)
  return s
}

// 질문에 나온 현장 말 → 그 묶음(지침서 말 + 다른 현장 말). 돌려주는 값: 맞은 묶음 목록
export function matchGroups(question, search) {
  const q = normalize(question).replace(/\s+/g, "")
  return search.syn.filter(g => g.keys.some(k => q.includes(k)))
}
export function expandQuestion(question, search) {
  return matchGroups(question, search).map(g => g.term)
}

// 회로도를 찾는 질문인지 → 찾을 회로도 종류
export function circuitKind(question) {
  const q = normalize(question).replace(/\s+/g, "")
  if (!/(회로도|배선도|도면|와이어링|회로)/.test(q)) return null
  if (/유압/.test(q)) return "유압회로도"
  return "전기회로도"
}

// 보정한 쪽의 관련 말 중 너무 흔한 말(이것만 맞아서는 회로도 우대를 안 줌)
const GENERIC_TAGS = new Set(["회로도", "고장진단", "배터리", "keyon", "키스위치", "keysw", "퓨즈박스", "다이오드"])

const SYMPTOM = /(느려|느림|무거|뻑뻑|안\s*돼|안\s*됨|안\s*걸|안\s*올라|안\s*내려|안\s*움직|안\s*돌|소음|소리|새요|샘|새는|누유|떨림|흔들|경고|에러|고장|이상|원인|왜|과열|꺼져|꺼짐|밀려|내려가)/

export function isEngineQuestion(question, expanded) {
  const q = normalize(question).replace(/\s+/g, "") + " " + expanded.join(" ").replace(/\s+/g, "").toLowerCase()
  return ENGINE_WORDS.some(w => q.includes(w)) || /p[0-9]{4}/i.test(q)
}

// 돌려주는 값: { candidates:[{book,page,score,topic,chapter,kind}], coverage, engine, expanded }
export function selectPages(manual, question, { limit = 20 } = {}) {
  const search = buildSearch(manual)
  const groups = matchGroups(question, search)
  const expanded = groups.map(g => g.term)
  const engine = isEngineQuestion(question, expanded)
  const symptom = SYMPTOM.test(question)

  // 질문 낱말(무게 1) + 지침서 말(0.8) + 같은 묶음의 다른 현장 말(0.4)
  const qw = new Map()
  const put = (s, w) => { for (const t of terms(s)) qw.set(t, Math.max(qw.get(t) || 0, w)) }
  put(question, 1)
  for (const g of groups) { put(g.term, 0.8); for (const a of g.aliases) put(a, 0.4) }
  const idf = t => Math.log(1 + (search.N - (search.df.get(t) || 0) + 0.5) / ((search.df.get(t) || 0) + 0.5))

  const qTerms = [...qw.entries()].filter(([t]) => search.df.has(t))
  const k1 = 1.2, b = 0.6
  const scored = []
  for (const d of search.docs) {
    if (!allowedPage(d.p, engine)) continue
    let score = 0
    for (const [t, w] of qTerms) {
      const f = d.tf.get(t)
      if (!f) continue
      score += w * idf(t) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / search.avg))
    }
    // 증상 질문이면 고장 진단 쪽을 앞으로
    if (score > 0 && symptom && /고장\s*(진단|수리)|trouble/i.test(d.topic + " " + d.p.section + " " + d.p.kind)) score *= 1.8
    if (score > 0) scored.push({ d, score })
  }
  // 회로도 질문: 회로도 쪽은 글이 거의 없어 점수가 낮게 나옴 → 맞는 종류의 회로도 쪽을 맨 앞으로
  const circuit = circuitKind(question)
  if (circuit) {
    const top = Math.max(0, ...scored.map(s => s.score))
    const have = new Set(scored.map(s => s.d))
    for (const d of search.docs) {
      if (d.p.kind !== circuit || !allowedPage(d.p, engine) || /표지/.test(d.topic)) continue
      if (d.p.book === "SM1038" && d.p.page === 393) continue // 9장 표지
      if (!have.has(d)) scored.push({ d, score: 0 })
    }
    // "전기회로도 + 고장 진단" 처럼 보정한 쪽은 질문에 그 쪽의 관련 말(시트 스위치 등)이 있을 때만 같이 올림
    // ("시동 회로 전기 회로도" 같은 일반 회로도 질문에 ISO 3691 회로도가 앞을 차지하지 않게)
    const qn = normalize(question).replace(/\s+/g, "")
    const tagHit = p => (p.tags || []).some(t => {
      const k = normalize(t).replace(/\s+/g, "")
      return k.length >= 2 && !GENERIC_TAGS.has(k) && qn.includes(k)
    })
    const isCircuit = s => s.d.p.kind === circuit || (s.score > 0 && String(s.d.p.kind || "").startsWith(circuit + " +") && tagHit(s.d.p))
    for (const s of scored) if (isCircuit(s) && !(s.d.p.book === "SM1038" && s.d.p.page === 393)) s.score += top
  }
  scored.sort((a, b) => b.score - a.score)

  // 맞춘 정도(coverage): 질문의 낱말(뜻 있는 말) 중 상위 3쪽에 나오는 비율.
  // 현장 말은 같은 묶음의 지침서 말·다른 현장 말이 나오면 맞춘 것으로 봄.
  const words = tokens(question).map(w => (w.length > 2 ? w.replace(JOSA, "") : w)).filter(w => w.length >= 2)
  // 낱말 무게: 지침서에서 드문 말일수록 무겁게, 지침서에 아예 없는 말은 4
  const wWeight = w => {
    const ts = terms(w).filter(t => search.df.has(t))
    return ts.length ? Math.max(...ts.map(idf)) : 4
  }
  let coverage = 0
  if (scored[0] && words.length) {
    const top = scored.slice(0, 3).map(s => s.d)
    const part = s => { const ts = terms(s); return ts.length > 0 && top.some(d => ts.filter(t => d.tf.has(t)).length >= Math.ceil(ts.length * 0.6)) }
    let hit = 0, total = 0
    for (const w of words) {
      const wt = wWeight(w)
      total += wt
      if (part(w)) { hit += wt; continue }
      const g = groups.find(g => g.keys.some(k => k.includes(w) || w.includes(k)))
      if (g && [g.term, ...g.aliases].some(part)) hit += wt
    }
    coverage = hit / total
  }
  // 고장 코드처럼 생긴 말(E51, P0335 …)이 지침서에 아예 없으면 못 찾음
  const codes = tokens(question).filter(t => /^[a-z]{1,2}-?\d{2,4}$/.test(t))
  if (codes.some(c => !search.df.has(c.replace("-", "")))) coverage = 0
  // 지침서에도 비슷한 말 사전에도 없는 영문 약어(BMS, HDF50 …)도 다른 장비 이야기로 보고 못 찾음
  const synKeys = new Set(search.syn.flatMap(g => g.keys))
  const latin = tokens(question).filter(t => /^[a-z][a-z0-9]+$/.test(t) && !synKeys.has(t))
  if (latin.some(t => !search.df.has(t))) coverage = 0

  const candidates = scored.slice(0, limit).map(({ d, score }) => ({
    book: d.p.book, page: d.p.page, score: Math.round(score * 100) / 100,
    topic: d.topic, chapter: shortChapter(d.p.chapter), kind: d.p.kind,
  }))
  return { candidates, coverage: Math.round(coverage * 100) / 100, engine, expanded, words, codes }
}

// 모의(키 없을 때) 2차 고르기: 점수 높은 순으로 4~6쪽. 맞춘 정도가 낮으면 "못 찾음".
export const NOT_FOUND_COVERAGE = 0.45
export function pickPagesMock(sel, max = 5) {
  if (!sel.candidates.length || sel.coverage < NOT_FOUND_COVERAGE) return []
  const top = sel.candidates[0].score
  return sel.candidates.filter(c => c.score >= top * 0.45).slice(0, max)
}

// 답 글에 달린 근거 [SM1038 p332] 검사: 실제로 넘긴 쪽만 남김
export function verifyCitations(answer, sentPages) {
  const ok = new Set(sentPages.map(p => `${p.book}:${p.page}`))
  const found = []
  const removed = []
  const text = String(answer || "").replace(/\[(SM\d{4})\s*p\.?\s*(\d{1,4})\]/gi, (m, book, page) => {
    const key = `${book.toUpperCase()}:${Number(page)}`
    if (ok.has(key)) {
      if (!found.includes(key)) found.push(key)
      return `[${book.toUpperCase()} p${Number(page)}]`
    }
    removed.push(key)
    return ""
  })
  return { text, citations: found, removed }
}
