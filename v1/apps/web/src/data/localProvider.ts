import type {
  Attempt,
  AttemptInput,
  DataProvider,
  Level,
  Profile,
} from '@solfege/core/practice'
import { CATALOG_LEVELS, CATALOG_SONGS } from './catalog'
import { DataAccessError, DataConflictError, DataValidationError } from './errors'
import {
  assertLevelSongMatch,
  normalizeAttemptInput,
  normalizeUuid,
  sameAttemptContent,
} from './validation'

/** 本机演示身份：显式进入离线模式时使用，不冒充云端账号。 */
export const LOCAL_DEMO_USER_ID = '10ca1d00-0000-4000-8000-000000000001'
export const LOCAL_DEMO_PROFILE: Profile = {
  id: LOCAL_DEMO_USER_ID,
  role: 'student',
  name: '本机演示学生',
}

export const LOCAL_DB_NAME = 'solfege-local'
const ATTEMPTS_STORE = 'attempts'
const DB_VERSION = 1

export interface LocalDataProviderOptions {
  /** 默认是本机演示学生；测试可注入其他身份验证隔离。 */
  identity?: Profile
  indexedDB?: IDBFactory
  dbName?: string
  levels?: readonly Level[]
  /** 测试注入固定时钟。 */
  now?: () => Date
}

function cloneAttempt(attempt: Attempt): Attempt {
  return { ...attempt }
}

function compareCreatedAt(a: Attempt, b: Attempt): number {
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
}

/**
 * 离线/演示实现：IndexedDB 持久化，只读写当前本机身份的报告。
 * 目录直接来自 catalog.ts，与 Supabase seed 共用稳定 ID 与顺序。
 */
export class LocalDataProvider implements DataProvider {
  private readonly identity: Profile
  private readonly factory: IDBFactory
  private readonly dbName: string
  private readonly levels: readonly Level[]
  private readonly songIdByLevel: ReadonlyMap<string, string>
  private readonly knownSongIds: ReadonlySet<string>
  private readonly now: () => Date
  private dbPromise: Promise<IDBDatabase> | null = null

  constructor(options: LocalDataProviderOptions = {}) {
    const identity = options.identity ?? LOCAL_DEMO_PROFILE
    // 身份与目录 ID 统一小写，保证索引与主键可比较（见 validation.normalizeUuid）。
    this.identity = { ...identity, id: normalizeUuid(identity.id) }
    this.dbName = options.dbName ?? LOCAL_DB_NAME
    this.levels = options.levels ?? CATALOG_LEVELS
    this.now = options.now ?? (() => new Date())

    const factory = options.indexedDB ?? (typeof globalThis !== 'undefined' ? globalThis.indexedDB : undefined)
    if (!factory) {
      throw new DataAccessError('当前环境不支持 IndexedDB，无法使用本机演示模式')
    }
    this.factory = factory

    this.songIdByLevel = new Map(
      this.levels.map(level => [normalizeUuid(level.id), normalizeUuid(level.songId)]),
    )
    this.knownSongIds = new Set([
      ...CATALOG_SONGS.map(song => normalizeUuid(song.id)),
      ...this.levels.map(level => normalizeUuid(level.songId)),
    ])
  }

  async getProfile(): Promise<Profile> {
    return { ...this.identity }
  }

  async listLevels(): Promise<Level[]> {
    return [...this.levels]
      .sort((a, b) => a.index - b.index)
      .map(level => ({ ...level }))
  }

  async listAttempts(): Promise<Attempt[]> {
    const db = await this.openDb()
    const rows = await new Promise<Attempt[]>((resolve, reject) => {
      const tx = db.transaction(ATTEMPTS_STORE, 'readonly')
      const request = tx.objectStore(ATTEMPTS_STORE).index('by_user').getAll(this.identity.id)
      request.onsuccess = () => resolve((request.result as Attempt[]).slice().sort(compareCreatedAt))
      request.onerror = () =>
        reject(new DataAccessError('读取本地练习记录失败', { cause: request.error }))
      tx.onabort = () =>
        reject(new DataAccessError('读取本地练习记录失败', { cause: tx.error }))
    })

    return rows.map(row => {
      if (normalizeUuid(row.userId) !== this.identity.id) {
        throw new DataAccessError('本地数据库返回了其他身份的记录')
      }
      return cloneAttempt({ ...row, id: normalizeUuid(row.id) })
    })
  }

