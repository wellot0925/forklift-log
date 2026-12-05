// 정비 도우미 화면 쪽 설정
/* global __HELPER_OWNER_UID__, __MOCK_MODE__ */
export const HELPER_OWNER_UID = typeof __HELPER_OWNER_UID__ !== 'undefined' ? __HELPER_OWNER_UID__ : ''
export const MOCK_MODE = typeof __MOCK_MODE__ !== 'undefined' && __MOCK_MODE__

// 질문 뒤 며칠 안에 쓴 정비일지를 그 질문에 자동 연결할지 (형이 정함: 7일). 이 값 하나만 바꾸면 됨.
export const LINK_DAYS = 7

// 시범 기간: 형 계정 하나에게만 보임. 값이 비어 있으면 아무에게도 안 보임.
export const isHelperOwner = uid => Boolean(HELPER_OWNER_UID) && uid === HELPER_OWNER_UID

export const HELPER_MODELS = [
  { model: 'D35S-7', ready: true, books: '정비지침서 2권·엔진 1권' },
  { model: 'D50S-7', ready: false },
  { model: 'G35S-7', ready: false },
]

export const BOOKS = [
  { book: 'SM1038', label: 'SM1038', sub: '차체 (2022판, 기본)' },
  { book: 'SM1008', label: 'SM1008', sub: '차체 옛 판' },
  { book: 'SM1000', label: 'SM1000 엔진', sub: 'D34 엔진' },
]

// 지침서 목차의 "자주 찾는 곳" (목차색인_D35S-7.md 기준, PDF 쪽 번호)
export const QUICK_LINKS = [
  { key: 'elec', label: '전기회로도', icon: 'Zap', book: 'SM1038', page: 396 },
  { key: 'hyd', label: '유압회로도', icon: 'Droplets', book: 'SM1038', page: 395 },
  { key: 'diag', label: '고장진단·에러코드', icon: 'TriangleAlert', book: 'SM1000', page: 54 },
  { key: 'brake', label: '브레이크', icon: 'Disc', book: 'SM1038', page: 322 },
  { key: 'steer', label: '조향', icon: 'Navigation', book: 'SM1038', page: 286 },
  { key: 'start', label: '엔진 시동', icon: 'KeyRound', book: 'SM1000', page: 15 },
]

export const STATUS = {
  resolved: { label: '해결됨', bg: '#E8F8EC', fg: '#1E8E3E', icon: 'CircleCheck' },
  failed: { label: '안 통함', bg: '#FFEBEA', fg: '#D70015', icon: 'CircleX' },
  unknown: { label: '모름', bg: '#F0F0F6', fg: '#5A5A72', icon: 'CircleHelp' },
  differs: { label: '지침서와 다름', bg: '#FFF4E5', fg: '#B25E00', icon: 'TriangleAlert' },
  suspect: { label: '의심', bg: '#F5EAFB', fg: '#8E3CB8', icon: 'Flag' },
  senior: { label: '선임 확인', bg: '#E5F1FF', fg: '#0062CC', icon: 'UserCheck' },
}

export const normUnit = s => String(s || '').toUpperCase().replace(/[\s\-_.]/g, '')
