import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { useEffect, useState, lazy, Suspense } from 'react'
import { ThemeProvider } from './hooks/useTheme.jsx'
import { RecordsProvider } from './hooks/useRecords.jsx'
import { TipsProvider } from './hooks/useTips.jsx'
import { AdminSettingsProvider } from './hooks/useAdminSettings.jsx'
import { AuthProvider, useAuth } from './hooks/useAuth.jsx'
import { UsersProvider } from './hooks/useUsers.jsx'
import { ToastProvider } from './hooks/useToast.jsx'
import { LightboxProvider } from './hooks/useLightbox.jsx'
import { useAppUpdate } from './hooks/useAppUpdate.jsx'
import TabBar from './components/TabBar.jsx'
import UpdateBanner from './components/UpdateBanner.jsx'
import LoginPage from './pages/LoginPage.jsx'
import SignupPage from './pages/SignupPage.jsx'
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx'
import PendingApprovalPage from './pages/PendingApprovalPage.jsx'
import Spinner from './components/Spinner.jsx'
import HomePage from './pages/HomePage.jsx'
import RecordsPage from './pages/RecordsPage.jsx'
import WritePage from './pages/WritePage.jsx'
import DetailPage from './pages/DetailPage.jsx'
import TipPage from './pages/TipPage.jsx'
import TipDetailPage from './pages/TipDetailPage.jsx'
import TipWritePage from './pages/TipWritePage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import MyInfoPage from './pages/MyInfoPage.jsx'
import BulletinPage from './pages/BulletinPage.jsx'
import PartsFinderPage from './pages/PartsFinderPage.jsx'

// 정비 도우미(시범) 화면은 따로 받아 옴 — 기사님 앱 크기는 그대로
const HelperHome = lazy(() => import('./pages/helper/HelperHome.jsx'))
const HelperAsk = lazy(() => import('./pages/helper/HelperAsk.jsx'))
const ManualToc = lazy(() => import('./pages/helper/ManualToc.jsx'))
const ManualPage = lazy(() => import('./pages/helper/ManualPage.jsx'))
const HelperMine = lazy(() => import('./pages/helper/HelperMine.jsx'))
const HelperAdmin = lazy(() => import('./pages/helper/HelperAdmin.jsx'))
const HelperAskList = lazy(() => import('./pages/helper/HelperAskList.jsx'))
const HelperUsage = lazy(() => import('./pages/helper/HelperUsage.jsx'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function FullScreenLoader() {
  return (
    <div className="auth-page">
      <Spinner size="lg" />
    </div>
  )
}

// 로그인 여부/승인 상태에 따라 로그인·회원가입·승인대기 화면 또는 실제 앱을 보여줌.
// 홈화면/탭바가 뒤에서 잠깐이라도 스치듯 보이지 않도록, 승인된 사용자만 children(AppRoutes)에 도달한다.
function AuthGate({ children }) {
  const { user, profile, loading } = useAuth()
  const [authView, setAuthView] = useState('login')

  // 로그아웃(또는 세션 만료 등으로 로그인 상태가 사라짐)하면, 로그아웃 전에
  // 회원가입/비밀번호 찾기 화면을 보고 있었더라도 항상 로그인 화면으로 되돌아온다.
  useEffect(() => {
    if (!loading && !user) setAuthView('login')
  }, [user, loading])

  if (loading) return <FullScreenLoader />

  if (!user) {
    if (authView === 'signup') return <SignupPage onSwitchToLogin={() => setAuthView('login')} />
    if (authView === 'forgot') return <ForgotPasswordPage onBack={() => setAuthView('login')} />
    return (
      <LoginPage
        onSwitchToSignup={() => setAuthView('signup')}
        onForgotPassword={() => setAuthView('forgot')}
      />
    )
  }

  if (!profile) return <FullScreenLoader />
  if (profile.status === 'pending') return <PendingApprovalPage />
  if (profile.status === 'rejected') return <PendingApprovalPage rejected />

  return children
}

function AppRoutes() {
  const location = useLocation()
  const updateAvailable = useAppUpdate()

  return (
    <div className={`app-wrapper${updateAvailable ? ' has-update-banner' : ''}`}>
      {updateAvailable && <UpdateBanner />}
      <ScrollToTop />
      <main className="main-content with-tabbar">
        <Suspense fallback={<div className="page-loader"><Spinner size="lg" /></div>}>
        <Routes location={location}>
          <Route path="/"           element={<HomePage />} />
          <Route path="/records"    element={<RecordsPage />} />
          <Route path="/write"      element={<WritePage />} />
          <Route path="/write/:id"  element={<WritePage />} />
          <Route path="/detail/:id" element={<DetailPage />} />
          <Route path="/tips"         element={<TipPage />} />
          <Route path="/tip/write"  element={<TipWritePage />} />
          <Route path="/tip/write/:id" element={<TipWritePage />} />
          <Route path="/tip/:id"    element={<TipDetailPage />} />
          <Route path="/bulletins"  element={<BulletinPage />} />
          <Route path="/parts-finder" element={<PartsFinderPage />} />
          <Route path="/settings"   element={<SettingsPage />} />
          <Route path="/my-info"    element={<MyInfoPage />} />
          <Route path="/helper"                  element={<HelperHome />} />
          <Route path="/helper/ask"              element={<HelperAsk />} />
          <Route path="/helper/manual/:book"     element={<ManualToc />} />
          <Route path="/helper/manual/:book/:page" element={<ManualPage />} />
          <Route path="/helper/mine"             element={<HelperMine />} />
          <Route path="/helper/admin"            element={<HelperAdmin />} />
          <Route path="/helper/admin/ask-list"   element={<HelperAskList />} />
          <Route path="/helper/admin/usage"      element={<HelperUsage />} />
        </Routes>
        </Suspense>
      </main>
      <TabBar />
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <LightboxProvider>
            {/* Firestore 규칙상 승인된 사용자만 읽을 수 있는 데이터라, 게이트를 통과한 뒤에만 구독 시작 */}
            <AuthGate>
              <RecordsProvider>
                <TipsProvider>
                  <AdminSettingsProvider>
                    <UsersProvider>
                      <BrowserRouter>
                        <AppRoutes />
                      </BrowserRouter>
                    </UsersProvider>
                  </AdminSettingsProvider>
                </TipsProvider>
              </RecordsProvider>
            </AuthGate>
          </LightboxProvider>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
