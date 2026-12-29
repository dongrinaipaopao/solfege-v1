/**
 * “已在本机退出”意图存储。
 *
 * 云端登出可能因为网络失败而无法让 SDK 丢掉 token；如果只清内存视图，刷新页面后
 * `restore()` 会把旧身份恢复回来。因此在登出前先写一个持久标记，`restore()` 看到
 * 标记就拒绝恢复云端身份，并尽力清掉 SDK 会话。标记只在下一次“登录成功”时清除。
 *
 * 存储不可用（Node、Safari 隐私模式、被禁用的 storage）时退化为内存实现：
 * 本次页面内的退出仍然安全，只是跨刷新保护失效。
 */
export interface AuthIntentStorage {
  /** 返回退出标记（ISO 时间字符串）；没有标记返回 null。 */
  read(): string | null
  /** 记录一次本机退出。 */
  mark(at?: Date): void
  /** 清除标记（登录成功后调用）。 */
  clear(): void
}

export const AUTH_INTENT_KEY = 'solfege.auth.signed-out-at'

interface MinimalStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function safeLocalStorage(): MinimalStorage | null {
  try {
    const candidate = (globalThis as { localStorage?: MinimalStorage }).localStorage
    if (!candidate) return null
    // Safari 隐私模式下 setItem 会抛错，先探测一次。
    const probe = `${AUTH_INTENT_KEY}.probe`
    candidate.setItem(probe, '1')
    candidate.removeItem(probe)
    return candidate
  } catch {
    return null
  }
}

function memoryStorage(): MinimalStorage {
  const map = new Map<string, string>()
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: key => {
      map.delete(key)
    },
  }
}

export function createAuthIntentStorage(
  store?: MinimalStorage | null,
  options: { key?: string } = {},
): AuthIntentStorage {
  const key = options.key ?? AUTH_INTENT_KEY
  const backend = store === undefined ? (safeLocalStorage() ?? memoryStorage()) : store
  return {
    read() {
      if (!backend) return null
      try {
        const value = backend.getItem(key)
        return typeof value === 'string' && value.length > 0 ? value : null
      } catch {
        return null
      }
    },
    mark(at = new Date()) {
      if (!backend) return
      try {
        backend.setItem(key, at.toISOString())
      } catch {
        // 存储不可用时静默降级：本次页面内的视图已经清空。
      }
    },
    clear() {
      if (!backend) return
      try {
        backend.removeItem(key)
      } catch {
        // 同上。
      }
    },
  }
}
