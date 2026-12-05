// 부품번호 질문 안내 + 답 글의 부품번호 검사 (형 12/6 결정)
// - 정비 도우미는 지침서로 답하는 것(고장 진단·정비 방법·회로도·에러코드)에 집중. 부품번호는 이번 시범에 안 넣음.
// - 부품번호·품번·파트넘버·부품 주문을 묻는 질문이면 답 첫 줄에 PART_NOTICE 를 넣고,
//   지침서에 그 부품의 위치·교환 방법 쪽이 있으면 그 근거 쪽만 같이 보여 준다(없으면 안내 한 줄만).
// - 답 글에 부품번호처럼 생긴 말이 있는데 그 답에 넘긴 쪽 글에 없으면 그 줄을 지우고 안내를 맨 위에 한 번 넣는다.
//   (부품번호 질문이면 쪽 글에 있어도 지운다 — 번호는 답에 넣지 않음.)
// 모의 답·진짜 답 모두 같은 검사를 지난다(pipeline.js).

export const PART_NOTICE = "지침서에는 부품번호가 없어요. 사무실이나 GPES에서 확인해 주세요."

// 부품번호를 묻는 말 (이것만 있어도 부품번호 질문)
const PART_ASK = /(부품\s*번호|품\s*번(?![갈거째지])|파트\s*(넘버|번호|no\b)|part\s*(no\b|number|num\b|#)|p\/n|부품\s*(주문|코드)|주문\s*번호|제품\s*번호)/i
// "○○ 번호" 에서 ○○ 가 부품 이름이면 부품번호 질문 (예: "이 실 번호", "필터 번호")
const PART_NOUN = "(필터|휠타|엘리먼트|실|씰|seal|오링|o-?ring|베어링|가스켓|개스킷|패킹|호스|벨트|부싱|볼트|너트|와셔|센서|솔레노이드|밸브|펌프|부품|램프|전구|모터|실린더|체인|키트|kit|브라켓|브래킷|기어|샤프트|라이닝|패드)"
// (차 번호·핀 번호·에러 번호·퓨즈 번호·커넥터 번호처럼 부품 이름이 아닌 말 뒤 "번호"는 걸리지 않음)
// "실린더 번호 순서", "볼트 번호 순서대로" 처럼 순서·위치를 묻는 것은 부품번호 질문이 아님
const NOUN_NUMBER = new RegExp(`${PART_NOUN}\\s*(의\\s*)?번호(?!\\s*(순서|위치|배열|별로|대로|방향))`, "i")

export function isPartNumberQuestion(question) {
  const q = String(question || "")
  return PART_ASK.test(q) || NOUN_NUMBER.test(q)
}

// 쪽 고르기에 쓸 질문: 부품번호를 묻는 말·주문 말을 빼고 "그 부품"만 남김
const STRIP = [
  PART_ASK,
  /번호/g, /주문(하려면|하려고|할|해야|하는)?/g, /(뭐야|뭐예요|뭐에요|뭔데|뭐임|알려\s*줘|알려\s*주세요|좀|이거|어디서|어디에서|봐요|보나요|보면|돼요|되나요|확인)/g,
]
export function stripPartWords(question) {
  let s = String(question || "")
  for (const re of STRIP) s = s.replace(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"), " ")
  s = s.replace(/\s+/g, " ").trim()
  // 남은 말이 "부품"·"이" 정도뿐이면 찾을 부품이 없음
  const meaningful = s.replace(/(부품|이|그|저|의|은|는|을|를|하는|하려면|에서|에)/g, "").replace(/[^0-9A-Za-z가-힣]/g, "")
  return meaningful.length >= 2 ? s : ""
}

// ── 답 글 검사 ─────────────────────────────────────────────
const TOKEN = /[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?/g
const UNIT_TAIL = /^(\d+(\.\d+)?)(psi|kpa|mpa|bar|rpm|kgf|kgfm|kgm|nm|mm|cm|km|ohm|mohm|kohm|kg|cc|ml|kw|kva|hp|ps|v|a|ah|mah|w|l|hz|sec|min|hrs|hr|h|mmhg|inhg)$/i
// 하이픈 없는 숫자 덩어리 뒤에 오는 단위 ("번"은 빼 둠 — "4001234567번" 은 부품번호로 봄)
const UNIT_AFTER = /^\s*(psi|kpa|mpa|bar|rpm|kgf|n·m|n\.m|nm|mm|cm|km|ohm|Ω|㏀|kg|cc|ml|kw|hp|ps|hz|v\b|a\b|w\b|l\b|ℓ|%|원|시간|분|초|회|개|km|°)/i
const STANDARD = /^(ISO|SAEJ?|DIN|JIS|KS|SM|IEC|EN|MIL[A-Z]?)\d/i

// 이 낱말이 부품번호처럼 생겼는지
export function looksLikePartNumber(tok, after = "") {
  const bare = tok.replace(/-/g, "")
  if (bare.length < 7) return false
  if (/^(19|20)\d{2}-\d{1,2}(-\d{1,2})?$/.test(tok)) return false // 날짜
  if (STANDARD.test(bare)) return false // ISO3691, SM1038 같은 규격·책 이름
  const hasL = /[A-Za-z]/.test(bare)
  const hasD = /\d/.test(bare)
  if (hasL && hasD) return !UNIT_TAIL.test(bare) // 4000PSI 같은 숫자+단위는 아님
  if (hasD) {
    const groups = tok.split("-")
    if (groups.length === 1) {
      if (UNIT_AFTER.test(after)) return false // 1000000 rpm 처럼 뒤에 단위
      if (/^(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(tok)) return false // 20261206 같은 날짜
      return true // 숫자만 7자리 이상
    }
    // 하이픈 묶음은 뒤에 "번·개" 가 붙어도 부품번호로 봄 (400406-00123번)
    return groups.some(g => g.length >= 5) || groups.length >= 3 // 310207-06613 (O) / 1000-1200 (X)
  }
  return false // 영문 낱말(SOLENOID 등)
}

const norm = s => String(s || "").toUpperCase().replace(/[\s-]/g, "")

// 한 줄에서 부품번호처럼 생긴 말 찾기 (근거 표시 [SM1038 p332] 는 빼고 봄)
export function partNumbersIn(line) {
  const s = String(line || "").replace(/\[SM\d{4}\s*p\.?\s*\d{1,4}\]/gi, " ")
  const out = []
  for (const m of s.matchAll(TOKEN)) {
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 6)
    if (looksLikePartNumber(m[0], after)) out.push(m[0])
  }
  return out
}

// 돌려주는 값: { text, removedLines:[줄], removedNumbers:[번호], noticeAdded }
// sourceText = 이 답에 넘긴 지침서 쪽 글(합친 것). partQuestion 이면 쪽 글에 있어도 번호 줄을 지움.
export function checkPartNumbers(answer, sourceText, { partQuestion = false } = {}) {
  const src = norm(sourceText)
  const removedLines = []
  const removedNumbers = []
  const kept = []
  for (const line of String(answer || "").split("\n")) {
    if (line.trim() === PART_NOTICE) continue // 안내는 아래에서 맨 위에 한 번만
    const bad = partNumbersIn(line).filter(t => partQuestion || !src.includes(norm(t)))
    if (bad.length) { removedLines.push(line); removedNumbers.push(...bad); continue }
    kept.push(line)
  }
  const noticeAdded = partQuestion || removedLines.length > 0
  const body = kept.join("\n").replace(/^\n+/, "")
  const text = noticeAdded ? (body ? `${PART_NOTICE}\n${body}` : PART_NOTICE) : String(answer || "")
  return { text, removedLines, removedNumbers, noticeAdded }
}
