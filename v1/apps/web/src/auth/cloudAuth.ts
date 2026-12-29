import type { Profile } from '@solfege/core/practice'
import { isRecord, isUuid, normalizeUuid } from '../data/validation'
import { createAuthIntentStorage, type AuthIntentStorage } from './authIntent'
import {
  AuthError,
  LOCAL_DEMO_SESSION,
  SIGNED_OUT,
  type AuthSession,
  type CloudSession,
  type LocalSession,
} from './session'

export interface AuthUserLike {
  id: string
  email?: string | null
}

export interface SupabaseAuthErrorLike {
  code?: string | null
  message?: string | null
  status?: number | null
}

/** supabase-js 的 onAuthStateChange 事件名（只关心用到的几个）。 */
export type AuthChangeEvent =
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'TOKEN_REFRESHED'
  | 'USER_UPDATED'
  | (string & {})

export interface AuthStateChangePayload {
  user?: AuthUserLike | null
}

export type AuthStateChangeHandler = (
  event: AuthChangeEvent,
  session: AuthStateChangePayload | null,
) => void

export interface AuthSubscriptionLike {
  subscription?: { unsubscribe?: () => void }
}

export interface AuthClientLike {
  signInWithPassword(credentials: {
    email: string
    password: string
  }): Promise<{
    data: { user: AuthUserLike | null; session?: unknown }
    error: SupabaseAuthErrorLike | null
  }>
  signOut(): Promise<{ error: SupabaseAuthErrorLike | null }>
  getSession(): Promise<{
    data: { session: { user: AuthUserLike } | null }
    error: SupabaseAuthErrorLike | null
  }>
  /**
   * 可选：supabase-js 的 onAuthStateChange。提供后，另一标签页退出/换号会立即
   * 清空本页视图；不提供时只能靠显式调用 signOut/restore 同步。
   */
  onAuthStateChange?(handler: AuthStateChangeHandler): AuthSubscriptionLike | undefined
}

export interface AuthControllerOptions {
  /** 直接传 supabase.auth。 */
  client: unknown
  /** 从 profiles 读取受控角色；不要用 user_metadata.role。 */
  loadProfile: (userId: string) => Promise<Profile | null>
  /** “已在本机退出”标记的存储；默认用 localStorage（不可用时退化为内存）。 */
  intentStorage?: AuthIntentStorage | null
  /** 测试注入固定时钟（用于退出标记）。 */
  now?: () => Date
}

export type AuthListener = (session: AuthSession) => void

export interface AuthController {
  /** 是否配置了云端账号；false 时只能进入本机演示。 */
  readonly cloudAvailable: boolean
  getSession(): AuthSession
  subscribe(listener: AuthListener): () => void
  restore(): Promise<AuthSession>
  signIn(email: string, password: string): Promise<CloudSession>
  signOut(): Promise<void>
  enterLocalDemo(): LocalSession
  /** 取消 SDK 订阅（AuthProvider 卸载时调用）。 */
  dispose(): void
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/

function assertAuthClient(value: unknown): AuthClientLike {
  if (!isRecord(value)) throw new AuthError('invalid-input', 'Supabase auth 客户端无效')
  const { signInWithPassword, signOut, getSession, onAuthStateChange } = value
  if (
    typeof signInWithPassword !== 'function' ||
    typeof signOut !== 'function' ||
    typeof getSession !== 'function'
  ) {
    throw new AuthError('invalid-input', 'Supabase auth 客户端缺少登录/登出/会话方法')
  }
  if (onAuthStateChange !== undefined && typeof onAuthStateChange !== 'function') {
    throw new AuthError('invalid-input', 'Supabase auth 客户端的 onAuthStateChange 不是函数')
  }
  return value as unknown as AuthClientLike
}

function normalizeEmail(value: unknown): string {
  if (typeof value !== 'string') {
    throw new AuthError('invalid-input', '请输入邮箱')
  }
  const email = value.trim().toLowerCase()
  if (email.length === 0 || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new AuthError('invalid-input', '邮箱格式不正确')
  }
  return email
}

function normalizePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new AuthError('invalid-input', '请输入密码')
  }
  if (value.length < 6 || value.length > 72) {
    throw new AuthError('invalid-input', '密码长度需为 6–72 位')
  }
  return value
}

