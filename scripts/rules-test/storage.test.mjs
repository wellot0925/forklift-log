// Storage 보안 규칙 시험 (에뮬레이터 전용: npm run test:rules)
//  - Storage 규칙이 Firestore users 문서(firestore.get)를 보고 승인 여부를 판단하므로,
//    Firestore 에뮬레이터(같은 가짜 프로젝트 demo-helper)에 users 를 넣어 두고 시험함
import { test, before, after, beforeEach } from 'node:test'
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { setLogLevel } from 'firebase/firestore'
import { ref, uploadString, uploadBytes, getDownloadURL, getBytes, listAll, deleteObject } from 'firebase/storage'
import { PROJECT, firestoreRulesForTest, storageRules, seedUsers } from './common.mjs'

setLogLevel('error')
const BUCKET = `gs://${PROJECT}.appspot.com`

let env
before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: firestoreRulesForTest() },
    storage: { rules: storageRules() },
  })
})
after(async () => { await env?.cleanup() })

const ok = p => assertSucceeds(p)
const no = p => assertFails(p)
const st = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).storage(BUCKET)
const R = (uid, path) => ref(st(uid), path)

const MB = 1024 * 1024
const jpegDataUrl = bytes => `data:image/jpeg;base64,${Buffer.alloc(bytes, 7).toString('base64')}`
const bytes = n => new Uint8Array(n).fill(7)

beforeEach(async () => {
  await env.clearFirestore()
  await env.clearStorage()
  await env.withSecurityRulesDisabled(async ctx => {
    await seedUsers(ctx.firestore())
    const s = ctx.storage(BUCKET)
    const jpg = { contentType: 'image/jpeg' }
    await uploadBytes(ref(s, 'photos/records/r1/0_1'), bytes(100), jpg)
    await uploadBytes(ref(s, 'photos/records/r1/1_1'), bytes(100), jpg)
    await uploadBytes(ref(s, 'photos/tips/t1/0_1'), bytes(100), jpg)
    await uploadBytes(ref(s, 'manuals/D35S-7/p1.webp'), bytes(100), { contentType: 'image/webp' })
    await uploadBytes(ref(s, 'manuals/D35S-7/index.json'), bytes(10), { contentType: 'application/json' })
    await uploadBytes(ref(s, 'helper/photos/c1/0.jpg'), bytes(100), jpg)
    await uploadBytes(ref(s, 'other/x.jpg'), bytes(100), jpg)
  })
})

// ── 정비일지·정비팁 사진 (photos/**) ────────────────────────────
test('S-1 승인자: 정비일지 사진 올리기(앱처럼 data_url) + 받기 주소 얻기 → 됨', async () => {
  const r = R('alice', 'photos/records/r2/0_123')
  await ok(uploadString(r, jpegDataUrl(50_000), 'data_url'))
  await ok(getDownloadURL(r))
})
test('S-2 승인자: 정비팁 사진 올리기 → 됨', async () => {
  await ok(uploadString(R('alice', 'photos/tips/t2/0_123'), jpegDataUrl(50_000), 'data_url'))
})
test('S-3 승인자: 사진 읽기·폴더 목록(listAll, 기록 지울 때 씀) → 됨', async () => {
  await ok(getBytes(R('bob', 'photos/records/r1/0_1')))
  await ok(listAll(R('bob', 'photos/records/r1')))
})
test('S-4 승인자: 받기 주소(URL)로 사진 지우기(deletePhotos) + 폴더 안 사진 지우기 → 됨', async () => {
  const url = await getDownloadURL(R('alice', 'photos/records/r1/0_1'))
  await ok(deleteObject(ref(st('bob'), url)))
  await ok(deleteObject(R('bob', 'photos/records/r1/1_1')))
})
test('S-5 크기: 앱 압축 상한 2MB·2.9MB → 됨, 3MB·5MB → 거절', async () => {
  await ok(uploadString(R('alice', 'photos/records/r3/0_1'), jpegDataUrl(2 * MB), 'data_url'))
  await ok(uploadBytes(R('alice', 'photos/records/r3/1_1'), bytes(Math.floor(2.9 * MB)), { contentType: 'image/jpeg' }))
  await no(uploadBytes(R('alice', 'photos/records/r3/2_1'), bytes(3 * MB), { contentType: 'image/jpeg' }))
  await no(uploadBytes(R('alice', 'photos/records/r3/3_1'), bytes(5 * MB), { contentType: 'image/jpeg' }))
})
test('S-6 사진 아닌 파일(text/plain·application/pdf·종류 없음) → 거절', async () => {
  await no(uploadBytes(R('alice', 'photos/records/r4/0_1'), bytes(100), { contentType: 'text/plain' }))
  await no(uploadBytes(R('alice', 'photos/records/r4/1_1'), bytes(100), { contentType: 'application/pdf' }))
  await no(uploadBytes(R('alice', 'photos/records/r4/2_1'), bytes(100)))
})
test('S-7 로그인 안 함: 사진 올리기·읽기·목록·지우기 → 거절', async () => {
  await no(uploadString(R(null, 'photos/records/r5/0_1'), jpegDataUrl(1000), 'data_url'))
  await no(getBytes(R(null, 'photos/records/r1/0_1')))
  await no(listAll(R(null, 'photos/records/r1')))
  await no(deleteObject(R(null, 'photos/records/r1/0_1')))
})
test('S-8 승인 대기·거절된 사람: 사진 올리기·읽기·지우기 → 거절', async () => {
  for (const uid of ['pend', 'rej']) {
    await no(uploadString(R(uid, 'photos/records/r6/0_1'), jpegDataUrl(1000), 'data_url'))
    await no(getBytes(R(uid, 'photos/records/r1/0_1')))
    await no(deleteObject(R(uid, 'photos/records/r1/0_1')))
  }
})
test('S-9 users 문서가 없는 로그인 사람(가입 중단 등): 사진 올리기·읽기 → 거절', async () => {
  await no(uploadString(R('ghost', 'photos/records/r7/0_1'), jpegDataUrl(1000), 'data_url'))
  await no(getBytes(R('ghost', 'photos/records/r1/0_1')))
})

