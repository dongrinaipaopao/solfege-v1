import type { Role } from '@solfege/core/practice'
import { LOCAL_DEMO_PROFILE } from '../data/localProvider'

export interface SignedOutSession {
  mode: 'signed-out'
}

/** 云端身份：role 来自受 RLS 保护的 profiles 行，不来自用户可改的 metadata。 */
export interface CloudSession {
  mode: 'cloud'
  userId: string
  role: Role
  name: string
  email: string | null
}

/** 本机演示身份：显式进入，数据只存在当前浏览器。 */
export interface LocalSession {
  mode: 'local'
  userId: string
  role: 'student'
  name: string
}

export type AuthSession = SignedOutSession | CloudSession | LocalSession

export const SIGNED_OUT: SignedOutSession = { mode: 'signed-out' }

export const LOCAL_DEMO_SESSION: LocalSession = {
  mode: 'local',
  userId: LOCAL_DEMO_PROFILE.id,
  role: 'student',
  name: LOCAL_DEMO_PROFILE.name,
}

export type AuthErrorCode =
  | 'invalid-input'
  | 'invalid-credentials'
  | 'profile-missing'
  | 'sign-out-failed'
  | 'restore-failed'
  /** 登录/恢复过程中用户显式选择了本机演示，迟到的云端结果被丢弃。 */
  | 'superseded'
  /** 本机没有配置云端账号，只能进入演示模式。 */
  | 'cloud-unavailable'

export class AuthError extends Error {
  readonly code: AuthErrorCode

  constructor(code: AuthErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'AuthError'
    this.code = code
  }
}

export type RoleGuardCode = 'signed-out' | 'forbidden'

export class RoleGuardError extends Error {
  readonly code: RoleGuardCode
  readonly required: readonly Role[]

  constructor(code: RoleGuardCode, required: readonly Role[]) {
    super(code === 'signed-out' ? '请先登录' : '当前账号无权访问该页面')
    this.name = 'RoleGuardError'
    this.code = code
    this.required = [...required]
  }
}

export function isCloudSession(session: AuthSession): session is CloudSession {
  return session.mode === 'cloud'
}

export function isLocalSession(session: AuthSession): session is LocalSession {
  return session.mode === 'local'
}

/** 路由守卫与条件渲染共用的纯函数。 */
export function canAccess(session: AuthSession, allow: readonly Role[]): boolean {
  if (session.mode === 'signed-out') return false
  return allow.includes(session.role)
}

/** 不满足时抛出 RoleGuardError，供路由守卫与测试使用。 */
export function requireRole(
  session: AuthSession,
  allow: readonly Role[],
): CloudSession | LocalSession {
  if (session.mode === 'signed-out') {
    throw new RoleGuardError('signed-out', allow)
  }
  if (!allow.includes(session.role)) {
    throw new RoleGuardError('forbidden', allow)
  }
  return session
}
