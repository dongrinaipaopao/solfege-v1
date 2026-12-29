/**
 * 演示身份持久化（F2）。
 *
 * 为什么单独一个键：`solfege.theory.*` 是学习数据的命名空间，账号/身份不属于学习进度。
 * 混进去会让「清空学习数据」误删身份，也会让备份/恢复把身份一起导出。
 *
 * 为什么带 version：身份结构将来可能扩展（例如增加角色切换）。版本不符时**丢弃旧值**
 * 而不是猜测结构，避免用脏数据构造出一个半残的会话。
 *
 * 容错：读写一律 try/catch。隐私模式、禁用 localStorage、手工改坏 JSON 都只降级为
 * 「未登录」，绝不抛错——演示路径不能因为存储异常白屏。
 */
import { LOCAL_DEMO_SESSION, type LocalSession } from './session'

export const DEMO_IDENTITY_KEY = 'solfege.demo.identity.v1'
const VERSION = 1

interface StoredDemoIdentity {
  version: number
  /** 目前只有本机演示一种身份；保留字段以便将来扩展。 */
  kind: 'local-demo'
}

export interface DemoIdentityStorage {
  save(): void
  load(): LocalSession | null
  clear(): void
}

function safeStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    // 隐私模式下访问本身就可能抛错，用一次读写探测。
    const probe = '__solfege_probe__'
    localStorage.setItem(probe, '1')
    localStorage.removeItem(probe)
    return localStorage
  } catch {
    return null
  }
}

export function createDemoIdentityStorage(storage?: Storage | null): DemoIdentityStorage {
  const store = storage === undefined ? safeStorage() : storage

  return {
    save() {
      if (!store) return
      try {
        const value: StoredDemoIdentity = { version: VERSION, kind: 'local-demo' }
        store.setItem(DEMO_IDENTITY_KEY, JSON.stringify(value))
      } catch {
        // 存不进去就当作没有持久化，不影响本次会话。
      }
    },

    load() {
      if (!store) return null
      try {
        const raw = store.getItem(DEMO_IDENTITY_KEY)
        if (!raw) return null
        const parsed: unknown = JSON.parse(raw)
        if (!isStoredDemoIdentity(parsed)) {
          // 版本不符或结构损坏：清掉脏值，按未登录处理。
          store.removeItem(DEMO_IDENTITY_KEY)
          return null
        }
        return LOCAL_DEMO_SESSION
      } catch {
        try {
          store.removeItem(DEMO_IDENTITY_KEY)
        } catch {
          // 忽略二次失败。
        }
        return null
      }
    },

    clear() {
      if (!store) return
      try {
        store.removeItem(DEMO_IDENTITY_KEY)
      } catch {
        // 忽略。
      }
    },
  }
}

function isStoredDemoIdentity(value: unknown): value is StoredDemoIdentity {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<StoredDemoIdentity>
  return candidate.version === VERSION && candidate.kind === 'local-demo'
}
