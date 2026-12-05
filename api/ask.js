// 정비 도우미 질문 받기 (설계서 c 순서)
// ① 로그인 확인 → ② 월 한도 → ③ 연락처·주소·금액 지우기 → ④ 쪽 고르기(1차 글자 찾기, 2차 작은 모델)
// → ⑤ 비슷한 사례 → ⑥ 답 만들기 → ⑦ 근거 쪽 검사 → ⑧ 의심 표시 → ⑨ 사례 저장 → 답 돌려주기
// ANTHROPIC_API_KEY 가 없으면 ⑥ 만 "모의 답"(정해진 시험 문장). 쪽 고르기까지는 진짜로 한다.
import { requireUser, sendError, readBody, HttpError, getAdmin } from "./_helper/admin.js"
import { helperConfig, monthKey } from "./_helper/config.js"
import { loadManual } from "./_helper/manual.js"
import { selectPages, pickPagesMock, verifyCitations, terms, NOT_FOUND_COVERAGE } from "./_helper/select.js"
import { scrub } from "./_helper/scrub.js"
import { openStore } from "./_helper/store.js"
import { pickPagesWithModel, answerWithModel, NOT_FOUND_TEXT } from "./_helper/claude.js"

const RETRY_WINDOW_MS = 10 * 60 * 1000
const STATUS_ORDER = { senior: 0, resolved: 1, unknown: 2, failed: 3 }

function overlap(a, b) {
  const A = new Set(terms(a)), B = new Set(terms(b))
  if (!A.size || !B.size) return 0
  let n = 0
  for (const t of A) if (B.has(t)) n++
  return n / Math.min(A.size, B.size)
}

function mockAnswer(refs) {
  const lines = [
    "【시험용 모의 답 — 실제 AI 답이 아니에요】",
    "1. 먼저 시동을 끄고 포크를 바닥까지 내린 뒤 주차 브레이크를 채우세요.",
  ]
  refs.forEach((r, i) => lines.push(`${i + 2}. 지침서 "${r.topic || r.chapter}" 부분을 확인하세요. [${r.book} p${r.page}]`))
  lines.push("(키를 넣으면 이 자리에 지침서를 근거로 한 진짜 답이 나와요.)")
  return lines.join("\n")
}

