// S8. 사용량·비용 (/helper/admin/usage) — 이번 달 질문 수·쓴 돈·한도 막대
import { useEffect, useState } from 'react'
import { getUsage } from '../../helper/cases.js'
import { HelperAdminGate, HelperHeader, monthKeyKST } from '../../helper/ui.jsx'
import Spinner from '../../components/Spinner.jsx'

const KRW_PER_USD = 1450 // 가정 값 (설계서 d) — 확인 필요

export default function HelperUsage() {
  return <HelperAdminGate><Inner /></HelperAdminGate>
}

function Inner() {
  const month = monthKeyKST()
  const [u, setU] = useState(undefined)
  useEffect(() => { getUsage(month).then(setU).catch(() => setU(null)) }, [month])

  const limit = u?.limitUsd || 30
  const cost = u?.costUsd || 0
  const pct = Math.min(100, (cost / limit) * 100)
  const cls = pct >= 100 ? ' over' : pct >= 90 ? ' warn' : ''

  return (
    <div className="hp-page page-sub">
      <HelperHeader title="사용량·비용" />
      <div className="hp-scroll">
        {u === undefined ? <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><Spinner /></div> : (
          <div className="hp-card" data-testid="usage">
            <div className="hp-title-row" style={{ fontSize: 17 }}>{month} 이번 달</div>
            <div className="hp-body" style={{ marginTop: 10 }}>질문 <b>{u?.questions || 0}</b>건 · 사진 질문 <b>{u?.photoQuestions || 0}</b>건</div>
            <div className="hp-body">쓴 돈 <b>${cost.toFixed(3)}</b> (약 {Math.round(cost * KRW_PER_USD).toLocaleString()}원)</div>
            <div className="hp-small">답 모델: {u?.answerModel || '—'} · 한도 ${limit} · 환율 1달러={KRW_PER_USD}원 가정</div>
            <div className={`hp-bar${cls}`} style={{ marginTop: 12 }}><div style={{ width: `${pct}%` }} /></div>
            <div className="hp-small" style={{ marginTop: 4 }}>한도의 {pct.toFixed(1)}%</div>
            {pct >= 100 && <div className="hp-small" style={{ color: '#D70015', fontWeight: 700, marginTop: 6 }}>한도를 넘어 질문이 막혔어요. 지침서 보기는 돼요.</div>}
            {pct >= 90 && pct < 100 && <div className="hp-small" style={{ color: '#B25E00', fontWeight: 700, marginTop: 6 }}>한도의 90%를 넘었어요.</div>}
            {cost === 0 && (u?.questions || 0) > 0 && <div className="hp-small" style={{ marginTop: 6 }}>지금은 모의 답이라 돈이 들지 않았어요.</div>}
          </div>
        )}
      </div>
    </div>
  )
}
