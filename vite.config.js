import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const APP_VERSION = String(Date.now())

// 빌드마다 고유한 버전을 dist/version.json으로 내보내, 배포된 앱이 최신인지
// 클라이언트에서 폴링해 확인할 수 있게 함 (useAppUpdate.jsx 참고)
function emitVersionFile() {
  return {
    name: 'emit-version-file',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: APP_VERSION }),
      })
    },
  }
}

// 가짜 데이터 모드(`vite --mode mock`): firebase/* 대신 src/mock/* 를 씀 → 운영 Firebase 접속 0.
const MOCK_OWNER_UID = 'mock-hyung'
const mockAlias = ['app', 'firestore', 'auth', 'storage'].map(name => ({
  find: new RegExp(`^firebase/${name}$`),
  replacement: fileURLToPath(new URL(`./src/mock/${name === 'firestore' ? 'firestore' : name}.js`, import.meta.url)),
}))

export default defineConfig(({ mode }) => ({
  plugins: [react(), emitVersionFile()],
  resolve: { alias: mode === 'mock' ? mockAlias : [] },
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __MOCK_MODE__: JSON.stringify(mode === 'mock'),
    // 정비 도우미 시범 계정(형). Vercel 환경변수 HELPER_OWNER_UID 를 빌드 때 넣음. 비어 있으면 아무에게도 안 보임.
    __HELPER_OWNER_UID__: JSON.stringify(mode === 'mock' ? MOCK_OWNER_UID : (process.env.HELPER_OWNER_UID || '').trim()),
  },
  server: {
    // 로컬 개발 중 /api/* 요청을 scripts/dev-api-server.mjs(`npm run dev:api`)로 전달
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
}))
