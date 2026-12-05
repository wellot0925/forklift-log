// S5. 내 질문 기록 (/helper/mine) — 여기서만 늦게 "해결됐어요/아니요"를 바꿀 수 있음
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../../helper/icons.jsx'
import { listMyCases, setCaseStatus } from '../../helper/cases.js'
import { HelperGate, HelperHeader, CaseTags, fmtTime, useHelperAccess } from '../../helper/ui.jsx'
import { useToast } from '../../hooks/useToast.jsx'
import Spinner from '../../components/Spinner.jsx'

export default function HelperMine() {
  return <HelperGate><Inner /></HelperGate>
}

function Inner() {
  const nav = useNavigate()
  const { user } = useHelperAccess()
  const { toast } = useToast()
  const [list, setList] = useState(null)

  useEffect(() => {
    listMyCases(user.uid).then(setList).catch(() => { setList([]); toast('기록을 못 불러왔어요.', 'error') })
  }, [user.uid, toast])

  const change = async (c, status) => {
    const next = c.status === status ? 'unknown' : status
    setList(l => l.map(x => (x.id === c.id ? { ...x, status: next } : x)))
    try { await setCaseStatus(c.id, next) } catch { toast('저장하지 못했어요.', 'error') }
  }

  return (
    <div className="hp-page page-sub">
      <HelperHeader title="내 질문 기록" />
      <div className="hp-scroll">
        {!list && <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><Spinner /></div>}
        {list?.length === 0 && <p className="hp-empty">아직 질문한 게 없어요.</p>}
        {list?.map(c => (
          <div key={c.id} className="hp-card" data-testid="mine-card">
            <button style={{ textAlign: 'left', width: '100%' }} onClick={() => nav(`/helper/ask?model=${c.model}&thread=${c.threadId}`)}>
              <div className="hp-row">
                <CaseTags c={c} />
                <span className="hp-grow" />
                {c.linkedRecordId && <span className="hp-small" title="정비일지 연결됨" data-testid="linked"><Icon name="Link" size={16} /> 정비일지</span>}
              </div>
              <div className="hp-body" style={{ marginTop: 6 }}>{c.question}</div>
              <div className="hp-small">{fmtTime(c.askedAt)} · {c.model}{c.unitNo ? ` · ${c.unitNo}` : ''}{c.notFound ? ' · 지침서에 없음' : ''}</div>
            </button>
            <div className="hp-row" style={{ gap: 6 }}>
              <button className={`hp-mini${c.status === 'resolved' ? ' on-green' : ''}`} onClick={() => change(c, 'resolved')}>해결됐어요</button>
              <button className={`hp-mini${c.status === 'failed' ? ' on-red' : ''}`} onClick={() => change(c, 'failed')}>아니요</button>
              {c.linkedRecordId && <button className="hp-mini" onClick={() => nav(`/detail/${c.linkedRecordId}`)}>정비일지 보기</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
