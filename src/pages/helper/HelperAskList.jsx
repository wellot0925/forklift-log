// S7. 물어볼 목록 (/helper/admin/ask-list?id=목록id) — 카톡용 복사(이름 없음) + 선임 답 적기
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Icon from '../../helper/icons.jsx'
import { getAskList, getCase, setSenior, markAskListCopied } from '../../helper/cases.js'
import { HelperAdminGate, HelperHeader, CaseTags } from '../../helper/ui.jsx'
import { useToast } from '../../hooks/useToast.jsx'
import Spinner from '../../components/Spinner.jsx'

export default function HelperAskList() {
  return <HelperAdminGate><Inner /></HelperAdminGate>
}

export function kakaoText(model, cases) {
  return [
    `[정비 도우미 확인 부탁] ${model}`,
    ...cases.map((c, i) => {
      const tail = c.status === 'failed' ? ' — 현장에선 해 봤는데 안 통했어요.'
        : c.notFound ? ' — 지침서에서 못 찾았어요.'
          : c.citations?.length ? ` — 지침서(${c.citations.map(x => `${x.book} ${x.page}쪽`).join(', ')}) 내용이 맞나요?` : ''
      return `${i + 1}) ${c.question}${tail}`
    }),
  ].join('\n')
}

function Inner() {
  const [params] = useSearchParams()
  const id = params.get('id')
  const { toast } = useToast()
  const [cases, setCases] = useState(null)
  const [forms, setForms] = useState({})

  useEffect(() => {
    if (!id) { setCases([]); return }
    getAskList(id).then(async l => {
      const list = await Promise.all((l?.caseIds || []).map(getCase))
      setCases(list.filter(Boolean))
    }).catch(() => { setCases([]); toast('목록을 못 불러왔어요.', 'error') })
  }, [id, toast])

  const copy = async () => {
    const text = kakaoText(cases[0]?.model || 'D35S-7', cases)
    try {
      await navigator.clipboard.writeText(text)
      toast('복사했어요. 카톡에 붙여 넣으세요.', 'success')
      markAskListCopied(id).catch(() => {})
    } catch {
      window.prompt('아래 글을 길게 눌러 복사하세요', text)
    }
  }

  const setF = (cid, k, v) => setForms(f => ({ ...f, [cid]: { ...f[cid], [k]: v } }))
  const save = async c => {
    const f = forms[c.id] || {}
    if (!f.result) { toast('맞음/다름을 골라 주세요.', 'info'); return }
    try {
      await setSenior(c.id, f)
      setCases(cs => cs.map(x => (x.id === c.id ? { ...x, senior: { ...f }, differs: x.differs || f.result === '다름' } : x)))
      toast('저장했어요. 선임 확인 꼬리표가 붙었어요.', 'success')
    } catch { toast('저장하지 못했어요.', 'error') }
  }

  return (
    <div className="hp-page page-sub">
      <HelperHeader title="물어볼 목록" />
      <div className="hp-scroll">
        {!cases && <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><Spinner /></div>}
        {cases?.length === 0 && <p className="hp-empty">목록이 비어 있어요. 질문 사례 모아보기에서 골라 주세요.</p>}
        {cases?.length > 0 && (
          <>
            <button className="hp-btn primary big" onClick={copy} data-testid="kakao-copy"><Icon name="ClipboardCopy" /> 카톡용 복사</button>
            <pre className="hp-card hp-small" style={{ whiteSpace: 'pre-wrap', marginTop: 10, fontFamily: 'inherit' }} data-testid="kakao-preview">{kakaoText(cases[0].model, cases)}</pre>
          </>
        )}
        {cases?.map((c, i) => {
          const f = forms[c.id] || {}
          return (
            <div key={c.id} className="hp-card">
              <div className="hp-row"><b>{i + 1})</b><CaseTags c={c} showSuspect /></div>
              <div className="hp-body" style={{ marginTop: 6 }}>{c.question}</div>
              {c.senior && <div className="hp-small" style={{ marginTop: 4 }}>저장된 선임 답: {c.senior.result} — {c.senior.memo} {c.senior.source ? `(${c.senior.source})` : ''}</div>}
              <div className="hp-row" style={{ marginTop: 8 }}>
                {['맞음', '다름'].map(r => (
                  <button key={r} className={`hp-chip${f.result === r ? ' on' : ''}`} onClick={() => setF(c.id, 'result', r)}>{r}</button>
                ))}
              </div>
              <input className="hp-field" style={{ marginTop: 8 }} placeholder="메모 (선임이 알려 준 방법)" value={f.memo || ''} onChange={e => setF(c.id, 'memo', e.target.value)} />
              <input className="hp-field" style={{ marginTop: 8 }} placeholder="누구한테 들었는지" value={f.source || ''} onChange={e => setF(c.id, 'source', e.target.value)} />
              <button className="hp-btn outline block" style={{ marginTop: 8 }} onClick={() => save(c)}>저장</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
