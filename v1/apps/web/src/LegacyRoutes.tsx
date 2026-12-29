import { createClient } from '@supabase/supabase-js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Treasure } from './theory/AtlasArt'
import { HomeStaff } from './theory/HomeStaff'
import { Glyph } from './theory/TheoryLayout'
import { SONG_BY_ID } from './data/catalog'
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  AuthProvider,
  LoginPage,
  LogoutButton,
  RequireRole,
  SessionBadge,
  createAuthEntry,
  createOptionalCloudAuth,
  createSessionDataScope,
  sessionScopeKey,
  useAuth,
} from './auth'
import {
  DataProviderScope,
  createSupabaseDataProvider,
  createSupabaseProfileLoader,
  useDataProvider,
} from './data'
import {
  ChallengePage,
  createChallengeSession,
  type PracticeSelection,
  type SettlementHandoff,
} from './challenge'


/**
 * 云端只在配置齐全时创建；没有配置时入口照常以本机演示工作。
 * client 只建一次，数据 provider 必须复用它才能拿到登录态。
 */
const optionalCloud = createOptionalCloudAuth({
  env: import.meta.env,
  createClient: (url, anonKey) => createClient(url, anonKey, { auth: { persistSession: true } }),
  createProfileLoader: createSupabaseProfileLoader,
})
const cloudSupabase = optionalCloud.supabase
const authEntry = createAuthEntry({ cloud: optionalCloud.cloud })

function CloudNotice() {
  if (!optionalCloud.error) return null
  return (
    <p className="mb-4 rounded-control border border-line bg-card-raised px-3 py-2 text-caption text-muted" role="alert">
      {optionalCloud.error} 已回退到本机演示模式。
    </p>
  )
}

function PageFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="legacy-card rounded-card border border-line bg-card p-5">
      <h1 className="text-display font-bold">{title}</h1>
      {children}
    </section>
  )
}

function PracticePage() {
  const location = useLocation()
  const selection = (location.state as { selection?: PracticeSelection } | null)?.selection

  return (
    <section className="sing-practice" data-assigned={!!selection}>
      <header>
        <h1>{selection?.level.title ?? '独立练习'}</h1>
        {selection ? (
          <p>第 {selection.level.chapter} 章 · 目标 {selection.level.targetStars} 星 ·{' '}
            {selection.mode === 'follow' ? '跟唱' : '连续演唱'}
          </p>
        ) : (
          <p>先试听，再跟唱。自由测音和录唱需要麦克风。</p>
        )}
        <Link to="/challenge">{selection ? '返回闯关地图' : '去闯关地图'}<Glyph name="next" size={16} /></Link>
      </header>
      <IframePractice selection={selection} />
      {selection && (
        <details>
          <summary>本次练习信息</summary>
          <p>唱—判—报 · 练习编号 <span className="font-mono">{selection.attemptId}</span></p>
        </details>
      )}
    </section>
  )
}

/**
 * 视唱练耳练习模块（B 方案）：同源嵌入 v0.7 单文件版。
 *
 * v0.7 的 pitch/align/melody/rhythm 是完整的 WebAudio 实现（YIN 音高检测、
 * 旋律对齐、节奏判定），迁成 TS 需要重写算法与测试（记为 C6）。先用同源 iframe
 * 保住「能唱能判」的真实能力，避免练习页停留在「模块尚未接入」的占位。
 *
 * 同源（都在 :8446）才能拿到 getUserMedia；allow="microphone" 必须显式声明，
 * 否则权限策略会拦掉子文档的麦克风请求。
 */
function IframePractice({ selection }: { selection?: PracticeSelection }) {
  const song = selection && SONG_BY_ID.get(selection.songId)
  return (
    <iframe
      src="/legacy/index.html"
      title="视唱练耳 AI 陪练"
      className="practice-frame"
      onLoad={event => {
        const doc = event.currentTarget.contentDocument
        if (!song || !doc) return
        const melodies = doc.querySelectorAll<HTMLElement>('#melodySel [data-id]')
        const target = Array.from(melodies).find(chip => chip.dataset.id === song.legacyId)
        if (target && !target.classList.contains('on')) target.click()
        if (selection?.mode === 'continuous') doc.getElementById('subCont')?.click()
      }}
      allow="microphone; autoplay"
    />
  )
}

function ClassesPage() {
  return (
    <PageFrame title="班级">
      <p className="mt-2 text-body text-muted">班级功能尚未开放。你可以先从乐理首页选一关练习。</p>
      <Link to="/" className="mt-5 inline-flex min-h-11 items-center rounded-control px-1 text-body text-blue hover:underline">
        返回首页
      </Link>
    </PageFrame>
  )
}

function ProfilePage() {
  const { session } = useAuth()
  if (session.mode === 'signed-out') return null
  return (
    <PageFrame title="我的">
      <div className="mt-3"><SessionBadge /></div>
      <p className="mt-3 text-body text-muted">
        {session.mode === 'cloud'
          ? '云端账号：报告保存在服务器，换设备登录还能看到。'
          : '本机演示：数据只存在当前浏览器，不会上传。'}
      </p>
      <div className="profile-actions"><Link to="/challenge">去闯关地图<Glyph name="next" size={16} /></Link><LogoutButton /></div>
    </PageFrame>
  )
}

