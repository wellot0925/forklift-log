// S2. 질문·답 화면 (/helper/ask?model=D35S-7 또는 ?thread=대화번호)
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { collection, getDocs } from 'firebase/firestore'
import { db } from '../../firebase.js'
import Icon from '../../helper/icons.jsx'
import { askHelper } from '../../helper/api.js'
import { setCaseStatus, listThread } from '../../helper/cases.js'
import { MOCK_MODE } from '../../helper/config.js'
import { HelperGate, HelperHeader, OfflineBanner, CaseTags, useOnline, useHelperAccess } from '../../helper/ui.jsx'
import { useRecords } from '../../hooks/useRecords.jsx'
import { useToast } from '../../hooks/useToast.jsx'
import { compressImage } from '../../utils/storage.js'

const SLOW_MS = 30000

export default function HelperAsk() {
  return <HelperGate><Inner /></HelperGate>
}

function Inner() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const model = params.get('model') || 'D35S-7'
  const threadParam = params.get('thread')
  const { owner } = useHelperAccess()
  const online = useOnline()
  const { toast } = useToast()
  const { records } = useRecords()

  const [unitNo, setUnitNo] = useState('')
  const [turns, setTurns] = useState([])
  const [threadId, setThreadId] = useState(threadParam || null)
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState([])
  const [voiceUsed, setVoiceUsed] = useState(false)
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [offlineMsg, setOfflineMsg] = useState(false)
  const scrollRef = useRef(null)
  const recRef = useRef(null)

  // 지난 대화 다시 보기 (S5 에서 넘어옴)
  useEffect(() => {
    if (!threadParam) return
    listThread(threadParam).then(list => {
      setTurns(list.map(c => ({ ...c, caseId: c.id })))
      if (list[0]?.unitNo) setUnitNo(list[0].unitNo)
    }).catch(() => toast('지난 대화를 못 불러왔어요.', 'error'))
  }, [threadParam, toast])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [turns, busy])

  const recordById = useMemo(() => new Map(records.map(r => [r.id, r])), [records])

  const send = async ({ question, retryOf = null, retryPhotos = [] } = {}) => {
    const q = (question ?? text).trim()
    const ph = retryOf ? retryPhotos : photos
    if (!q && !ph.length) return
    if (!navigator.onLine) { setOfflineMsg(true); return }
    setOfflineMsg(false)
    setBusy(true); setSlow(false)
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    const last = [...turns].reverse().find(t => t.caseId)
    try {
      let localCases
      if (MOCK_MODE) { // 가짜 데이터 모드: 브라우저에서 바뀐 꼬리표를 로컬 서버에도 알려 줌
        const s = await getDocs(collection(db, 'helperCases'))
        localCases = s.docs.map(d => ({ id: d.id, ...d.data() }))
      }
      const r = await askHelper({
        model, question: q, unitNo, threadId,
        inputType: voiceUsed ? 'voice' : 'text',
        photos: ph,
        history: turns.filter(t => t.answer && !t.notFound).map(t => ({ question: t.question, answer: t.answer })),
        retryOf,
        prev: !retryOf && last ? { caseId: last.caseId, question: last.question, askedAt: last.askedAt } : null,
        localCases,
      })
      setThreadId(r.threadId)
      setTurns(ts => [
        ...ts.map(t => (r.suspectMarked && t.caseId === r.suspectMarked.caseId ? { ...t, suspect: true, suspectReason: r.suspectMarked.reason } : t)),
        { caseId: r.caseId, question: q, photos: ph, answer: r.answer, notFound: r.notFound, citations: r.citations, similar: r.similar, mock: r.mock, status: 'unknown', askedAt: Date.now() },
      ])
      if (!retryOf) { setText(''); setPhotos([]); setVoiceUsed(false) }
    } catch (e) {
      toast(e.message || '답을 못 받았어요.', 'error', 4000)
    } finally {
      clearTimeout(timer)
      setBusy(false); setSlow(false)
    }
  }

  const setStatus = async (t, status) => {
    const next = t.status === status ? 'unknown' : status
    setTurns(ts => ts.map(x => (x.caseId === t.caseId ? { ...x, status: next } : x)))
    try { await setCaseStatus(t.caseId, next) } catch { toast('저장하지 못했어요.', 'error') }
  }

  const newChat = () => {
    setTurns([]); setThreadId(null); setText(''); setPhotos([])
    if (threadParam) setParams({ model })
  }

  const addPhotos = async e => {
    const files = Array.from(e.target.files || []).slice(0, 3 - photos.length)
    e.target.value = ''
    try {
      const list = await Promise.all(files.map(f => compressImage(f, 1200)))
      setPhotos(p => [...p, ...list].slice(0, 3))
    } catch { toast('사진을 못 넣었어요.', 'error') }
  }

  const toggleMic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) { toast('이 폰에서는 받아쓰기가 안 돼요. 키보드의 마이크 버튼을 써 주세요.', 'info', 3500); return }
    if (recording) { recRef.current?.stop(); return }
    const rec = new SR()
    rec.lang = 'ko-KR'; rec.interimResults = false; rec.continuous = false
    rec.onresult = ev => {
      const said = Array.from(ev.results).map(r => r[0].transcript).join(' ')
      setText(t => (t ? `${t} ${said}` : said)); setVoiceUsed(true)
    }
    rec.onend = () => setRecording(false)
    rec.onerror = () => setRecording(false)
    recRef.current = rec
    setRecording(true)
    rec.start() // 녹음 파일은 저장하지 않고 글만 받음
  }

  return (
    <div className="hp-page page-sub">
      <HelperHeader
        title={`${model} 정비 도우미`}
        onBack={() => nav('/helper')}
        right={<button className="hp-btn plain" style={{ height: 36, padding: '0 10px' }} onClick={newChat}><Icon name="SquarePen" size={18} /> 새 대화</button>}
      />
      <OfflineBanner />
      <div className="hp-scroll" ref={scrollRef}>
        <label className="hp-small" htmlFor="hp-unit">차 번호(호기·차대번호) — 안 적어도 돼요</label>
        <input id="hp-unit" className="hp-field" style={{ marginTop: 4 }} value={unitNo} maxLength={40}
          onChange={e => setUnitNo(e.target.value)} placeholder="예: 12호기 (정비일지 자동 연결에 써요)" />

        {turns.length === 0 && !busy && (
          <p className="hp-empty" style={{ padding: '32px 8px' }}>
            증상이나 궁금한 것을 적거나 말해 주세요.<br />예: "브레이크 에어빼기 순서", "핸들이 무거워요"
          </p>
        )}

        {turns.map((t, i) => (
          <div key={t.caseId || i} data-testid="turn">
            <div className="hp-q-bubble">{t.question}</div>
            {t.photos?.length > 0 && (
              <div className="hp-row" style={{ justifyContent: 'flex-end' }}>
                {t.photos.map((p, k) => <img key={k} src={p} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8 }} />)}
              </div>
            )}
            <AnswerCard
              t={t} owner={owner}
              onCite={c => nav(`/helper/manual/${c.book}/${c.page}?case=${t.caseId}`)}
              onToc={() => nav('/helper/manual/SM1038')}
              onRetry={() => send({ question: t.question, retryOf: t.caseId, retryPhotos: t.photos || [] })}
              onStatus={s => setStatus(t, s)}
              busy={busy}
            />
            {t.similar?.length > 0 && <SimilarCases list={t.similar} recordById={recordById} />}
          </div>
        ))}

        {busy && (
          <div className="hp-card" style={{ marginTop: 10 }} data-testid="loading">
            <div className="hp-small">지침서 찾는 중…</div>
            <div className="hp-loading-line" style={{ width: '90%' }} />
            <div className="hp-loading-line" style={{ width: '70%' }} />
            {slow && (
              <button className="hp-btn outline block" style={{ marginTop: 10 }} onClick={() => send()}>
                인터넷이 느려요. 다시 보내기
              </button>
            )}
          </div>
        )}

        {offlineMsg && (
          <div className="hp-card" style={{ marginTop: 10 }}>
            <div className="hp-body">지금은 인터넷이 없어요. 지침서 보기는 돼요.</div>
            <button className="hp-btn outline" style={{ marginTop: 8 }} onClick={() => nav('/helper/manual/SM1038')}>
              <Icon name="BookOpen" /> 지침서 보기
            </button>
          </div>
        )}
        <div style={{ height: 12 }} />
      </div>

      {photos.length > 0 && (
        <div className="hp-thumbs">
          {photos.map((p, i) => (
            <button key={i} onClick={() => setPhotos(ps => ps.filter((_, k) => k !== i))} aria-label="사진 빼기"><img src={p} alt="" /></button>
          ))}
          <span className="hp-small" style={{ alignSelf: 'center' }}>번호판·연락처가 안 나오게 찍어 주세요</span>
        </div>
      )}
      <div className="hp-inputbar">
        <label className="hp-iconbtn" aria-label="사진" aria-disabled={photos.length >= 3}>
          <Icon name="Camera" />
          <input type="file" accept="image/*" capture="environment" multiple style={{ display: 'none' }}
            disabled={photos.length >= 3} onChange={addPhotos} />
        </label>
        <textarea rows={1} value={text} placeholder={online ? '질문을 적어 주세요' : '인터넷 없음 — 질문은 남겨 둘게요'}
          onChange={e => setText(e.target.value)} data-testid="ask-input" />
        <button className={`hp-iconbtn${recording ? ' rec' : ''}`} onClick={toggleMic} aria-label="말하기"><Icon name="Mic" /></button>
        <button className="hp-iconbtn send" onClick={() => send()} disabled={busy || (!text.trim() && !photos.length)} aria-label="보내기" data-testid="ask-send">
          <Icon name="Send" />
        </button>
      </div>
    </div>
  )
}

