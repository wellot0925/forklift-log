// 부품번호 판별·답 글 검사 단위 시험 (api/_helper/parts.js) + 흐름 시험(모의 답, Claude 호출 0)
// 실행: node scripts/helper-test/parts-test.mjs
import { isPartNumberQuestion, checkPartNumbers, stripPartWords, PART_NOTICE } from "../../api/_helper/parts.js"

delete process.env.ANTHROPIC_API_KEY // 시험은 언제나 모의

let pass = 0, fail = 0
const check = (name, ok, note = "") => {
  if (ok) pass++; else fail++
  console.log(`${ok ? "✅" : "❌"} ${name}${note ? ` — ${note}` : ""}`)
}

// ── 1. 부품번호 질문인지 ─────────────────────────────
const askYes = ["필터 품번 뭐야", "이 실 번호 알려줘", "오일필터 부품번호", "부품 주문하려면 번호 알려줘", "틸트 실린더 오링 파트넘버", "seal part number 알려줘", "베어링 번호 뭐예요", "P/N 알려줘"]
const askNo = ["차 번호 어디 적어요", "엔진 고장코드 P0335 떠요", "퓨즈 번호 몇 번이야", "커넥터 핀 번호 알려줘", "브레이크 페달 유격 조정", "시트 스위치 회로도 보여줘", "몇 번 쪽에 있어요", "실린더 번호 순서 알려줘", "헤드 볼트 번호 순서대로 조여요?", "부품 번갈아 교환해요"]
for (const q of askYes) check(`부품번호 질문 맞음: "${q}"`, isPartNumberQuestion(q))
for (const q of askNo) check(`부품번호 질문 아님: "${q}"`, !isPartNumberQuestion(q))
check(`쪽 고르기용 질문에서 번호 말 빼기: "작동유 필터 품번 뭐야" → "작동유 필터"`, stripPartWords("작동유 필터 품번 뭐야") === "작동유 필터", stripPartWords("작동유 필터 품번 뭐야"))
check(`찾을 부품이 없으면 빈 질문: "부품 주문하려면 번호 어디서 봐요"`, stripPartWords("부품 주문하려면 번호 어디서 봐요") === "")

// ── 2. 답 글 검사: 지워져야 하는 줄 ───────────────────
const src = "6.1.4 시스템 점검 Controller Part No. Z999999 12 Ohm 2,280 PSI 49~59 N·m"
const mustRemove = [
  "3. 필터 부품번호는 K1006123B 입니다. [SM1038 p185]",
  "부품번호 310207-06613 을 주문하세요.",
  "주문 번호: 4001234567",
  "품번 400406-00123 (두산 순정)",
  "오일 필터(65.05510-5032)를 쓰세요",
  "부품번호는 400406-00123번이에요", // 하이픈 번호 뒤 "번"
  "4001234567번 부품을 쓰세요", // 숫자 번호 뒤 "번" // 점 포함 번호 앞부분이 숫자 5자리+하이픈 묶음
]
for (const line of mustRemove) {
  const r = checkPartNumbers(`1. 시동을 끄세요.\n${line}\n2. 다음 단계 [SM1038 p186]`, src)
  check(`지움: "${line}"`, !r.text.includes(line) && r.text.split("\n")[0] === PART_NOTICE && r.text.includes("2. 다음 단계"), r.removedNumbers.join(","))
}

// ── 3. 답 글 검사: 안 지워져야 하는 줄 ─────────────────
const mustKeep = [
  "1. 볼트를 49~59 N·m 로 조입니다. [SM1038 p332]",
  "릴리프 압력은 2,280 PSI 입니다. [SM1008 p155]",
  "고장코드 P0335 는 크랭크 각 센서 문제예요. [SM1000 p67]",
  "압력 175 kgf/cm2 (17.2 MPa) 확인",
  "엔진 회전수 1000-1200 rpm 에서 시험",
  "ISO3691 장치를 점검하세요 [SM1008 p157]",
  "D35S-7 / D40S-7 / D50SC-7 차량 공통",
  "게이지 범위 4000PSI 짜리를 쓰세요",
  "2022-03 판 지침서 기준",
  "2000hrs 마다 교환하세요",
  "진공도 760mmHg 기준",
  "SAE-J1939 통신 확인",
  "MIL-L-2104 규격 오일",
  "20261206 점검 기록",
  "저항이 10000000 Ohm 이상이면 끊어진 거예요",
  "Controller(Z999999) 저항을 재세요 [SM1008 p160]", // 넘긴 쪽 글에 있는 번호 → 일반 질문이면 남김
]
for (const line of mustKeep) {
  const ans = `1. 시동을 끄세요.\n${line}`
  const r = checkPartNumbers(ans, src)
  check(`남김: "${line}"`, r.text === ans && !r.noticeAdded, r.removedNumbers.join(","))
}

// ── 4. 부품번호 질문이면 쪽 글에 있는 번호도 지움 + 안내는 맨 위에 한 번만 ──
{
  const ans = `${PART_NOTICE}\n1. 컨트롤러는 운전석 아래에 있어요. [SM1008 p159]\nController(Z999999) 입니다 [SM1008 p160]\n${PART_NOTICE}`
  const r = checkPartNumbers(ans, src, { partQuestion: true })
  const lines = r.text.split("\n")
  check("부품번호 질문: 쪽 글에 있는 번호 줄도 지움", !r.text.includes("Z999999"))
  check("안내는 맨 위에 한 번만", lines[0] === PART_NOTICE && lines.filter(l => l === PART_NOTICE).length === 1)
  check("위치 설명 줄은 남김", r.text.includes("운전석 아래"))
}

// ── 5. 흐름 시험 (pipeline.answerQuestion, 모의 답) ────────────
try {
  const { loadManual } = await import("../../api/_helper/manual.js")
  const { answerQuestion } = await import("../../api/_helper/pipeline.js")
  const manual = await loadManual("D35S-7")
  const a = await answerQuestion({ manual, question: "작동유 필터 품번 뭐야" })
  check("흐름: 부품번호 질문 → 첫 줄 안내 + 근거 쪽 같이", a.answer.split("\n")[0] === PART_NOTICE && a.citations.length > 0 && !a.notFound, a.citations.map(c => `${c.book} ${c.page}`).join(", "))
  const b = await answerQuestion({ manual, question: "현대 HDF50 부품번호 알려줘" })
  check("흐름: 근거 쪽 없으면 안내 한 줄만(못 찾았어요 아님)", b.answer === PART_NOTICE && b.citations.length === 0 && !b.notFound)
  const c = await answerQuestion({ manual, question: "브레이크 페달 유격 조정 어떻게 해요?" })
  check("흐름: 일반 질문은 안내 없음(모의 답 그대로)", !c.answer.includes(PART_NOTICE) && c.answer.startsWith("【시험용 모의 답"))
} catch (e) {
  check("흐름 시험(지침서 자료 필요)", false, e.message)
}

console.log(`\n${pass}/${pass + fail} 통과`)
process.exit(fail ? 1 : 0)
