import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import type { AuthController } from './cloudAuth'
import { AuthError, type AuthSession } from './session'

export type AuthStatus = 'loading' | 'ready'

export interface AuthContextValue {
  session: AuthSession
  status: AuthStatus
  error: string | null
  /** 是否配置了云端账号；false 时页面只提供本机演示入口。 */
  cloudAvailable: boolean
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  enterLocalDemo(): void
  clearError(): void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function messageOf(error: unknown): string {
  if (error instanceof AuthError) return error.message
  if (error instanceof Error) return error.message
  return '操作失败，请稍后重试'
}

export function AuthProvider({
  controller,
  children,
}: {
  controller: AuthController
  children: ReactNode
}) {
  const subscribe = useCallback(
    (listener: () => void) => controller.subscribe(listener),
    [controller],
  )
  const getSession = useCallback(() => controller.getSession(), [controller])
  const session = useSyncExternalStore(subscribe, getSession, getSession)

  const [status, setStatus] = useState<AuthStatus>('loading')
  const [error, setError] = useState<string | null>(null)

  // 身份一变（登录/换号/退出/进入演示）就丢弃上一条错误提示，避免串账号显示。
  const sessionMode = session.mode
  const sessionUserId = session.mode === 'signed-out' ? '' : session.userId
  useEffect(() => {
    setError(null)
  }, [sessionMode, sessionUserId])

  useEffect(() => {
    let alive = true
    controller
      .restore()
      .catch(error => {
        if (alive) setError(messageOf(error))
      })
      .finally(() => {
        if (alive) setStatus('ready')
      })
    return () => {
      alive = false
      // 订阅 SDK 认证事件的控制器由调用方持有；这里不 dispose，
      // 以免 React StrictMode 的二次挂载把跨标签页订阅永久关掉。
    }
  }, [controller])

  const signIn = useCallback(
    async (email: string, password: string) => {
      setError(null)
      try {
        await controller.signIn(email, password)
      } catch (error) {
        setError(messageOf(error))
        throw error
      }
    },
    [controller],
  )

  const signOut = useCallback(async () => {
    setError(null)
    try {
      await controller.signOut()
    } catch (error) {
      setError(messageOf(error))
      throw error
    }
  }, [controller])

  const enterLocalDemo = useCallback(() => {
    setError(null)
    controller.enterLocalDemo()
    setStatus('ready')
  }, [controller])

  const clearError = useCallback(() => setError(null), [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      status,
      error,
      cloudAvailable: controller.cloudAvailable,
      signIn,
      signOut,
      enterLocalDemo,
      clearError,
    }),
    [session, status, error, controller, signIn, signOut, enterLocalDemo, clearError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return value
}
