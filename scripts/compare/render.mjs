// 모델 비교 결과 → 한 화면 HTML (파일 하나, 바깥 자료 없음). 모바일·PC 둘 다 읽히게.
// 형이 고른 것(A 나음 / B 나음 / 같음)은 브라우저(localStorage)에 저장하고 CSV 로 내려받음.
// 글자가 들어간 버튼·칸은 모두 모서리 둥근 사각형(동그라미 안 씀).

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))
const fmtWon = w => `${(Math.round((w || 0) * 10) / 10).toLocaleString("ko-KR")}원`

function answerCol(side, label, x, mockRun) {
  if (!x) return ""
  if (x.error) {
    return `<div class="col"><div class="colhead"><b>${label}</b> <span class="model">${esc(x.model || "")}</span></div><div class="err">오류: ${esc(x.error)}</div></div>`
  }
  const mock = x.mock || mockRun
  return `<div class="col" data-side="${side}">
  <div class="colhead"><b>${label}</b> <span class="model">${esc(x.model)}</span>${mock ? ` <span class="mockflag">모의 답</span>` : ""}${x.notFound ? ` <span class="nf">못 찾음</span>` : ""}</div>
  <div class="answer">${esc(x.answer)}</div>
  <div class="meta">
    <span>걸린 시간 <b>${x.sec}초</b></span><span>글자 수 <b>${x.chars.toLocaleString("ko-KR")}자</b></span><span>예상 비용 <b>${fmtWon(x.won)}</b></span>
  </div>
  ${x.citations.length ? `<div class="meta small">답에 단 근거: ${x.citations.map(esc).join(", ")}</div>` : ""}
  ${x.removedParts?.length ? `<div class="meta small warn">부품번호 검사로 지운 번호: ${x.removedParts.map(esc).join(", ")}</div>` : ""}
</div>`
}