  async saveAttempt(input: AttemptInput): Promise<Attempt> {
    // 先做运行时校验，任何非法输入都不会写库。
    const normalized = normalizeAttemptInput(input)
    if (!this.knownSongIds.has(normalized.songId)) {
      throw new DataValidationError('songId', '曲目不在本地目录中')
    }
    if (normalized.levelId !== null) {
      assertLevelSongMatch(normalized, this.songIdByLevel.get(normalized.levelId) ?? null)
    }

    const db = await this.openDb()
    return new Promise<Attempt>((resolve, reject) => {
      let settled = false
      const finish = (action: () => void) => {
        if (settled) return
        settled = true
        action()
      }

      const tx = db.transaction(ATTEMPTS_STORE, 'readwrite')
      const store = tx.objectStore(ATTEMPTS_STORE)
      const getRequest = store.get(normalized.id)
      let saved: Attempt | null = null

      getRequest.onsuccess = () => {
        const existing = getRequest.result as Attempt | undefined
        if (existing) {
          if (
            normalizeUuid(existing.userId) === this.identity.id &&
            sameAttemptContent(existing, normalized)
          ) {
            // 重复提交同一份内容：返回原记录（含原 createdAt），不新增。
            saved = { ...existing, id: normalizeUuid(existing.id) }
          } else {
            finish(() =>
              reject(new DataConflictError('同一 attempt ID 已存在且内容不同')),
            )
            tx.abort()
          }
          return
        }

        const record: Attempt = {
          ...normalized,
          userId: this.identity.id,
          createdAt: this.now().toISOString(),
        }
        const addRequest = store.add(record)
        addRequest.onsuccess = () => {
          saved = record
        }
        addRequest.onerror = () => {
          finish(() =>
            reject(new DataAccessError('保存本地练习报告失败', { cause: addRequest.error })),
          )
          tx.abort()
        }
      }

      getRequest.onerror = () =>
        finish(() =>
          reject(new DataAccessError('读取本地练习报告失败', { cause: getRequest.error })),
        )

      // 只在事务真正提交后返回，避免“已 resolve 但没落盘”。
      tx.oncomplete = () =>
        finish(() => {
          if (saved) resolve(cloneAttempt(saved))
          else reject(new DataAccessError('保存本地练习报告失败（没有写入结果）'))
        })
      tx.onabort = () =>
        finish(() =>
          reject(new DataAccessError('保存本地练习报告失败（事务中止）', { cause: tx.error })),
        )
      tx.onerror = () =>
        finish(() =>
          reject(new DataAccessError('保存本地练习报告失败', { cause: tx.error })),
        )
    })
  }

  private openDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      const opening = new Promise<IDBDatabase>((resolve, reject) => {
        let request: IDBOpenDBRequest
        try {
          request = this.factory.open(this.dbName, DB_VERSION)
        } catch (error) {
          reject(new DataAccessError('无法打开本地数据库', { cause: error }))
          return
        }

        request.onupgradeneeded = () => {
          const db = request.result
          if (!db.objectStoreNames.contains(ATTEMPTS_STORE)) {
            const store = db.createObjectStore(ATTEMPTS_STORE, { keyPath: 'id' })
            store.createIndex('by_user', 'userId', { unique: false })
          }
        }
        request.onsuccess = () => {
          const db = request.result
          db.onversionchange = () => {
            db.close()
            this.dbPromise = null
          }
          resolve(db)
        }
        request.onerror = () =>
          reject(new DataAccessError('无法打开本地数据库', { cause: request.error }))
        request.onblocked = () =>
          reject(new DataAccessError('本地数据库被其他标签页占用，请关闭后重试'))
      })

      this.dbPromise = opening.catch(error => {
        this.dbPromise = null
        throw error
      })
    }
    return this.dbPromise
  }
}
