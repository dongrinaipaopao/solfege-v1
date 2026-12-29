import { createAuthIntentStorage, type AuthIntentStorage } from './authIntent'
import { createDemoIdentityStorage, type DemoIdentityStorage } from './demoIdentity'
import {
  AuthError,
  LOCAL_DEMO_SESSION,
  SIGNED_OUT,
  type AuthSession,
  type CloudSession,
  type LocalSession,
} from './session'
import type { AuthController, AuthListener } from './cloudAuth'

export interface LocalAuthControllerOptions {
  intentStorage?: AuthIntentStorage | null
  /** 演示身份持久化；测试可注入内存实现。 */
  demoIdentity?: DemoIdentityStorage | null
}

/**
 * 没有云端配置时的账号控制器：只提供显式本机演示。
 *
 * 这样 `AuthProvider` / `LoginPage` / 角色守卫可以完全复用，离线演示不必为了
 * 构造 supabase client 而引入云端依赖；`signIn` 会给出明确提示，而不是崩溃。
 */
export function createLocalAuthController(
  options: LocalAuthControllerOptions = {},
): AuthController {
  const intent = options.intentStorage ?? createAuthIntentStorage(undefined)
  const demoIdentity = options.demoIdentity ?? createDemoIdentityStorage()
  const listeners = new Set<AuthListener>()
  let current: AuthSession = SIGNED_OUT

  function setSession(next: AuthSession) {
    current = next
    for (const listener of listeners) listener(next)
  }

  return {
    cloudAvailable: false,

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
      // 没有云端时，可恢复的只有「显式选择过本机演示」这一种身份。
      // 存储损坏/版本不符会降级为未登录，不抛错（见 demoIdentity.ts）。
      const restored = demoIdentity.load()
      setSession(restored ?? SIGNED_OUT)
      return restored ?? SIGNED_OUT
    },

    async signIn(): Promise<CloudSession> {
      throw new AuthError(
        'cloud-unavailable',
        '本机未配置云端账号，请使用“本机演示模式”继续练习',
      )
    },

    async signOut() {
      intent.clear()
      demoIdentity.clear()
      setSession(SIGNED_OUT)
    },

    enterLocalDemo(): LocalSession {
      demoIdentity.save()
      setSession(LOCAL_DEMO_SESSION)
      return LOCAL_DEMO_SESSION
    },

    dispose() {
      listeners.clear()
    },
  }
}