export function renderHtml(run) {
  const data = run.rows.map(r => ({
    no: r.no, key: r.key, q: r.q,
    pages: (r.pages || []).map(p => `${p.book} p${p.page}`).join(" "),
    aSec: r.a?.sec ?? "", bSec: r.b?.sec ?? "", aChars: r.a?.chars ?? "", bChars: r.b?.chars ?? "",
    aWon: r.a?.won ?? "", bWon: r.b?.won ?? "",
  }))
  const json = JSON.stringify({ runId: run.runId, modelA: run.modelA, modelB: run.modelB, mock: run.mock, rows: data }).replace(/</g, "\\u003c")
  const cards = run.rows.map(r => `
<section class="card" data-no="${r.no}">
  <div class="qhead"><span class="qno">${r.no}</span><span class="src">${esc(r.key)}</span>${r.partQuestion ? `<span class="tag">부품번호 질문</span>` : ""}</div>
  <div class="q">${esc(r.q)}</div>
  ${r.fieldPages || r.fieldAnswer ? `<div class="meta small">형이 적은 답: ${esc(r.fieldAnswer || "-")} / 맞는 쪽: ${esc(r.fieldPages || "-")}</div>` : ""}
  <div class="pages">${(r.pages || []).length
    ? `<span class="small">고른 근거 쪽</span> ${r.pages.map(p => `<span class="chip" title="${esc(p.title)}">${esc(p.book)} p${p.page}${p.title ? ` · ${esc(p.title)}` : ""}</span>`).join(" ")}`
    : `<span class="small">고른 근거 쪽 없음</span>`}
    <span class="small dim"> · 쪽 고르기 ${r.selectMs ?? 0}ms · ${fmtWon(r.selectWon)}</span></div>
  <div class="cols">${answerCol("a", "A", r.a, run.mock)}${answerCol("b", "B", r.b, run.mock)}</div>
  <div class="pick" role="group" aria-label="어느 답이 나은지 고르기">
    <span class="small">어느 답이 나아요?</span>
    <button type="button" data-v="A">A 나음</button>
    <button type="button" data-v="B">B 나음</button>
    <button type="button" data-v="같음">같음</button>
  </div>
</section>`).join("\n")

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>정비 도우미 모델 비교 ${esc(run.when)}</title>
<style>
  :root { --main:#FF6B00; --line:#E6E6E6; --dim:#777; --bg:#F7F7F8; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:-apple-system, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; background:var(--bg); color:#222; font-size:16px; line-height:1.55; }
  header { background:#fff; border-bottom:1px solid var(--line); padding:10px 14px; }
  @media (min-width: 760px) { header { position:sticky; top:0; z-index:5; } } /* 폰에서는 위 칸이 화면을 가리지 않게 고정 안 함 */
  h1 { font-size:18px; margin:0 0 4px; }
  .wrap { max-width:1280px; margin:0 auto; padding:12px; }
  .small { font-size:13px; color:var(--dim); }
  .dim { color:#999; }
  .banner { background:#FFF1E6; border:2px solid var(--main); color:#A84300; border-radius:12px; padding:10px 12px; margin:10px 0 0; font-weight:700; }
  .bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:8px; }
  .btn { border:1px solid var(--main); background:var(--main); color:#fff; border-radius:8px; padding:8px 12px; font-size:14px; font-weight:700; cursor:pointer; }
  .btn.outline { background:#fff; color:var(--main); }
  .card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:12px; margin:12px 0; }
  .qhead { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
  .qno { background:#222; color:#fff; border-radius:6px; padding:1px 8px; font-size:13px; font-weight:700; }
  .src { font-size:13px; color:var(--dim); }
  .tag { font-size:12px; background:#EEF4FF; color:#2456B5; border-radius:6px; padding:1px 6px; }
  .q { font-size:17px; font-weight:700; margin:6px 0; }
  .pages { margin:4px 0 8px; }
  .chip { display:inline-block; font-size:12px; background:#F2F2F2; border-radius:6px; padding:2px 6px; margin:2px 0; }
  .cols { display:grid; grid-template-columns:1fr; gap:10px; }
  @media (min-width: 760px) { .cols { grid-template-columns:1fr 1fr; } }
  .col { border:1px solid var(--line); border-radius:10px; padding:10px; background:#FCFCFC; min-width:0; }
  .colhead { margin-bottom:6px; }
  .model { font-size:13px; color:var(--dim); }
  .mockflag { font-size:12px; font-weight:700; background:#FFE3CC; color:#A84300; border-radius:6px; padding:1px 6px; }
  .nf { font-size:12px; background:#EEE; border-radius:6px; padding:1px 6px; }
  .answer { white-space:pre-wrap; word-break:break-word; font-size:15px; }
  .meta { display:flex; flex-wrap:wrap; gap:4px 12px; margin-top:8px; font-size:13px; color:#444; }
  .meta.small { font-size:12px; color:var(--dim); }
  .warn { color:#B00020 !important; }
  .err { color:#B00020; }
  .pick { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:10px; padding-top:10px; border-top:1px dashed var(--line); }
  .pick button { border:1px solid #BDBDBD; background:#fff; color:#222; border-radius:8px; padding:8px 14px; font-size:15px; font-weight:700; cursor:pointer; min-width:84px; }
  .pick button.on { background:var(--main); border-color:var(--main); color:#fff; }
  .card.done { border-color:#FFC59A; }
</style>
</head>
<body>
<header>
  <h1>정비 도우미 모델 비교</h1>
  <div class="small">${esc(run.when)} · A = <b>${esc(run.modelA)}</b> · B = <b>${esc(run.modelB)}</b> · 2차 고르기 = ${esc(run.selectModel)} · 질문 ${run.rows.length}개 · 쓴 비용 약 ${Math.round(run.totalWon).toLocaleString("ko-KR")}원${run.mock ? " (모의)" : ` (미리 본 예상 ${run.estimateWon.toLocaleString("ko-KR")}원)`}</div>
  <div class="bar">
    <span id="progress" class="small">고른 것 0 / ${run.rows.length}</span>
    <button type="button" class="btn" id="csv">고른 결과 내려받기(CSV)</button>
    <button type="button" class="btn outline" id="clear">고른 것 지우기</button>
  </div>
  ${run.mock ? `<div class="banner">모의 답이에요 — 진짜 AI 답이 아니에요. 키 없이 화면 모양만 확인한 결과라 A·B 답이 똑같아요.</div>` : ""}
</header>
<div class="wrap">
${cards}
</div>
<script id="data" type="application/json">${json}</script>
<script>
(function () {
  var DATA = JSON.parse(document.getElementById('data').textContent)
  var KEY = 'helper-compare:' + DATA.runId
  var picks = {}
  try { picks = JSON.parse(localStorage.getItem(KEY) || '{}') } catch (e) { picks = {} }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(picks)) } catch (e) {} }
  function paint() {
    var n = 0
    document.querySelectorAll('.card').forEach(function (card) {
      var v = picks[card.getAttribute('data-no')]
      if (v) n++
      card.classList.toggle('done', !!v)
      card.querySelectorAll('.pick button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v) })
    })
    document.getElementById('progress').textContent = '고른 것 ' + n + ' / ' + DATA.rows.length
  }
  document.querySelectorAll('.pick button').forEach(function (b) {
    b.addEventListener('click', function () {
      var no = b.closest('.card').getAttribute('data-no')
      var v = b.getAttribute('data-v')
      if (picks[no] === v) delete picks[no]; else picks[no] = v
      save(); paint()
    })
  })
  function cell(s) { s = String(s == null ? '' : s); return /[",\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
  document.getElementById('csv').addEventListener('click', function () {
    var head = ['번호', '출처', '질문', '고른 근거 쪽', 'A 모델', 'B 모델', '고른 것', 'A 시간(초)', 'B 시간(초)', 'A 글자 수', 'B 글자 수', 'A 비용(원)', 'B 비용(원)', '모의']
    var lines = [head.join(',')]
    DATA.rows.forEach(function (r) {
      var v = picks[String(r.no)]
      var pick = v === 'A' ? 'A 나음' : v === 'B' ? 'B 나음' : v === '같음' ? '같음' : '안 고름'
      lines.push([r.no, r.key, r.q, r.pages, DATA.modelA, DATA.modelB, pick, r.aSec, r.bSec, r.aChars, r.bChars, r.aWon, r.bWon, DATA.mock ? '모의' : ''].map(cell).join(','))
    })
    var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8' })
    var a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = '비교선택_' + DATA.runId + '.csv'
    document.body.appendChild(a); a.click(); a.remove()
  })
  document.getElementById('clear').addEventListener('click', function () {
    if (!confirm('고른 것을 모두 지울까요?')) return
    picks = {}; save(); paint()
  })
  paint()
})()
</script>
</body>
</html>
`
}
