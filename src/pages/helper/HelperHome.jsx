// S1. 정비 도우미 첫 화면 (/helper) — 모델 고르기
import { useNavigate } from 'react-router-dom'
import Icon from '../../helper/icons.jsx'
import { HELPER_MODELS } from '../../helper/config.js'
import { HelperGate, HelperHeader, OfflineBanner, useHelperAccess } from '../../helper/ui.jsx'

export default function HelperHome() {
  return <HelperGate><Inner /></HelperGate>
}

function Inner() {
  const nav = useNavigate()
  const { owner } = useHelperAccess()
  return (
    <div className="hp-page page-sub">
      <HelperHeader title="정비 도우미" onBack={() => nav('/')} />
      <OfflineBanner />
      <div className="hp-scroll">
        <div className="hp-title-row"><Icon name="Wrench" size={24} style={{ color: 'var(--primary)' }} /> 정비 도우미</div>
        <p className="hp-sub">지침서를 근거로 답해요. 지침서에 없으면 없다고 말해요.</p>

        <div style={{ marginTop: 16 }}>
          {HELPER_MODELS.map(m => m.ready ? (
            <div key={m.model} className="hp-card hp-model-card" data-testid={`model-${m.model}`}>
              <div className="hp-model-name">{m.model}</div>
              <div className="hp-small">{m.books}</div>
              <div className="hp-row" style={{ marginTop: 12 }}>
                <button className="hp-btn primary hp-grow" onClick={() => nav(`/helper/ask?model=${m.model}`)}>
                  <Icon name="MessageSquare" /> 질문하기
                </button>
                <button className="hp-btn outline hp-grow" onClick={() => nav('/helper/manual/SM1038')}>
                  <Icon name="BookOpen" /> 지침서 보기
                </button>
              </div>
            </div>
          ) : (
            <div key={m.model} className="hp-card hp-model-card disabled" aria-disabled="true">
              <div className="hp-row">
                <div className="hp-model-name hp-grow" style={{ color: '#ADADC4' }}>{m.model}</div>
                <span className="hp-tag" style={{ color: '#ADADC4', background: 'var(--bg-input)' }}>준비 중</span>
              </div>
            </div>
          ))}
        </div>

        <div className="hp-section-title">내 기록</div>
        <button className="hp-btn plain block" onClick={() => nav('/helper/mine')} style={{ justifyContent: 'flex-start' }}>
          <Icon name="List" /> 내 질문 기록
        </button>

        {owner && (<>
          <div className="hp-section-title">형 화면</div>
          <div className="hp-row wrap">
            <button className="hp-btn plain hp-grow" onClick={() => nav('/helper/admin')}><Icon name="MessagesSquare" /> 질문 사례 모아보기</button>
            <button className="hp-btn plain hp-grow" onClick={() => nav('/helper/admin/usage')}><Icon name="BarChart" /> 사용량·비용</button>
          </div>
        </>)}

        <div className="hp-card" style={{ marginTop: 20 }}>
          <div className="hp-small">기기에 저장된 지침서: 아직 없음</div>
          <button className="hp-btn plain block" style={{ marginTop: 8 }} disabled>
            <Icon name="Download" /> 기기에 저장 (다음 작업에서 만들어요)
          </button>
          <div className="hp-small" style={{ marginTop: 6 }}>인터넷 없는 곳에서 지침서를 보는 기능은 다음 작업(서비스워커)에서 만들어요.</div>
        </div>
      </div>
    </div>
  )
}
