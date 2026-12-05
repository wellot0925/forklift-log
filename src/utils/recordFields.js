// 정비일지 새 칸(작성자 이름·차 번호) 공통 도구
// 표시: 새 기록은 authorName(로그인 계정 이름), 옛 기록은 author(기기 닉네임) 그대로
export const recordAuthor = r => r?.authorName || r?.author || ''

const normUnit = s => String(s || '').toLowerCase().replace(/[\s\-_.]/g, '')

// 검색: 차 번호는 띄어쓰기·하이픈 무시하고 찾음 (예: "12 호기" = "12호기", "ab-123" = "AB123")
export function recordExtraMatch(r, q) {
  const nq = normUnit(q)
  return (nq && normUnit(r?.unitNo).includes(nq)) || recordAuthor(r).toLowerCase().includes(q)
}