// ── 지침서 (manuals/**) ─────────────────────────────────────────
test('S-10 지침서 읽기: 승인자 → 됨', async () => {
  await ok(getBytes(R('alice', 'manuals/D35S-7/p1.webp')))
  await ok(getBytes(R('alice', 'manuals/D35S-7/index.json')))
})
test('S-11 지침서 읽기: 로그인 안 함·승인 대기 → 거절', async () => {
  await no(getBytes(R(null, 'manuals/D35S-7/p1.webp')))
  await no(getBytes(R('pend', 'manuals/D35S-7/p1.webp')))
})
test('S-12 지침서 쓰기·지우기: 승인자·관리자·형 계정 모두 → 거절', async () => {
  await no(uploadBytes(R('alice', 'manuals/D35S-7/p2.webp'), bytes(100), { contentType: 'image/webp' }))
  await no(uploadBytes(R('admin1', 'manuals/D35S-7/p1.webp'), bytes(100), { contentType: 'image/webp' }))
  await no(uploadBytes(R('owner-test-uid', 'manuals/D35S-7/p3.webp'), bytes(100), { contentType: 'image/webp' }))
  await no(deleteObject(R('admin1', 'manuals/D35S-7/p1.webp')))
})

// ── 정비 도우미 질문 사진 (helper/photos/**) ─────────────────────
test('S-13 도우미 질문 사진 읽기: 승인자 → 됨, 로그인 안 함·대기 → 거절', async () => {
  await ok(getBytes(R('bob', 'helper/photos/c1/0.jpg')))
  await no(getBytes(R(null, 'helper/photos/c1/0.jpg')))
  await no(getBytes(R('pend', 'helper/photos/c1/0.jpg')))
})
test('S-14 도우미 질문 사진 쓰기·지우기: 승인자·관리자 → 거절(서버만)', async () => {
  await no(uploadBytes(R('alice', 'helper/photos/c2/0.jpg'), bytes(100), { contentType: 'image/jpeg' }))
  await no(uploadBytes(R('admin1', 'helper/photos/c1/0.jpg'), bytes(100), { contentType: 'image/jpeg' }))
  await no(deleteObject(R('admin1', 'helper/photos/c1/0.jpg')))
})

// ── 그 밖 경로 ─────────────────────────────────────────────────
test('S-15 그 밖 경로(other/·helper/ 바로 밑·맨 위·photosX/) 읽기·쓰기 → 거절(관리자도)', async () => {
  for (const uid of ['alice', 'admin1']) {
    await no(getBytes(R(uid, 'other/x.jpg')))
    await no(uploadBytes(R(uid, 'other/y.jpg'), bytes(100), { contentType: 'image/jpeg' }))
    await no(uploadBytes(R(uid, 'helper/y.jpg'), bytes(100), { contentType: 'image/jpeg' }))
    await no(uploadBytes(R(uid, 'top.jpg'), bytes(100), { contentType: 'image/jpeg' }))
    await no(uploadBytes(R(uid, 'photosX/a.jpg'), bytes(100), { contentType: 'image/jpeg' }))
  }
})
