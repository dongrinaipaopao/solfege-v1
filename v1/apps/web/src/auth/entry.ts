import type { Profile } from '@solfege/core/practice'
import { isRecord } from '../data/validation'
import { createAuthController, type AuthController } from './cloudAuth'
import { createLocalAuthController } from './localAuth'
import type { AuthIntentStorage } from './authIntent'

/**
 * C2 给主控的稳定接线契约。
 *
 * 设计目标：**没有云端配置也必须能进演示**。
 * 云端 client 由主控注入（C2 不 import @supabase/supabase-js，依赖清单不归 C2），
 * 环境变量只在前端可公开的 anon key 范围内使用，缺配置时返回 null 而不是抛错。
 */

export interface CloudConfig {
  url: string
  anonKey: string
}

export interface CloudAuthBundle {
  /** supabase.auth（`createClient(...).auth`，交给 createAuthController）。 */
  client: unknown
  /** 按 user id 读取受 RLS 保护的 profiles 行（createSupabaseProfileLoader）。 */
  loadProfile: (userId: string) => Promise<Profile | null>
}

export interface AuthEntryOptions {
  /** 云端配置；null/undefined 表示只提供本机演示。 */
  cloud?: CloudAuthBundle | null
  /** “已在本机退出”标记的存储；默认 localStorage。 */
  intentStorage?: AuthIntentStorage | null
}

export interface AuthEntry {
  controller: AuthController
  /** 供 LoginPage 决定是否显示云端登录表单。 */
  cloudAvailable: boolean
}

/**
 * 读取 Vite 环境变量（`import.meta.env`）。
 * 变量名沿用 INTEGRATION.md 的 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`。
 * 缺失、空白或 URL 协议不对都返回 null：宁可不启用云端，也不要让入口崩溃。
 */
export function resolveCloudConfig(
  env: Record<string, unknown> | null | undefined,
): CloudConfig | null {
  if (!env) return null
  const rawUrl = env.VITE_SUPABASE_URL
  const rawKey = env.VITE_SUPABASE_ANON_KEY
  const url = typeof rawUrl === 'string' ? rawUrl.trim() : ''
  const anonKey = typeof rawKey === 'string' ? rawKey.trim() : ''
  if (url.length === 0 || anonKey.length === 0) return null
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return null
  // service_role key 绝不能进前端；明显放错时直接视为未配置。
  if (/service_role/i.test(anonKey)) return null
  return { url, anonKey }
}

export interface OptionalCloudAuthOptions {
  env: Record<string, unknown> | null | undefined
  /** 主控注入 `(url, anonKey) => createClient(url, anonKey)`。 */
  createClient: (url: string, anonKey: string) => unknown
  /** 主控注入 `createSupabaseProfileLoader`。 */
  createProfileLoader: (client: unknown) => (userId: string) => Promise<Profile | null>
}

export interface OptionalCloudAuthResult {
  cloud: CloudAuthBundle | null
  /** 原始 supabase client（构造 SupabaseDataProvider 时复用同一个实例）。 */
  supabase: unknown | null
  /** 是否读到了完整可用的环境变量。 */
  configured: boolean
  /** 配置存在但客户端构造失败时的提示；调用方可以显示在登录页。 */
  error: string | null
}

/**
 * 有配置才创建云端 client。
 *
 * 返回结构化结果而不是抛错：配置缺失/构造失败时，调用方继续用 `createAuthEntry`
 * 走本机演示，离线入口永远可用。
 */
export function createOptionalCloudAuth(
  options: OptionalCloudAuthOptions,
): OptionalCloudAuthResult {
  const config = resolveCloudConfig(options.env)
  if (!config) return { cloud: null, supabase: null, configured: false, error: null }

  try {
    const supabase = options.createClient(config.url, config.anonKey)
    if (!isRecord(supabase) || !isRecord(supabase.auth)) {
      throw new Error('createClient(...) 没有返回 .auth')
    }
    const loadProfile = options.createProfileLoader(supabase)
    return {
      cloud: { client: supabase.auth, loadProfile },
      supabase,
      configured: true,
      error: null,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      cloud: null,
      supabase: null,
      configured: true,
      error: `云端初始化失败：${message}`,
    }
  }
}

/**
 * 建立账号控制器：有云端配置就走 Supabase Auth，没有就只提供本机演示。
 * 两种情况的接口完全一致，`AuthProvider` 不需要分支。
 */
export function createAuthEntry(options: AuthEntryOptions = {}): AuthEntry {
  const cloud = options.cloud ?? null
  if (!cloud) {
    return {
      controller: createLocalAuthController({ intentStorage: options.intentStorage }),
      cloudAvailable: false,
    }
  }
  return {
    controller: createAuthController({
      client: cloud.client,
      loadProfile: cloud.loadProfile,
      intentStorage: options.intentStorage,
    }),
    cloudAvailable: true,
  }
}
