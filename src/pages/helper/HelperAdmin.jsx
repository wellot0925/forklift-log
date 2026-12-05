// S6. 질문 사례 모아보기 (/helper/admin) — 형 화면. 질문자 이름은 형 계정에만 보이고, 그 밖엔 "기사님"
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../../helper/icons.jsx'
import { listAllCases, createAskList } from '../../helper/cases.js'
import { HelperAdminGate, HelperHeader, CaseTags, fmtTime, useHelperAccess } from '../../helper/ui.jsx'
import { useToast } from '../../hooks/useToast.jsx'
import Spinner from '../../components/Spinner.jsx'

const FILTERS = [
  { key: 'all', label: '전체' },
  { key: 'suspect', label: '의심·지침서와 다름', test: c => c.suspect || c.differs },
  { key: 'failed', label: '안 통함', test: c => c.status === 'failed' },
  { key: 'unknown', label: '모름', test: c => (c.status || 'unknown') === 'unknown' },
  { key: 'resolved', label: '해결됨', test: c => c.status === 'resolved' },
  { key: 'senior', label: '선임 확인', test: c => Boolean(c.senior) },
]
// 기본 순서: 의심·지침서와 다름 → 안 통함 → 모름 → 해결됨·선임 확인
const rank = c => (c.suspect || c.differs ? 0 : c.status === 'failed' ? 1 : (c.status || 'unknown') === 'unknown' && !c.senior ? 2 : 3)

export default function HelperAdmin() {
  return <HelperAdminGate><Inner /></HelperAdminGate>
}

function Inner() {
  const nav = useNavigate()
  const { owner } = useHelperAccess()
  const { toast } = useToast()
  const [cases, setCases] = useState(null)
  const [filter, setFilter] = useState('all')
  const [checked, setChecked] = useState([])

  useEffect(() => {
    listAllCases({ canSeeNames: owner }).then(setCases).catch(() => { setCases([]); toast('사례를 못 불러왔어요.', 'error') })
  }, [owner, toast])

  const shown = useMemo(() => {
    const f = FILTERS.find(x => x.key === filter)
    return (cases || []).filter(c => !f?.test || f.test(c)).sort((a, b) => rank(a) - rank(b) || b.askedAt - a.askedAt)
  }, [cases, filter])

  const toggle = id => setChecked(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id]))
  const toList = async () => {
    try {
      const ref = await createAskList(checked)
      nav(`/helper/admin/ask-list?id=${ref.id}`)
    } catch { toast('목록을 만들지 못했어요.', 'error') }
  }

  return (
    <div className="hp-page page-sub">
      <HelperHeader title="질문 사례 모아보기" right={
        <button className="hp-btn plain" style={{ height: 36, padding: '0 10px' }} onClick={() => nav('/helper/admin/usage')}><Icon name="BarChart" size={18} /> 사용량</button>
      } />
      <div style={{ padding: '10px 16px 0', background: 'var(--bg)' }}>
        <div className="hp-chips">
          {FILTERS.map(f => <button key={f.key} className={`hp-chip${filter === f.key ? ' on' : ''}`} onClick={() => setFilter(f.key)}>{f.label}</button>)}
        </div>
        {!owner && <p className="hp-small" style={{ marginTop: 6 }}>질문자 이름은 형 계정에서만 보여요.</p>}
      </div>
      <div className="hp-scroll">
        {!cases && <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><Spinner /></div>}
        {cases && shown.length === 0 && <p className="hp-empty">해당하는 사례가 없어요.</p>}
        {shown.map(c => (
          <div key={c.id} className="hp-card" data-testid="admin-card">
            <div className="hp-row" style={{ alignItems: 'flex-start' }}>
              <button className={`hp-check${checked.includes(c.id) ? ' on' : ''}`} onClick={() => toggle(c.id)} aria-label="물어볼 목록 고르기" style={{ marginTop: 2 }}>
                {checked.includes(c.id) && <Icon name="Check" size={14} strokeWidth={3} />}
              </button>
              <div className="hp-grow">
                <CaseTags c={c} showSuspect />
                <div className="hp-body" style={{ marginTop: 6, fontWeight: 600 }}>{c.question}</div>
                <div className="hp-small" data-testid="asker">
                  {c.askerName} · {fmtTime(c.askedAt)} · {c.model}{c.unitNo ? ` · ${c.unitNo}` : ''}
                  {c.suspect && c.suspectReason ? ` · ${c.suspectReason === 'retry' ? '다시 물음' : c.suspectReason === 'rephrase' ? '바꿔 물음' : '표시함'}` : ''}
                </div>
                <div className="hp-small" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
                  {c.notFound ? '지침서에서 못 찾음' : String(c.answer || '').split('\n').slice(0, 2).join('\n')}
                </div>
                {c.citations?.length > 0 && (
                  <div className="hp-small" style={{ marginTop: 4 }}>
                    근거: {c.citations.map(x => `${x.book} ${x.page}`).join(', ')} · 근거 눌러 봄 {c.opened?.length ? '✅' : '❌'}
                  </div>
                )}
                <div className="hp-row wrap" style={{ gap: 6 }}>
                  <button className="hp-mini" onClick={() => nav(`/helper/ask?model=${c.model}&thread=${c.threadId}`)}><Icon name="MessagesSquare" size={14} /> 같은 대화</button>
                  {c.linkedRecordId && <button className="hp-mini" onClick={() => nav(`/detail/${c.linkedRecordId}`)}><Icon name="Link" size={14} /> 정비일지</button>}
                  {c.senior?.memo && <span className="hp-small">선임: {c.senior.result} — {c.senior.memo}</span>}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="hp-footer">
        <button className="hp-btn primary big" disabled={!checked.length} onClick={toList}>
          <Icon name="ClipboardCopy" /> 물어볼 목록에 넣기 ({checked.length})
        </button>
      </div>
    </div>
  )
}
