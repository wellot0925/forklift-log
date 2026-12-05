// 정비 도우미 화면 시험 (가짜 데이터 모드에서 playwright 로 직접 눌러 봄)
// 준비: npm run dev:api:mock  +  npm run dev:mock  (운영 Firebase 접속 0)
// 실행: PW_MODULE=<playwright index.mjs 경로> node scripts/helper-test/e2e.mjs [캡처 폴더]
// 캡처에는 지침서 쪽 그림이 찍히므로 git 밖(manual-helper)에 저장한다.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const pwPath = process.env.PW_MODULE
const { chromium } = await import(pwPath ? pathToFileURL(pwPath).href : 'playwright')
const BASE = process.env.BASE_URL || 'http://localhost:5199'
const OUT = process.argv[2] || 'C:\\Users\\lover\\psc\\manual-helper\\captures_1206'
fs.mkdirSync(OUT, { recursive: true })

const results = []
const check = (name, ok, note = '') => { results.push({ name, ok: Boolean(ok), note }); console.log(`${ok ? '✅' : '❌'} ${name}${note ? ` — ${note}` : ''}`) }
const DAY = 86400000

const browser = await chromium.launch()

async function newPage(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ko-KR' })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  const page = await ctx.newPage()
  page.on('pageerror', e => console.log('  [화면 오류]', e.message))
  return page
}
// 화면 넘어갈 때 흐려졌다 나타나는 효과가 끝난 뒤에 찍음
const shot = async (page, name) => {
  await page.waitForTimeout(600)
  return page.screenshot({ path: path.join(OUT, `${name}.png`), animations: 'disabled' })
}

async function login(page, username) {
  await page.goto(BASE + '/')
  await page.evaluate(() => localStorage.removeItem('mock_auth_uid'))
  await page.goto(BASE + '/')
  await page.fill('#login-username', username)
  await page.fill('#login-password', 'test1234')
  await page.click('button[type=submit]')
  await page.waitForSelector('.tab-bar', { timeout: 10000 })
}
async function reset(page) {
  await page.goto(BASE + '/')
  await page.evaluate(() => { localStorage.clear() })
}

// ── 1. 형 계정 (390×844) ─────────────────────────────────────────
const p = await newPage(390, 844)
await reset(p)
await login(p, 'hyung')
await p.waitForTimeout(500)
check('홈에 [🔧 정비 도우미] 보임 (형 계정)', await p.getByText('🔧 정비 도우미').isVisible())
await shot(p, '01_홈_형계정_390')

// 옛 기록 보기
await p.goto(BASE + '/records')
await p.waitForSelector('.record-card')
check('옛 기록 목록에 기기 닉네임 그대로 보임', await p.getByText('현장닉네임').first().isVisible())
await shot(p, '02_작업일지목록_옛기록_390')
await p.goto(BASE + '/detail/old-rec-1')
await p.waitForSelector('.detail-model-name')
check('옛 기록 상세: 닉네임 보이고 차 번호 칸 없음', (await p.getByText('현장닉네임').isVisible()) && (await p.locator('.detail-unit-row').count()) === 0)
await shot(p, '03_옛기록상세_390')

// 7일 지난 질문(연결되면 안 됨)을 미리 넣어 둠
await p.evaluate(({ DAY }) => {
  const now = Date.now()
  window.__mockdb.put('helperCases', 'old-case-8d', { model: 'D35S-7', threadId: 't-old', askedAt: now - 8 * DAY, question: '8일 전 질문(연결 안 돼야 함)', answer: '', notFound: true, citations: [], opened: [], status: 'unknown', suspect: false, differs: false, linkedRecordId: null, senior: null, unitNo: '12호기' })
  window.__mockdb.put('helperCaseOwners', 'old-case-8d', { askerUid: 'mock-hyung', askerName: '김형', askedAt: now - 8 * DAY, model: 'D35S-7', unitNo: '12호기' })
}, { DAY })

