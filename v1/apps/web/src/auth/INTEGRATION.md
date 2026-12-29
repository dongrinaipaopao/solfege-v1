# C2 账号/数据接线说明（给主控）

C2 只交付 `v1/apps/web/src/{data,auth}/**`、`v1/supabase/**`、`v1/tests/data/**`。
包入口、依赖、路由由主控接入；本文给出可直接粘贴的接线方式。

**可选云配置**：没有 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` 时，入口只提供
“本机演示模式（离线）”，不需要 Supabase 客户端、不需要网络，页面照常可用。

## 1. 需要主控完成的改动

### 1.1 `v1/packages/core/package.json`

把契约模块导出为 `@solfege/core/practice`：

```json
{
  "exports": {
    ".": "./src/types.ts",
    "./practice": "./src/practice.ts"
  }
}
```

### 1.2 `v1/apps/web/package.json`

只有启用云端时才需要（本机演示不需要）：

```json
{
  "dependencies": {
    "@supabase/supabase-js": "^2.0.0"
  }
}
```

> `@supabase/supabase-js` 只在主控的入口文件里使用；C2 的数据/账号模块不直接 import 它，
> 便于在 Node 里用 fake 验证，也让离线入口不带上云端依赖。

### 1.3 环境变量（可选，仅前端可公开的 anon key）

```bash
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

**不要**把 `service_role` key 放进前端；`resolveCloudConfig` 检测到 `service_role` 会直接
视为“未配置”。教师角色只能由可信服务端设置。

## 2. 入口接线

```tsx
// v1/apps/web/src/main.tsx（主控维护）
import { createClient } from '@supabase/supabase-js'
import { useMemo } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import {
  AuthProvider,
  LoginPage,
  LogoutButton,
  RequireRole,
  SessionBadge,
  createAuthEntry,
  createOptionalCloudAuth,
  createSessionDataScope,
  useAuth,
} from './auth'
import {
  DataProviderScope,
  LocalDataProvider,
  createSupabaseDataProvider,
  createSupabaseProfileLoader,
} from './data'

// 1) 有配置才创建云端 client；没有就是 null，不会抛错。
const optionalCloud = createOptionalCloudAuth({
  env: import.meta.env,
  createClient: (url, anonKey) => createClient(url, anonKey),
  createProfileLoader: createSupabaseProfileLoader,
})

// 云端 client 只创建一次：数据 provider 必须复用它，否则拿不到登录态。
const cloudSupabase = optionalCloud.supabase

// 2) 没有云端配置时得到“只支持本机演示”的控制器，接口完全一致。
const authEntry = createAuthEntry({ cloud: optionalCloud.cloud })

/** 会话确定后才挂 provider；登出/未登录直接回登录页。 */
function SessionScope() {
  const { session } = useAuth()
  const scope = useMemo(
    () =>
      createSessionDataScope(session, {
        // 关键：云端 provider 绑定本次会话的 userId，换号后旧页面立即失效。
        createCloudProvider: cloud => {
          if (!cloudSupabase) throw new Error('云端未初始化，不应进入云端会话')
          return createSupabaseDataProvider(cloudSupabase, cloud.userId)
        },
        createLocalProvider: local =>
          new LocalDataProvider({
            identity: { id: local.userId, role: 'student', name: local.name },
          }),
      }),
    [session],
  )
  // 云端登出 / 未登录：不挂载 provider，也不回落到本机演示数据。
  if (!scope.provider) return <Navigate to="/login" replace />
  // key 换号/退出时改变 → 旧账号的页面状态被强制卸载。
  return (
    <DataProviderScope key={scope.key} provider={scope.provider}>
      <Outlet />
    </DataProviderScope>
  )
}

function Shell() {
  return (
    <div className="mx-auto max-w-[560px] px-4 pb-8">
      <header className="flex items-center justify-between gap-3 border-b border-line py-5">
        <span className="text-body font-semibold">视唱练耳 AI 陪练</span>
        <span className="flex items-center gap-2">
          <SessionBadge />
          <LogoutButton />
        </span>
      </header>
      <main className="pt-8">
        <Outlet />
      </main>
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider controller={authEntry.controller}>
        <Routes>
          {/* LoginPage 自己读 cloudAvailable：未配置云端时只显示本机演示入口 */}
          <Route path="/login" element={<LoginPage showDemoAccounts={import.meta.env.DEV} />} />

          <Route element={<SessionScope />}>
            <Route element={<Shell />}>
              <Route path="/" element={<HomePage />} />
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
                    <ChallengePage />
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
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
```

`HomePage` / `PracticePage` / `ChallengePage` / `ClassesPage` / `ProfilePage` 是各模块自己的页面。
C3/C4 页面通过 `useDataProvider()` 取数据，不需要知道当前是云端还是本机。

`optionalCloud.error` 非空表示“配了变量但初始化失败”，可以显示在登录页；此时
`optionalCloud.cloud === null`，入口仍然以本机演示工作。

## 3. 稳定的导出契约

从 `./auth` 取用（`v1/apps/web/src/auth/index.ts` 全部 re-export）：

