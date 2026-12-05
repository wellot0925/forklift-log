// S3. 지침서 쪽 보기 (/helper/manual/:book/:page[?case=사례id])
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Icon from '../../helper/icons.jsx'
import { fetchPageImage, fetchPageText } from '../../helper/api.js'
import { markOpened } from '../../helper/cases.js'
import { HelperGate, HelperHeader } from '../../helper/ui.jsx'
import { useToc } from './useToc.js'
import Spinner from '../../components/Spinner.jsx'

export default function ManualPage() {
  return <HelperGate><Inner /></HelperGate>
}

function Inner() {
  const nav = useNavigate()
  const { book, page } = useParams()
  const [params] = useSearchParams()
  const caseId = params.get('case')
  const n = Number(page)
  const { toc } = useToc()
  const info = toc?.books.find(b => b.book === book)
  const total = info?.pages || 0
  const chapter = info?.chapters?.[n - 1] || ''

  const [img, setImg] = useState(null)
  const [err, setErr] = useState('')
  const [zoom, setZoom] = useState(1)
  const [textMode, setTextMode] = useState(false)
  const [pageText, setPageText] = useState(null)
  const [kind, setKind] = useState('')
  const opened = useRef(new Set())
  const pinch = useRef(null)

  useEffect(() => {
    let alive = true
    setImg(null); setErr(''); setPageText(null)
    fetchPageImage(book, n).then(u => alive && setImg(u)).catch(e => alive && setErr(e.message))
    fetchPageText(book, n).then(t => {
      if (!alive) return
      setPageText(t); setKind(t.kind)
      setZoom(/회로도/.test(t.kind) ? 2 : 1) // 회로도는 2배로 시작
    }).catch(() => {})
    return () => { alive = false }
  }, [book, n])

  // 근거 쪽을 눌러 봤다는 기록 (형 화면 S6 에서 봄)
  useEffect(() => {
    const key = `${caseId}:${book}:${n}`
    if (!caseId || opened.current.has(key)) return
    opened.current.add(key)
    markOpened(caseId, book, n).catch(() => {})
  }, [caseId, book, n])

  const go = d => {
    const next = n + d
    if (next < 1 || (total && next > total)) return
    nav(`/helper/manual/${book}/${next}${caseId ? `?case=${caseId}` : ''}`, { replace: true })
  }
  const z = d => setZoom(v => Math.min(4, Math.max(1, Math.round((v + d) * 2) / 2)))

  const onTouchStart = e => {
    if (e.touches.length === 2) {
      const [a, b] = e.touches
      pinch.current = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zoom }
    }
  }
  const onTouchMove = e => {
    if (e.touches.length === 2 && pinch.current) {
      const [a, b] = e.touches
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
      setZoom(Math.min(4, Math.max(1, pinch.current.z * d / pinch.current.d)))
    }
  }

  return (
    <div className="hp-page page-sub">
      <HelperHeader
        title={`${book} · ${n}${total ? ` / ${total}` : ''}쪽`}
        right={
          <button className="hp-btn plain" style={{ height: 36, padding: '0 10px' }} onClick={() => setTextMode(v => !v)} data-testid="text-toggle">
            <Icon name={textMode ? 'FileText' : 'Type'} size={18} /> {textMode ? '그림 보기' : '글로 보기'}
          </button>
        }
      />
      <div className="hp-row" style={{ padding: '8px 12px', background: 'var(--bg-card)', borderBottom: '1px solid var(--divider)' }}>
        <span className="hp-small hp-grow">{chapter || ' '}{pageText?.topic ? ` · ${pageText.topic}` : ''}</span>
        {!textMode && <>
          <button className="hp-iconbtn" onClick={() => z(-0.5)} aria-label="작게"><Icon name="ZoomOut" /></button>
          <button className="hp-iconbtn" onClick={() => z(0.5)} aria-label="크게"><Icon name="ZoomIn" /></button>
        </>}
      </div>
      {/회로도/.test(kind) && !textMode && (
        <div className="hp-banner">회로도예요. 폰을 가로로 돌리면 더 잘 보여요. (두 손가락으로 확대)</div>
      )}

      {textMode ? (
        <div className="hp-scroll" style={{ padding: 0 }}>
          <div className="hp-pagetext" data-testid="page-text">{pageText?.text || '이 쪽은 글이 거의 없어요. 그림으로 봐 주세요.'}</div>
        </div>
      ) : (
        <div className="hp-viewer" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={() => { pinch.current = null }}>
          {err ? <p className="hp-empty" style={{ color: '#fff' }}>{err}</p>
            : img ? <img src={img} alt={`${book} ${n}쪽`} data-testid="page-img" style={{ width: `${zoom * 100}%` }} />
              : <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><Spinner size="lg" /></div>}
        </div>
      )}

      <div className="hp-viewer-bar">
        <button className="hp-btn plain" onClick={() => go(-1)} disabled={n <= 1}><Icon name="ChevronLeft" /> 앞 쪽</button>
        <button className="hp-btn plain" onClick={() => nav(`/helper/manual/${book}`)}><Icon name="List" /> 목차</button>
        <button className="hp-btn plain" onClick={() => go(1)} disabled={Boolean(total) && n >= total} data-testid="next-page">다음 쪽 <Icon name="ChevronRight" /></button>
      </div>
    </div>
  )
}
