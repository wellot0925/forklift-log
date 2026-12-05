// 정비 도우미 아이콘 — 앱의 다른 화면처럼 직접 그린 SVG (아이콘 패키지 안 씀)
const P = {
  Wrench: <path d="M14.7 6.3a4 4 0 00-5.4 5.4L3.5 17.5a1.5 1.5 0 002.1 2.1l5.8-5.8a4 4 0 005.4-5.4l-2.6 2.6-2.1-.5-.5-2.1 2.6-2.6z" />,
  MessageSquare: <path d="M20 14a2 2 0 01-2 2H8l-4 4V6a2 2 0 012-2h12a2 2 0 012 2v8z" />,
  MessagesSquare: <><path d="M14 10a2 2 0 01-2 2H6l-3 3V5a2 2 0 012-2h7a2 2 0 012 2v5z" /><path d="M18 9h1a2 2 0 012 2v10l-3-3h-6a2 2 0 01-2-2v-1" /></>,
  BookOpen: <><path d="M2 5h6a4 4 0 014 4v11a3 3 0 00-3-3H2V5z" /><path d="M22 5h-6a4 4 0 00-4 4v11a3 3 0 013-3h7V5z" /></>,
  FileText: <><path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9l-6-6z" /><path d="M14 3v6h6M8 13h8M8 17h6" /></>,
  RotateCcw: <><path d="M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.7L3 8" /><path d="M3 3v5h5" /></>,
  Camera: <><path d="M3 9a2 2 0 012-2h1.9l1.6-2.4A1.5 1.5 0 019.8 4h4.4a1.5 1.5 0 011.3.6L17.1 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><circle cx="12" cy="13" r="3.2" /></>,
  Mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></>,
  Send: <><path d="M22 2L11 13" /><path d="M22 2l-7 20-4-9-9-4 20-7z" /></>,
  ChevronLeft: <path d="M15 18l-6-6 6-6" />,
  ChevronRight: <path d="M9 18l6-6-6-6" />,
  ChevronDown: <path d="M6 9l6 6 6-6" />,
  ZoomIn: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M11 8v6M8 11h6" /></>,
  ZoomOut: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M8 11h6" /></>,
  Flag: <><path d="M4 22V4" /><path d="M4 4h12l-2 4 2 4H4" /></>,
  CircleCheck: <><circle cx="12" cy="12" r="9" /><path d="M8.5 12.5l2.3 2.3 4.7-5" /></>,
  CircleX: <><circle cx="12" cy="12" r="9" /><path d="M15 9l-6 6M9 9l6 6" /></>,
  CircleHelp: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 014.8.9c0 1.7-2.4 2.2-2.4 3.6M12 17h.01" /></>,
  TriangleAlert: <><path d="M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  UserCheck: <><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0114 0M16 11l2 2 4-4" /></>,
  Link: <><path d="M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7" /></>,
  ClipboardCopy: <><rect x="8" y="3" width="8" height="4" rx="1" /><path d="M16 5h2a2 2 0 012 2v13a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h2M9 14h6M12 11v6" /></>,
  Zap: <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />,
  Droplets: <path d="M12 3s-6 6.5-6 11a6 6 0 0012 0c0-4.5-6-11-6-11z" />,
  Disc: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3" /></>,
  Navigation: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2" /><path d="M12 3v7M5 16l5.3-3M19 16l-5.3-3" /></>,
  KeyRound: <><circle cx="8" cy="15" r="4" /><path d="M10.8 12.2L20 3M16 7l3 3M14 9l2 2" /></>,
  SquarePen: <><path d="M12 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2v-6" /><path d="M18.4 2.6a2 2 0 012.9 2.9L12 15l-4 1 1-4 9.4-9.4z" /></>,
  WifiOff: <><path d="M2 2l20 20M8.5 16.5a5 5 0 017 0M5 12.9a10 10 0 015.2-2.8M19 12.9a10 10 0 00-2.3-1.6M2 8.8a15 15 0 014.2-2.7M22 8.8A15 15 0 0010.7 5M12 20h.01" /></>,
  Download: <><path d="M12 3v12M7 10l5 5 5-5" /><path d="M4 21h16" /></>,
  List: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  BarChart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  Type: <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  Check: <path d="M5 13l4 4L19 7" />,
  X: <path d="M18 6L6 18M6 6l12 12" />,
  Car: <><rect x="3" y="10" width="18" height="7" rx="2" /><path d="M5 10l2-4h10l2 4M7 17v2M17 17v2" /></>,
}

export default function Icon({ name, size = 20, strokeWidth = 2, style, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0, ...style }} className={className} aria-hidden="true">
      {P[name] || null}
    </svg>
  )
}