function publicCase(c) {
  return {
    id: c.id, question: c.question, status: c.status || "unknown", senior: c.senior || null,
    differs: Boolean(c.differs), linkedRecordId: c.linkedRecordId || null, askedAt: c.askedAt,
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "POST 만 돼요" }); return }
  try {
    const who = await requireUser(req)
    const cfg = helperConfig()
    const body = readBody(req)
    const model = String(body.model || "D35S-7")
    const rawQ = String(body.question || "").trim().slice(0, 1000)
    const photos = (Array.isArray(body.photos) ? body.photos : []).slice(0, 3)
      .map(p => String(p).replace(/^data:image\/\w+;base64,/, ""))
    if (!rawQ && !photos.length) throw new HttpError(400, "질문을 적어 주세요.")
    const { text: question, changed: scrubbed } = scrub(rawQ || "(사진 질문)")
    const unitNo = String(body.unitNo || "").trim().slice(0, 40)
    const now = Date.now()

    const store = await openStore(who.local)
    if (who.local && Array.isArray(body.localCases)) await store.syncFromClient(body.localCases)

    // ② 월 한도
    const month = monthKey()
    const usage = await store.getUsage(month)
    if ((usage.costUsd || 0) >= cfg.monthlyLimitUsd) {
      res.status(429).json({ error: "이번 달 질문 한도가 다 찼어요. 지침서 보기는 돼요.", limitReached: true })
      return
    }

    // ④ 쪽 고르기
    const manual = await loadManual(model)
    // 지운 자리 표시([연락처 지움] 등)는 쪽 고르기에서 뺌
    const sel = selectPages(manual, question.replace(/\[(연락처|금액|주소) 지움\]/g, " "))
    let refs = []
    let costUsd = 0, tokensIn = 0, tokensOut = 0
    const aiModels = []
    if (cfg.hasApiKey && sel.candidates.length && (sel.coverage >= NOT_FOUND_COVERAGE * 0.6 || photos.length)) {
      const r = await pickPagesWithModel(manual, question, sel.candidates, photos)
      refs = r.refs
      costUsd += r.cost; tokensIn += r.usage?.input_tokens || 0; tokensOut += r.usage?.output_tokens || 0
      aiModels.push(r.model)
    } else if (!cfg.hasApiKey) {
      refs = pickPagesMock(sel)
    }

    // ⑤ 비슷한 질문 사례 3건 (같은 모델, 같은 대화 빼고, 이름 없이)
    const threadId = String(body.threadId || store.newId())
    const all = await store.listCases(model)
    const refKeys = new Set(refs.map(r => `${r.book}:${r.page}`))
    const similar = all
      .filter(c => c.threadId !== threadId && !c.suspect)
      .map(c => {
        const shared = (c.citations || []).filter(x => refKeys.has(`${x.book}:${x.page}`)).length
        return { c, s: overlap(question, c.question) + shared * 0.3 }
      })
      .filter(x => x.s >= 0.5)
      .sort((a, b) => b.s - a.s)
      .slice(0, 3)
      .map(x => publicCase(x.c))
      .sort((a, b) => (STATUS_ORDER[a.senior ? "senior" : a.status] ?? 2) - (STATUS_ORDER[b.senior ? "senior" : b.status] ?? 2))

    // ⑥ 답 만들기
    let answer
    if (!refs.length) {
      answer = NOT_FOUND_TEXT
    } else if (cfg.hasApiKey) {
      const r = await answerWithModel(manual, {
        question, refs, photos,
        cases: similar.map(s => ({ ...s, question: scrub(s.question).text })),
        history: (Array.isArray(body.history) ? body.history : []).map(h => ({ question: scrub(h.question).text, answer: String(h.answer || "") })),
      })
      answer = r.text
      costUsd += r.cost; tokensIn += r.usage?.input_tokens || 0; tokensOut += r.usage?.output_tokens || 0
      aiModels.push(r.model)
    } else {
      answer = mockAnswer(refs)
    }

    // ⑦ 근거 쪽 검사: 답에 적힌 쪽이 실제로 넘긴 쪽인지
    const v = verifyCitations(answer, refs)
    const notFound = !refs.length || answer.includes("못 찾았어요") || v.citations.length === 0
    if (notFound) answer = NOT_FOUND_TEXT
    else answer = v.text
    const citations = notFound ? [] : v.citations.map(k => {
      const [book, page] = k.split(":")
      const r = refs.find(r => r.book === book && r.page === Number(page))
      return { book, page: Number(page), title: [r?.chapter, r?.topic].filter(Boolean).join(" · ") }
    })

    // ⑧ 다시 묻기·바꿔 묻기 → 앞 질문 "의심"
    let suspectMarked = null
    const markIfMine = async (caseId, reason) => {
      const owner = await store.getOwner(caseId)
      if (owner && owner.askerUid === who.uid && now - (owner.askedAt || 0) <= RETRY_WINDOW_MS) {
        await store.updateCase(caseId, { suspect: true, suspectReason: reason })
        suspectMarked = { caseId, reason }
      }
    }
    if (body.retryOf) await markIfMine(String(body.retryOf), "retry")
    else if (body.prev?.caseId && overlap(question, String(body.prev.question || "")) >= 0.6) await markIfMine(String(body.prev.caseId), "rephrase")

    // ⑨ 저장 (질문자 정보는 helperCaseOwners 에만)
    const caseId = store.newId()
    const photoPaths = []
    if (!who.local && photos.length) {
      try {
        const admin = await getAdmin()
        const bucket = admin.storage.bucket()
        for (let i = 0; i < photos.length; i++) {
          const p = `helper/photos/${caseId}/${i}.jpg`
          await bucket.file(p).save(Buffer.from(photos[i], "base64"), { contentType: "image/jpeg" })
          photoPaths.push(p)
        }
      } catch (e) { console.error("helper photo save failed:", e) }
    }
    const inputType = [String(body.inputType || "text"), ...(photos.length ? ["photo"] : [])]
    const caseDoc = {
      model, threadId, askedAt: now,
      inputType: [...new Set(inputType)],
      question, scrubbed, photoPaths, unitNo,
      answer, notFound, citations, opened: [],
      status: "unknown", suspect: false, suspectReason: null, differs: false,
      similarShown: similar.map(s => s.id), linkedRecordId: null, senior: null,
      aiModel: aiModels.join("+") || "mock", tokensIn, tokensOut, costUsd,
      selection: { coverage: sel.coverage, candidates: sel.candidates.slice(0, 8).map(c => `${c.book}:${c.page}`) },
    }
    await store.saveCase(caseId, caseDoc, { askerUid: who.uid, askerName: who.name || "", askedAt: now, model, unitNo })
    await store.addUsage(month, { questions: 1, photoQuestions: photos.length ? 1 : 0, costUsd, tokensIn, tokensOut }, { limitUsd: cfg.monthlyLimitUsd, answerModel: cfg.answerModel })

    res.status(200).json({
      caseId, threadId, answer, notFound, citations, similar, suspectMarked,
      mock: !cfg.hasApiKey, scrubbed, removedCitations: v.removed,
      ...(who.local ? { localPersist: store.ops } : {}),
    })
  } catch (err) {
    sendError(res, err)
  }
}