function AnswerCard({ t, owner, onCite, onToc, onRetry, onStatus, busy }) {
  return (
    <div className="hp-card" style={{ marginTop: 4 }} data-testid="answer-card">
      <div className="hp-row">
        <span className="hp-small hp-grow">지침서 답 {t.mock && <span className="hp-mockflag">모의 답</span>}</span>
        {owner && t.suspect && <span className="hp-tag" style={{ color: '#8E3CB8', background: '#F5EAFB' }} data-testid="suspect-tag"><Icon name="Flag" size={14} />의심</span>}
        <button className="hp-mini" onClick={onRetry} disabled={busy} aria-label="다시 묻기" data-testid="retry"><Icon name="RotateCcw" size={14} />다시 묻기</button>
      </div>
      {t.notFound ? (
        <div style={{ marginTop: 8 }}>
          <div className="hp-notfound" data-testid="not-found">지침서에서는 못 찾았어요.</div>
          <button className="hp-btn outline" style={{ marginTop: 8 }} onClick={onToc}><Icon name="BookOpen" /> 지침서 목차 보기</button>
        </div>
      ) : (
        <>
          <div className="hp-body hp-answer" style={{ marginTop: 8 }}>{t.answer}</div>
          <div className="hp-cites">
            {(t.citations || []).map(c => (
              <button key={`${c.book}-${c.page}`} className="hp-cite" onClick={() => onCite(c)} data-testid="cite">
                <Icon name="FileText" size={16} /> {c.book} · {c.page}쪽 {c.title ? <span style={{ fontWeight: 500 }}>{c.title}</span> : null}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="hp-row" style={{ marginTop: 6, gap: 6 }}>
        <span className="hp-small">해결됐나요?</span>
        <button className={`hp-mini${t.status === 'resolved' ? ' on-green' : ''}`} onClick={() => onStatus('resolved')} data-testid="resolved">해결됐어요</button>
        <button className={`hp-mini${t.status === 'failed' ? ' on-red' : ''}`} onClick={() => onStatus('failed')}>아니요</button>
      </div>
    </div>
  )
}

function SimilarCases({ list, recordById }) {
  return (
    <div style={{ marginTop: 10 }} data-testid="similar">
      <div className="hp-small" style={{ fontWeight: 700, marginBottom: 6 }}>현장 사례 (다른 기사님들 질문)</div>
      {list.map(c => {
        const rec = c.linkedRecordId ? recordById.get(c.linkedRecordId) : null
        return (
          <div key={c.id} className="hp-card" style={{ padding: 12 }}>
            <CaseTags c={c} />
            <div className="hp-body" style={{ marginTop: 6, fontSize: 15 }}>{c.question}</div>
            <div className="hp-small" style={{ marginTop: 2 }}>다른 기사님</div>
            {c.status === 'failed' && <div className="hp-small" style={{ color: '#D70015', fontWeight: 700 }}>이 방법은 안 통했어요</div>}
            {c.senior?.memo && <div className="hp-small" style={{ marginTop: 4 }}>선임 확인: {c.senior.memo}</div>}
            {rec?.solution && <div className="hp-small" style={{ marginTop: 4 }}><Icon name="Link" size={13} /> 정비일지 해결: {rec.solution}</div>}
          </div>
        )
      })}
    </div>
  )
}