/** 会话确定后才挂数据 provider；换号/退出时用 scope.key 强制卸载旧视图。 */
function SessionScope() {
  const { session, cloudAvailable } = useAuth()
  const location = useLocation()
  const scope = useMemo(
    () =>
      createSessionDataScope(session, {
        createCloudProvider: cloud => {
          if (!cloudSupabase) throw new Error('云端未初始化，不应进入云端会话')
          return createSupabaseDataProvider(cloudSupabase, cloud.userId)
        },
      }),
    [session],
  )
  // 直达练习时自动进入演示，已进入后主动退出则留在登录页（ADR-015）。
  const [entered, setEntered] = useState(false)
  useEffect(() => {
    if (scope.provider) setEntered(true)
  }, [scope.provider])
  if (!scope.provider) {
    if (cloudAvailable || entered) {
      return <Navigate to="/login" replace state={{ from: location.pathname }} />
    }
    // 无云端（本机演示形态）：深链不再踢回登录页，自动进入演示身份。
    // 用一次性副作用避免渲染期 setState 造成的循环。
    return <AutoLocalDemo from={location.pathname} />
  }
  return (
    <DataProviderScope key={scope.key} provider={scope.provider}>
      <Outlet />
    </DataProviderScope>
  )
}

/**
 * 无云端配置时的深链兜底（F2）：直接进入本机演示身份，而不是踢回登录页。
 *
 * 只在「没有云端配置」时启用——有 env 的环境仍然走 RequireRole 与云端鉴权，
 * 这里不放宽任何云端权限判断。
 */
function AutoLocalDemo({ from }: { from: string }) {
  const { enterLocalDemo, status } = useAuth()
  const started = useRef(false)
  useEffect(() => {
    // 必须等 restore() 落定后再进入演示身份：restore 是异步的，
    // 若在 loading 阶段抢先 setSession，随后 restore 的 SIGNED_OUT 会覆盖它。
    if (status === 'loading') return
    if (started.current) return
    started.current = true
    enterLocalDemo()
  }, [enterLocalDemo, status])
  return (
    <PageFrame title="正在进入演示模式">
      <p className="mt-2 text-body text-muted">正在以本机演示身份打开 {from}…</p>
    </PageFrame>
  )
}

/** 闯关路由：把数据源 + 学习者组成会话，并消费练习页交回的成绩。 */
function ChallengeRoute() {
  const provider = useDataProvider()
  const { session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const challengeSession = useMemo(
    () => createChallengeSession(sessionScopeKey(session), session.mode === 'signed-out' ? null : session.userId),
    [session],
  )
  const focusLevelId = (location.state as { levelId?: unknown } | null)?.levelId
  // 导航状态来自浏览器历史，按不可信输入处理：ChallengePage 会逐字段校验。
  const handoff = ((location.state as { handoff?: unknown } | null)?.handoff ?? null) as
    | SettlementHandoff
    | null

  return (
    <ChallengePage
      provider={provider}
      session={challengeSession}
      focusLevelId={typeof focusLevelId === 'string' ? focusLevelId : null}
      handoff={handoff}
      onHandoffConsumed={() => navigate(location.pathname, { replace: true, state: null })}
      onStartPractice={selection => navigate('/practice', { state: { selection } })}
    />
  )
}

function HomeLink() {
  return (
    <Link to="/" className="legacy-home">
      <span className="sea-mark" aria-hidden="true" />
      返回乐理
    </Link>
  )
}

function Shell() {
  const { pathname } = useLocation()
  return (
    <div className="legacy-shell">
      <header className="legacy-top">
        <HomeLink />
        <nav aria-label="视唱导航">
          <NavLink to="/challenge">闯关地图</NavLink>
          <NavLink to="/practice">独立练习</NavLink>
          <NavLink to="/profile">我的</NavLink>
        </nav>
        {pathname !== '/profile' && <div className="legacy-session"><SessionBadge /><LogoutButton /></div>}
      </header>
      <main>
        <CloudNotice />
        <Outlet />
      </main>
    </div>
  )
}

function LoginRoute() {
  return (
    <main className="legacy-login">
      <HomeLink />
      <div className="login-book">
        <div className="login-art">
          <p><Treasure name="pearl" />视唱练耳</p>
          <HomeStaff />
        </div>
        <LoginPage showDemoAccounts={import.meta.env?.DEV === true} />
      </div>
    </main>
  )
}

export default function LegacyRoutes() {
  return (
    <AuthProvider controller={authEntry.controller}>
      <div className="sea atlas legacy">
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route element={<SessionScope />}>
            <Route element={<Shell />}>
              <Route
                path="/practice"
                element={
                  <RequireRole allow={['student', 'teacher']}>
                    <PracticePage />
                  </RequireRole>
                }
              />
              <Route
                path="/challenge"
                element={
                  <RequireRole allow={['student', 'teacher']}>
                    <ChallengeRoute />
                  </RequireRole>
                }
              />
              <Route
                path="/classes"
                element={
                  <RequireRole allow={['teacher']}>
                    <ClassesPage />
                  </RequireRole>
                }
              />
              <Route
                path="/profile"
                element={
                  <RequireRole allow={['student', 'teacher']}>
                    <ProfilePage />
                  </RequireRole>
                }
              />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </AuthProvider>
  )
}