function humanizeAuthError(error: SupabaseAuthErrorLike | null | undefined): string {
  const message = typeof error?.message === 'string' ? error.message : ''
  const code = typeof error?.code === 'string' ? error.code : ''
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return '邮箱或密码不正确'
  }
  if (/email not confirmed/i.test(message)) {
    return '邮箱尚未验证，请先完成验证'
  }
  if (error?.status === 429 || /rate limit/i.test(message)) {
    return '尝试次数过多，请稍后再试'
  }
  return message ? `登录失败：${message}` : '登录失败，请稍后重试'
}

function toCloudSession(user: AuthUserLike, profile: Profile): CloudSession {
  return {
    mode: 'cloud',
    userId: normalizeUuid(user.id),
    role: profile.role,
    name: profile.name,
    email: typeof user.email === 'string' && user.email.length > 0 ? user.email : null,
  }
}

/** 从 onAuthStateChange 的事件负载里取出可信的 user id（小写）。 */
export function userIdFromAuthEvent(
  session: AuthStateChangePayload | null | undefined,
): string | null {
  const user = isRecord(session) ? session.user : null
  return isRecord(user) && isUuid(user.id) ? normalizeUuid(user.id) : null
}

/**
 * 云端登录控制器：会话只来自 Supabase auth + profiles。
 *
 * 身份一致性由三层保证：
 *   1. 订阅 SDK 的 onAuthStateChange：另一标签页退出/换号会立即清空本页视图；
 *   2. 单调递增的 epoch：任何 await 之后都要确认期间没有发生显式操作
 *      （本机演示 / 登出），迟到结果被丢弃，不会覆盖显式选择的身份；
 *   3. 登出先清视图再走网络，并写持久退出标记：网络失败后刷新也不会恢复旧身份。
 */
