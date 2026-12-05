// S4. 지침서 목차 (/helper/manual/:book) — 책 고르기, 자주 찾는 곳, 장 → 절 접고 펴기
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Icon from '../../helper/icons.jsx'
import { BOOKS, QUICK_LINKS } from '../../helper/config.js'
import { HelperGate, HelperHeader, OfflineBanner } from '../../helper/ui.jsx'
import { useToc } from './useToc.js'
import Spinner from '../../components/Spinner.jsx'

export default function ManualToc() {
  return <HelperGate><Inner /></HelperGate>
}

function Inner() {
  const nav = useNavigate()
  const { book = 'SM1038' } = useParams()
  const { toc, err } = useToc()
  const [open, setOpen] = useState(null)
  const info = toc?.books.find(b => b.book === book)

  // 책갈피를 장(가장 얕은 단계)과 그 아래 절로 묶음
  const chapters = useMemo(() => {
    if (!info) return []
    const top = Math.min(...info.toc.map(t => t.level))
    const out = []
    for (const t of info.toc) {
      if (t.level === top || !out.length) out.push({ ...t, subs: [] })
      else if (t.level === top + 1) out[out.length - 1].subs.push(t)
    }
    return out
  }, [info])

  return (
    <div className="hp-page page-sub">
      <HelperHeader title="지침서 목차" />
      <OfflineBanner />
      <div className="hp-scroll">
        <div className="hp-chips">
          {BOOKS.map(b => (
            <button key={b.book} className={`hp-chip${b.book === book ? ' on' : ''}`} onClick={() => nav(`/helper/manual/${b.book}`, { replace: true })}>
              {b.label}
            </button>
          ))}
        </div>
        <p className="hp-small" style={{ marginTop: 6 }}>{BOOKS.find(b => b.book === book)?.sub}{info ? ` · ${info.pages}쪽` : ''}</p>

        <div className="hp-section-title">자주 찾는 곳</div>
        <div className="hp-quick">
          {QUICK_LINKS.map(q => (
            <button key={q.key} onClick={() => nav(`/helper/manual/${q.book}/${q.page}`)} data-testid={`quick-${q.key}`}>
              <Icon name={q.icon} size={22} /> {q.label}
            </button>
          ))}
        </div>

        <div className="hp-section-title">목차</div>
        {err && <p className="hp-empty">{err}</p>}
        {!toc && !err && <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><Spinner /></div>}
        {chapters.map((c, i) => (
          <div key={i}>
            <button className="hp-toc-item" onClick={() => (c.subs.length ? setOpen(open === i ? null : i) : nav(`/helper/manual/${book}/${c.page}`))}>
              <span className="hp-grow">{c.title}</span>
              <span className="hp-small">{c.page}쪽</span>
              {c.subs.length > 0 && <Icon name={open === i ? 'ChevronDown' : 'ChevronRight'} size={18} />}
            </button>
            {open === i && (
              <>
                <button className="hp-toc-item sub" onClick={() => nav(`/helper/manual/${book}/${c.page}`)}>
                  <span className="hp-grow">이 장 처음부터</span><span className="hp-small">{c.page}쪽</span>
                </button>
                {c.subs.map((s, k) => (
                  <button key={k} className="hp-toc-item sub" onClick={() => nav(`/helper/manual/${book}/${s.page}`)}>
                    <span className="hp-grow">{s.title}</span><span className="hp-small">{s.page}쪽</span>
                  </button>
                ))}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