// S1
await p.click('text=🔧 정비 도우미').catch(async () => { await p.goto(BASE + '/'); await p.click('text=🔧 정비 도우미') })
await p.waitForSelector('[data-testid="model-D35S-7"]')
check('S1 모델 고르기 화면', true)
await shot(p, '04_S1_도우미첫화면_390')

// S2 질문 → 모의 답 → 근거 쪽
await p.click('text=질문하기')
await p.fill('#hp-unit', '12호기')
await p.fill('[data-testid="ask-input"]', '브레이크 에어빼기 순서 알려줘')
await p.click('[data-testid="ask-send"]')
await p.waitForSelector('[data-testid="answer-card"]', { timeout: 20000 })
const cites = await p.locator('[data-testid="cite"]').count()
check('질문 → 모의 답 + 근거 쪽 버튼', cites > 0, `근거 쪽 ${cites}개`)
check('답에 "모의 답" 표시', await p.locator('.hp-mockflag').first().isVisible())
await shot(p, '05_S2_모의답_390')

await p.locator('[data-testid="cite"]').first().click()
await p.waitForSelector('[data-testid="page-img"]', { timeout: 15000 })
check('근거 쪽 열기 → S3 쪽 그림 보임', await p.locator('[data-testid="page-img"]').isVisible())
await shot(p, '06_S3_쪽보기_390')
await p.click('[data-testid="text-toggle"]')
await p.waitForSelector('[data-testid="page-text"]')
check('S3 글로 보기', (await p.locator('[data-testid="page-text"]').innerText()).length > 20)
await shot(p, '07_S3_글로보기_390')
await p.click('[data-testid="text-toggle"]')
await p.click('[data-testid="next-page"]')
await p.waitForTimeout(800)
check('S3 다음 쪽 넘기기', /쪽/.test(await p.locator('.header-title').innerText()))
await p.goBack()
await p.waitForSelector('[data-testid="answer-card"]', { timeout: 10000 }).catch(() => {})
if (!(await p.locator('[data-testid="answer-card"]').count())) {
  await p.goto(BASE + '/helper/mine'); await p.waitForSelector('[data-testid="mine-card"]'); await p.locator('[data-testid="mine-card"] button').first().click()
  await p.waitForSelector('[data-testid="answer-card"]')
}

// 못 찾았어요
await p.fill('[data-testid="ask-input"]', '지게차 렌탈 요금이 얼마예요')
await p.click('[data-testid="ask-send"]')
await p.waitForFunction(() => document.querySelectorAll('[data-testid="answer-card"]').length >= 2, null, { timeout: 20000 })
check('지침서에 없는 질문 → "지침서에서는 못 찾았어요"', await p.locator('[data-testid="not-found"]').last().isVisible())
await shot(p, '08_S2_못찾았어요_390')

// 다시 묻기 → 앞 질문 의심
await p.locator('[data-testid="retry"]').first().click()
await p.waitForFunction(() => document.querySelectorAll('[data-testid="answer-card"]').length >= 3, null, { timeout: 20000 })
await p.waitForTimeout(300)
check('다시 묻기 → 앞 질문에 "의심" 표시', await p.locator('[data-testid="suspect-tag"]').first().isVisible())
await shot(p, '09_S2_다시묻기_의심_390')
await p.locator('[data-testid="resolved"]').last().click()

