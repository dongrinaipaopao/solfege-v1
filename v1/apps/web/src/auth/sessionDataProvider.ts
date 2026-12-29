import type { DataProvider } from '@solfege/core/practice'
import { LocalDataProvider } from '../data/localProvider'
import type { AuthSession, CloudSession, LocalSession } from './session'

export interface SessionProviderFactories {
  /**
   * 云端 provider：必须用 `session.userId` 构造（见 SupabaseDataProvider 的身份绑定），
   * 这样换号后的旧页面不会再读到新账号的数据。
   */
  createCloudProvider: (session: CloudSession) => DataProvider
  /** 测试/自定义离线实现；默认按会话身份新建 LocalDataProvider。 */
  createLocalProvider?: (session: LocalSession) => DataProvider
}

/**
 * 会话 → provider。这是“云端登出清除数据视图”的落点：
 * signed-out 返回 null，主控不挂载 provider，也不回落到本机演示数据。
 */
export function createSessionDataProvider(
  session: AuthSession,
  factories: SessionProviderFactories,
): DataProvider | null {
  switch (session.mode) {
    case 'signed-out':
      return null
    case 'local':
      return factories.createLocalProvider
        ? factories.createLocalProvider(session)
        : new LocalDataProvider({ identity: { id: session.userId, role: 'student', name: session.name } })
    case 'cloud':
      return factories.createCloudProvider(session)
  }
}

/**
 * 数据视图的作用域键：换号/退出时改变，主控应把它作为 React `key`
 * 交给数据 Provider（例如 `<DataProviderScope key={scope.key} .../>`），
 * 强制卸载旧页面状态，而不是让旧账号的列表继续留在屏幕上。
 */
export function sessionScopeKey(session: AuthSession): string {
  return session.mode === 'signed-out' ? 'signed-out' : `${session.mode}:${session.userId}`
}

export interface SessionDataScope {
  key: string
  provider: DataProvider | null
}

/**
 * 一次拿到“作用域键 + provider”，供主控一行接线：
 *
 * ```tsx
 * const scope = useMemo(() => createSessionDataScope(session, factories), [session])
 * if (!scope.provider) return <Navigate to="/login" replace />
 * return (
 *   <DataProviderScope key={scope.key} provider={scope.provider}>
 *     <Outlet />
 *   </DataProviderScope>
 * )
 * ```
 */
export function createSessionDataScope(
  session: AuthSession,
  factories: SessionProviderFactories,
): SessionDataScope {
  return {
    key: sessionScopeKey(session),
    provider: createSessionDataProvider(session, factories),
  }
}
