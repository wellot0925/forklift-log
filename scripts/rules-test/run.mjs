// 보안 규칙(Firestore·Storage) 에뮬레이터 시험을 한 번에 돌리는 스크립트.
//   npm run test:rules
//
// 지키는 것:
//  - 운영 Firebase 에 절대 안 닿게: 가짜 프로젝트 demo-helper 로만 에뮬레이터를 띄움(demo- 로 시작하면
//    Firebase 도구가 실제 프로젝트에 연결하지 않음). firebase login 정보도 쓰지 않음.
//  - 다른 앱(지게차관리 등)이 쓰는 기본 포트(8080·9099·9199·4400·4000 등)를 피함. 정해 둔 포트가 이미
//    쓰이고 있으면 빈 포트를 골라서 씀.
//  - JAVA_HOME·PATH 는 이 스크립트가 띄우는 프로그램에만 넣음(시스템 환경변수는 안 바꿈).
//  - 에뮬레이터 로그(firebase-debug.log 등)는 scripts/rules-test 폴더에 생기고 끝나면 지움(.gitignore 에도 있음) → 저장소에 안 남음.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const PROJECT = 'demo-helper'

// ── Java 찾기 (이 실행 안에서만 씀) ─────────────────────────────
const javaCandidates = [
  process.env.RULES_TEST_JAVA_HOME,
  join(homedir(), 'psc', 'tools', 'jdk21'),
  process.env.JAVA_HOME,
].filter(Boolean)
const javaHome = javaCandidates.find(p => existsSync(join(p, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')))
const env = { ...process.env }
if (javaHome) {
  env.JAVA_HOME = javaHome
  env.PATH = `${join(javaHome, 'bin')}${process.platform === 'win32' ? ';' : ':'}${env.PATH || env.Path || ''}`
  if (env.Path) delete env.Path // Windows 에서 PATH/Path 두 개가 섞이지 않게
  console.log(`[rules-test] Java: ${javaHome}`)
} else {
  console.log('[rules-test] 정해 둔 Java 폴더가 없어 PATH 의 java 를 씀 (RULES_TEST_JAVA_HOME 으로 지정 가능)')
}

// ── 포트 고르기 ────────────────────────────────────────────────
const isFree = port => new Promise(res => {
  const s = createServer()
  s.once('error', () => res(false))
  s.once('listening', () => s.close(() => res(true)))
  s.listen(port, '127.0.0.1')
})
const taken = new Set()
async function pickPort(preferred) {
  for (let p = preferred; p < preferred + 200; p++) {
    if (taken.has(p)) continue
    if (await isFree(p)) { taken.add(p); return p }
  }
  throw new Error(`빈 포트를 못 찾음 (${preferred} 근처)`)
}

const template = JSON.parse(readFileSync(join(HERE, 'firebase.test.json'), 'utf8'))
const emu = structuredClone(template.emulators)
for (const key of ['auth', 'firestore', 'storage', 'hub', 'logging']) {
  const want = emu[key].port
  emu[key].port = await pickPort(want)
  if (emu[key].port !== want) console.log(`[rules-test] ${key} 포트 ${want} 사용 중 → ${emu[key].port} 로 바꿈`)
}
emu.firestore.websocketPort = await pickPort(emu.firestore.websocketPort)

// 임시 폴더에 실제로 쓸 설정을 만듦(규칙 파일은 저장소 루트의 것을 절대 경로로 가리킴)
const work = mkdtempSync(join(tmpdir(), 'fl-rules-test-'))
const config = {
  firestore: { rules: join(ROOT, 'firestore.rules') },
  storage: { rules: join(ROOT, 'storage.rules') },
  emulators: emu,
}
const configPath = join(work, 'firebase.json')
writeFileSync(configPath, JSON.stringify(config, null, 2))

// 시험 파일 경로는 띄어쓰기 없는 상대 경로로 넘김(Windows 따옴표 문제 피함) — 아래 cwd 를 이 폴더로 둠
const inner = 'node --test --test-concurrency=1 firestore.test.mjs storage.test.mjs'
const args = [
  'emulators:exec',
  '--config', `"${configPath}"`,
  '--project', PROJECT,
  '--only', 'auth,firestore,storage',
  `"${inner}"`,
]
console.log(`[rules-test] firebase ${args.join(' ')}`)

// cwd = 이 폴더(시험 파일 위치). 로그 파일이 여기 생기면 끝나고 지움(.gitignore 에도 넣어 둠).
const LOGS = ['firebase-debug.log', 'firestore-debug.log', 'storage-debug.log', 'ui-debug.log', 'database-debug.log', 'pubsub-debug.log']
const child = spawn(['firebase', ...args].join(' '), { cwd: HERE, env, shell: true, stdio: 'inherit' })
child.on('exit', code => {
  for (const f of LOGS) { try { rmSync(join(HERE, f), { force: true }) } catch { /* 무시 */ } }
  try { rmSync(work, { recursive: true, force: true }) } catch { /* 임시 폴더라 못 지워도 괜찮음 */ }
  process.exit(code ?? 1)
})