// 정비일지 새로 쓰기 (차 번호·작성자 이름) → 7일 안 질문 자동 연결
await p.goto(BASE + '/write')
await p.waitForSelector('[data-testid="author-name"]')
check('쓰기 화면 작성자 = 로그인 이름(김형)', (await p.locator('[data-testid="author-name"]').innerText()).includes('김형'))
await p.click('.model-picker-trigger')
await p.fill('.model-modal-search input', 'D35S-7')
await p.locator('.model-grid-btn', { hasText: /^D35S-7$/ }).first().click()
await p.fill('#f-unit', '12 호기')
await p.fill('#f-symptoms', '브레이크 페달이 푹 들어감')
await p.fill('#f-solution', '에어빼기 후 정상')
await shot(p, '10_정비일지쓰기_차번호_390')
await p.click('button[type=submit][form="write-form"]')
await p.waitForURL(/\/detail\//, { timeout: 10000 })
await p.waitForTimeout(1200)
check('저장 후 상세: 작성자 이름·차 번호', (await p.getByText('김형').first().isVisible()) && (await p.locator('.detail-unit-row').isVisible()))
await shot(p, '11_새기록상세_390')
const linkInfo = await p.evaluate(() => {
  const d = window.__mockdb.raw()
  return Object.entries(d.helperCases).map(([id, c]) => ({ id, linked: Boolean(c.linkedRecordId) }))
})
const recent = linkInfo.filter(x => x.id !== 'old-case-8d')
check('7일 안 같은 모델·같은 차 번호 질문 → 정비일지 자동 연결', recent.length > 0 && recent.every(x => x.linked), `${recent.filter(x => x.linked).length}/${recent.length}건 연결 (차 번호 "12호기" ↔ "12 호기")`)
check('8일 전 질문은 연결 안 됨', linkInfo.find(x => x.id === 'old-case-8d')?.linked === false)

// 목록 카드·차 번호 검색
await p.goto(BASE + '/records')
await p.waitForSelector('.record-card')
await p.fill('.home-search-input', '12호기')
await p.waitForTimeout(300)
check('작업일지 차 번호로 검색', (await p.locator('.record-card').count()) === 1)
await shot(p, '12_목록_차번호검색_390')

// S5 내 질문 기록
await p.goto(BASE + '/helper/mine')
await p.waitForSelector('[data-testid="mine-card"]')
check('S5 내 질문 기록 + 정비일지 연결 표시', (await p.locator('[data-testid="linked"]').count()) > 0)
await shot(p, '13_S5_내질문_390')

// S4 목차
await p.goto(BASE + '/helper/manual/SM1038')
await p.waitForSelector('.hp-toc-item')
check('S4 목차·바로가기', (await p.locator('.hp-toc-item').count()) > 5)
await shot(p, '14_S4_목차_390')
await p.click('[data-testid="quick-elec"]')
await p.waitForSelector('[data-testid="page-img"]', { timeout: 15000 })
await shot(p, '15_S3_전기회로도_390')

// S6 형 화면: 이름 보임
await p.goto(BASE + '/helper/admin')
await p.waitForSelector('[data-testid="admin-card"]')
const askers = await p.locator('[data-testid="asker"]').allInnerTexts()
check('S6 형 계정: 질문자 이름(김형) 보임', askers.some(a => a.includes('김형')))
await shot(p, '16_S6_형계정_이름보임_390')
await p.locator('.hp-check').first().click()
await p.locator('.hp-check').nth(1).click()
await p.click('text=물어볼 목록에 넣기')
await p.waitForSelector('[data-testid="kakao-preview"]')
const kakao = await p.locator('[data-testid="kakao-preview"]').innerText()
check('S7 카톡용 글에 질문자 이름 없음', !kakao.includes('김형') && kakao.includes('[정비 도우미 확인 부탁]'))
await p.locator('.hp-chip', { hasText: '다름' }).first().click()
await p.locator('input[placeholder^="메모"]').first().fill('실제로는 브레이크 오일 먼저 확인')
await p.locator('input[placeholder^="누구"]').first().fill('선임 박')
await p.locator('button', { hasText: /^저장$/ }).first().click()
await p.waitForTimeout(500)
check('S7 선임 답 저장 → 선임 확인 꼬리표', await p.locator('.hp-tag', { hasText: '선임 확인' }).first().isVisible())
await shot(p, '17_S7_물어볼목록_390')
await p.goto(BASE + '/helper/admin/usage')
await p.waitForSelector('[data-testid="usage"]')
check('S8 사용량 표시', (await p.locator('[data-testid="usage"]').innerText()).includes('질문'))
await shot(p, '18_S8_사용량_390')

// 화면 크기별 캡처 (360×740, 1280×800)
for (const [w, h] of [[360, 740], [1280, 800]]) {
  // 같은 브라우저(같은 가짜 데이터)에서 화면 크기만 바꿈
  const q = p
  await q.setViewportSize({ width: w, height: h })
  await q.goto(BASE + '/')
  await q.waitForSelector('.tab-bar')
  await shot(q, `20_홈_${w}`)
  await q.goto(BASE + '/helper/mine')
  await q.waitForSelector('[data-testid="mine-card"]')
  await q.locator('[data-testid="mine-card"] button').first().click()
  await q.waitForSelector('[data-testid="answer-card"]')
  await shot(q, `21_S2_답_${w}`)
  await q.goto(BASE + '/helper/manual/SM1038/334')
  await q.waitForSelector('[data-testid="page-img"]', { timeout: 15000 })
  await shot(q, `22_S3_쪽보기_${w}`)
  await q.goto(BASE + '/helper/admin')
  await q.waitForSelector('[data-testid="admin-card"]')
  await shot(q, `23_S6_${w}`)
  await q.goto(BASE + '/write')
  await q.waitForSelector('#f-unit')
  await shot(q, `24_정비일지쓰기_${w}`)
  check(`화면 크기 ${w}×${h} 캡처`, true)
}
await p.setViewportSize({ width: 390, height: 844 })

// ── 2. 다른 관리자 계정: 도우미 안 보임, S6 이름은 "기사님" ─────────────
await login(p, 'admin2')
await p.waitForTimeout(400)
check('다른 관리자 홈: 정비 도우미 버튼 안 보임', (await p.getByText('🔧 정비 도우미').count()) === 0)
await p.goto(BASE + '/helper')
check('다른 관리자 /helper: "준비 중"', await p.getByText('아직 준비 중이에요').waitFor({ timeout: 8000 }).then(() => true, () => false))
await shot(p, '29_도우미_다른관리자_준비중_390')
await p.goto(BASE + '/helper/admin')
await p.waitForSelector('[data-testid="admin-card"]')
const askers2 = await p.locator('[data-testid="asker"]').allInnerTexts()
check('다른 관리자 S6: 이름 대신 "기사님"', askers2.length > 0 && askers2.every(a => a.startsWith('기사님') && !a.includes('김형')))
await shot(p, '30_S6_다른관리자_기사님_390')

// ── 3. 일반 기사 계정 ────────────────────────────────────────────
await login(p, 'gisa1')
await p.waitForTimeout(400)
check('기사 홈: 정비 도우미 버튼 안 보임', (await p.getByText('🔧 정비 도우미').count()) === 0)
await shot(p, '31_홈_기사계정_390')
await p.goto(BASE + '/records')
await p.waitForSelector('.record-card')
check('기사 계정 목록: 새 기록 작성자 이름·차 번호 보임', (await p.getByText('김형').first().isVisible()) && (await p.locator('.unit-badge').first().isVisible()))
await shot(p, '32_목록_기사계정_390')
await p.goto(BASE + '/helper/admin')
check('기사 계정 /helper/admin(형 화면): "준비 중"으로 막힘', await p.getByText('아직 준비 중이에요').waitFor({ timeout: 8000 }).then(() => true, () => false))

await browser.close()
fs.writeFileSync(path.join(OUT, 'e2e_result.json'), JSON.stringify(results, null, 1))
const bad = results.filter(r => !r.ok).length
console.log(`\n합계 ${results.length - bad}/${results.length} 통과`)
process.exit(bad ? 1 : 0)