| 导出 | 说明 |
|---|---|
| `createAuthEntry({ cloud?, intentStorage? })` | → `{ controller, cloudAvailable }`。`cloud` 为空即纯本机演示。 |
| `createOptionalCloudAuth({ env, createClient, createProfileLoader })` | → `{ cloud, supabase, configured, error }`，缺配置/初始化失败返回 `cloud: null`；`supabase` 是复用同一个实例的原始 client。 |
| `resolveCloudConfig(env)` | 纯函数：读取并校验 `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`。 |
| `createAuthController({ client, loadProfile, intentStorage?, now? })` | 云端控制器（`client` 是 `supabase.auth`）。 |
| `createLocalAuthController()` | 无云端控制器；`signIn` 抛 `AuthError('cloud-unavailable')`。 |
| `createSessionDataScope(session, factories)` | → `{ key, provider }`；`key` 用作 React `key`。 |
| `createSessionDataProvider(session, factories)` | → `provider \| null`（signed-out 为 `null`）。 |
| `sessionScopeKey(session)` | `signed-out` / `local:<id>` / `cloud:<id>`。 |
| `AuthProvider` / `useAuth()` | `session`、`status`、`error`、`cloudAvailable`、`signIn`、`signOut`、`enterLocalDemo`、`clearError`。 |
| `LoginPage` / `RequireRole` / `SignedInRedirect` / `SessionBadge` / `LogoutButton` | 路由与壳层组件。 |

`AuthProvider` 不接管控制器的生命周期（React StrictMode 会二次挂载 effect）；
应用退出时如需释放 SDK 订阅，调用 `authEntry.controller.dispose()`。

## 4. 路由与角色

| 路由 | 组件 | 允许角色 | 说明 |
|---|---|---|---|
| `/login` | `LoginPage` | 公开 | 云端登录 + 显式“本机演示模式”；未配置云端时只有演示入口 |
| `/` | 首页壳 | 登录后 | 学生/教师均可 |
| `/practice` | C3/C1 页面 | 学生、教师 | 独立练习 `levelId=null` |
| `/challenge` | C3 页面 | 学生、教师 | 20 关地图，消费 `levels` / `attempts` |
| `/classes` | C4 页面 | 教师 | 建班/加入码/作业/班级报告 |
| `/profile` | C1 页面 | 学生、教师 | 显示 `SessionBadge`，区分云端/演示 |

`RequireRole` 只是 UX 层；数据隔离由 Supabase RLS 强制执行（见 `v1/supabase/README.md`）。
角色变化后服务端会立刻收紧权限：学生退班或教师被降级后，下一次请求就会拿不到旧数据。

## 5. 会话语义（换号 / 跨标签页 / 失败后刷新）

- **启云**：`AuthProvider` 调 `controller.restore()`。有 Supabase session → 读 `profiles` 得角色；无 → `signed-out`。
- **登录**：`signIn(email, password)` → Supabase Auth → 按 `profiles.role` 建会话；成功后清除“已退出”标记。
- **跨标签页退出**：控制器订阅 `supabase.auth.onAuthStateChange`，别的标签页一退出，本页立即
  变 `signed-out`，`SessionScope` 卸载 provider，已加载的数据视图消失。
- **换号**：SDK 报告了另一个 user id 时，控制器先把会话清成 `signed-out`（旧视图立即消失），
  再加载新 `profiles` 并发布新会话；provider 的 `key` 随 `userId` 变化而重挂。
- **在途请求**：`SupabaseDataProvider` 绑定会话 `userId`；换号后它抛 `SessionChangedError`
  并永久失效，不会把报告写到新账号名下，也不会把新账号的行返回给旧页面。
  页面应把 `SessionChangedError` 当作“需要重新进入”，回到登录/演示页。
- **云端登出**：先清本地视图并写入持久退出标记，再请求 Supabase 登出；网络失败只上报
  `AuthError('sign-out-failed')`，刷新页面也不会恢复旧身份（`restore()` 看到标记直接登出）。
- **本机演示**：必须点“本机演示模式”显式进入；身份固定为本机学生，数据只写 IndexedDB。
  演示期间迟到的云端结果会被丢弃，不会把账号从“演示”切回云端。
- **角色守卫**：`RequireRole` 负责重定向/403；`canAccess` / `requireRole` 是可单测的纯函数。

## 6. 未验证 / 待主控处理

- 未接入真实 Supabase 项目；登录、邮箱验证、刷新 token、跨标签页事件的真实时序需要在真实
  GoTrue/PostgREST 上联调（本地用 fake 客户端覆盖了相同事件序列）。
- 未跑浏览器 E2E；`AuthContext` / `RequireRole` / `LoginPage` / `SessionBar` / `DataProviderContext`
  在这个环境里没有可用的 `@types/react`（离线缓存缺失），只做了人工审读 + 逻辑层单测；
  合并后由 C1 的 `pnpm build` 与 C5 的 Playwright 覆盖。
- 未验证真实手机 Safari 的 IndexedDB 配额/隐私模式；本机演示持久化仅用 `fake-indexeddb` 验证。
- 换号窗口内（校验通过、insert 已发出）报告仍可能落在新账号下：provider 会在响应中检测到
  并在之后永久 fail-closed，但已写入的行需要服务端清理策略；RLS 保证归属始终等于
  语句执行时的 `auth.uid()`。
- C1 的 `tsconfig.json` 已包含 `apps/web`，因此主控合并后 `pnpm build` 会类型检查本目录；
  请先完成 1.1 的 `@solfege/core/practice` 导出。