export function createAuthController(options: AuthControllerOptions): AuthController {
  const client = assertAuthClient(options.client)
  const loadProfile = options.loadProfile
  const intent = options.intentStorage ?? createAuthIntentStorage(undefined)
  const now = options.now ?? (() => new Date())
  const listeners = new Set<AuthListener>()
  let current: AuthSession = SIGNED_OUT
  /** 每次显式操作（登录成功、登出、进入演示、跨标签页事件）都会自增。 */
  let epoch = 0
  /** 本客户端自己发起的 SDK 调用期间，忽略自己触发的 SDK 事件。 */
  let selfAuthCalls = 0
  let subscription: AuthSubscriptionLike | undefined

  function setSession(next: AuthSession) {
    current = next
    for (const listener of listeners) listener(next)
  }

  async function safeSignOut(): Promise<void> {
    selfAuthCalls += 1
    try {
      await client.signOut()
    } catch {
      // 清理本地会话比网络登出更重要；错误在显式 signOut 中上报。
    } finally {
      selfAuthCalls -= 1
    }
  }

  async function loadSessionProfile(user: AuthUserLike): Promise<Profile> {
    const profile = await loadProfile(user.id)
    if (!profile || normalizeUuid(profile.id) !== normalizeUuid(user.id)) {
      throw new AuthError('profile-missing', '账号资料缺失，请联系教师或管理员')
    }
    return profile
  }

  /**
   * 跨标签页 / SDK 自行刷新后的身份同步。
   * 只有“仍是同一个云端账号”或“本机演示”不会触发视图变化。
   */
  function handleAuthEvent(event: AuthChangeEvent, payload: AuthStateChangePayload | null) {
    if (selfAuthCalls > 0) return
    const userId = userIdFromAuthEvent(payload)

    if (event === 'SIGNED_OUT' || userId === null) {
      if (current.mode === 'cloud') {
        epoch += 1
        setSession(SIGNED_OUT)
      }
      return
    }

    // 显式选择的本机演示优先：迟到的云端事件不得覆盖它。
    if (current.mode === 'local') return
    if (current.mode === 'cloud' && current.userId === userId) return

    // 新登录或换号：先清空旧视图，再尝试加载新身份。
    epoch += 1
    const myEpoch = epoch
    setSession(SIGNED_OUT)

    const user = isRecord(payload) ? (payload.user as AuthUserLike) : null
    if (!user) return
    void loadSessionProfile(user)
      .then(profile => {
        if (epoch !== myEpoch) return
        setSession(toCloudSession(user, profile))
      })
      .catch(() => {
        if (epoch !== myEpoch) return
        void safeSignOut()
      })
  }

  if (typeof client.onAuthStateChange === 'function') {
    try {
      subscription = client.onAuthStateChange(handleAuthEvent)
    } catch {
      subscription = undefined
    }
  }

  return {
    cloudAvailable: true,

    getSession() {
      return current
    },

    subscribe(listener: AuthListener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    async restore() {
      const startEpoch = epoch

      // 上次退出没能清掉云端 token：不恢复旧身份，并尽力让 SDK 也登出。
      if (intent.read() !== null) {
        await safeSignOut()
        if (epoch === startEpoch) setSession(SIGNED_OUT)
        return current
      }

      let result
      selfAuthCalls += 1
      try {
        result = await client.getSession()
      } catch (error) {
        if (epoch === startEpoch) setSession(SIGNED_OUT)
        throw new AuthError('restore-failed', '恢复登录状态失败', { cause: error })
      } finally {
        selfAuthCalls -= 1
      }
      if (epoch !== startEpoch) return current

      if (result.error) {
        setSession(SIGNED_OUT)
        throw new AuthError('restore-failed', '恢复登录状态失败', { cause: result.error })
      }
      const user = result.data?.session?.user
      if (!user) {
        setSession(SIGNED_OUT)
        return SIGNED_OUT
      }
      if (!isUuid(user.id)) {
        await safeSignOut()
        if (epoch === startEpoch) setSession(SIGNED_OUT)
        throw new AuthError('restore-failed', '会话中的账号无效')
      }

      try {
        const profile = await loadSessionProfile(user)
        if (epoch !== startEpoch) return current
        const session = toCloudSession(user, profile)
        setSession(session)
        return session
      } catch (error) {
        await safeSignOut()
        if (epoch === startEpoch) setSession(SIGNED_OUT)
        if (error instanceof AuthError) throw error
        throw new AuthError('restore-failed', '读取账号资料失败', { cause: error })
      }
    },

    async signIn(emailInput, passwordInput) {
      const email = normalizeEmail(emailInput)
      const password = normalizePassword(passwordInput)
      const startEpoch = epoch

      let result
      selfAuthCalls += 1
      try {
        result = await client.signInWithPassword({ email, password })
      } catch (error) {
        throw new AuthError('invalid-credentials', humanizeAuthError(null), { cause: error })
      } finally {
        selfAuthCalls -= 1
      }
      if (result.error) {
        throw new AuthError('invalid-credentials', humanizeAuthError(result.error), {
          cause: result.error,
        })
      }

      const user = result.data?.user
      if (!user || !isUuid(user.id)) {
        await safeSignOut()
        throw new AuthError('invalid-credentials', '登录返回的账号无效')
      }

      let profile: Profile
      try {
        profile = await loadSessionProfile(user)
      } catch (error) {
        await safeSignOut()
        if (error instanceof AuthError) throw error
        throw new AuthError('profile-missing', '读取账号资料失败', { cause: error })
      }

      // 登录期间用户显式进入了本机演示 / 登出：丢弃这次云端身份。
      if (epoch !== startEpoch) {
        await safeSignOut()
        throw new AuthError('superseded', '登录已被取消，请重新登录')
      }

      const session = toCloudSession(user, profile)
      intent.clear()
      epoch += 1
      setSession(session)
      return session
    },

    async signOut() {
      const wasCloud = current.mode === 'cloud'

      // 先让所有在途请求/迟到结果失效，再清视图。
      epoch += 1
      if (wasCloud) {
        // 标记要在网络调用之前落盘：即使随后断网，刷新也不会恢复旧身份。
        intent.mark(now())
      }
      setSession(SIGNED_OUT)

      if (!wasCloud) return

      let failure: unknown = null
      selfAuthCalls += 1
      try {
        const result = await client.signOut()
        if (result.error) failure = result.error
      } catch (error) {
        failure = error
      } finally {
        selfAuthCalls -= 1
      }

      if (failure) {
        throw new AuthError(
          'sign-out-failed',
          '已退出本页视图，但云端会话可能仍然有效；请检查网络后重试',
          { cause: failure },
        )
      }
    },

    enterLocalDemo() {
      // 显式演示：提升 epoch，任何在途的云端 restore / 登录结果都会被丢弃。
      epoch += 1
      const previous = current
      setSession(LOCAL_DEMO_SESSION)
      // 若之前是云端身份，尽力清除云端 token；失败也不阻塞离线演示。
      // 这里不加 selfAuthCalls 保护：本机演示下 SDK 的 SIGNED_OUT 事件本来就被忽略。
      if (previous.mode === 'cloud') {
        void Promise.resolve(client.signOut()).catch(() => undefined)
      }
      return LOCAL_DEMO_SESSION
    },

    dispose() {
      subscription?.subscription?.unsubscribe?.()
      subscription = undefined
      listeners.clear()
    },
  }
}
