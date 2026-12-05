// 정비 도우미 화면 공통 조각
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.jsx'
import Icon from './icons.jsx'
import { STATUS, isHelperOwner } from './config.js'
import './helper.css'

export function useHelperAccess() {
  const { user, profile } = useAuth()
  const owner = isHelperOwner(user?.uid)
  return { user, profile, owner, admin: profile?.role === 'admin' }
}

export function HelperHeader({ title, right = null, back = true, onBack }) {
  const nav = useNavigate()
  return (
    <header className="header">
      <div style={{ display: 'flex', alignItems: 'center', minWidth: 44 }}>
        {back && (
          <button className="header-btn" onClick={onBack || (() => nav(-1))} aria-label="뒤로가기">
            <Icon name="ChevronLeft" size={24} />
          </button>
        )}
      </div>
      <h1 className="header-title">{title}</h1>
      <div className="header-right" style={{ minWidth: 44, justifyContent: 'flex-end', paddingRight: 6 }}>{right}</div>
    </header>
  )
}

function NotReady() {
  return (
    <div className="hp-page">
      <HelperHeader title="정비 도우미" />
      <div className="hp-scroll"><p className="hp-empty">정비 도우미는 아직 준비 중이에요.</p></div>
    </div>
  )
}

// 시범 기간: 형 계정만 (S1~S5)
export function HelperGate({ children }) {
  const { owner } = useHelperAccess()
  return owner ? children : <NotReady />
}
// 형 화면(S6~S8): 형 계정 또는 관리자. 이름은 형 계정만 보임(규칙)
export function HelperAdminGate({ children }) {
  const { owner, admin } = useHelperAccess()
  return owner || admin ? children : <NotReady />
}

export function Tag({ kind, label }) {
  const s = STATUS[kind]
  if (!s) return null
  return (
    <span className="hp-tag" style={{ background: s.bg, color: s.fg }}>
      <Icon name={s.icon} size={14} />{label || s.label}
    </span>
  )
}

// 한 사례에 붙는 꼬리표들
export function CaseTags({ c, showSuspect = false }) {
  return (
    <span className="hp-row wrap" style={{ gap: 4 }}>
      {c.senior && <Tag kind="senior" />}
      <Tag kind={c.status || 'unknown'} />
      {c.differs && <Tag kind="differs" />}
      {showSuspect && c.suspect && <Tag kind="suspect" />}
    </span>
  )
}

export function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    <div className="hp-banner" role="status">
      <Icon name="WifiOff" size={18} /> 인터넷 없음 — 지침서 보기만 돼요
    </div>
  )
}

export function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return online
}

const pad = n => String(n).padStart(2, '0')
export function fmtTime(ms) {
  const d = new Date(ms)
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function monthKeyKST(d = new Date()) {
  const k = new Date(d.getTime() + 9 * 3600 * 1000)
  return `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}`
}
