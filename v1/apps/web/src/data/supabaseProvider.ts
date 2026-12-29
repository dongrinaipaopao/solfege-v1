import type {
  Attempt,
  AttemptInput,
  DataProvider,
  Level,
  Profile,
  Role,
} from '@solfege/core/practice'
import {
  AuthRequiredError,
  DataAccessError,
  DataConflictError,
  DataValidationError,
  SessionChangedError,
} from './errors'
import {
  assertLevelSongMatch,
  isRecord,
  isUuid,
  normalizeAttemptInput,
  normalizeUuid,
  sameAttemptContent,
} from './validation'

/**
 * 只声明本 provider 真正用到的 supabase-js 表面。
 * 好处：测试可注入内存 fake；应用侧直接传 createClient(...) 的实例。
 */
export interface PostgrestErrorLike {
  code?: string | null
  message?: string | null
  details?: string | null
  hint?: string | null
}

export interface SupabaseResponse<T> {
  data: T
  error: PostgrestErrorLike | null
}

export interface SupabaseFilterLike<T = unknown> extends PromiseLike<SupabaseResponse<T[] | null>> {
  eq(column: string, value: unknown): SupabaseFilterLike<T>
  order(column: string, options?: { ascending?: boolean }): SupabaseFilterLike<T>
  maybeSingle(): PromiseLike<SupabaseResponse<T | null>>
  single(): PromiseLike<SupabaseResponse<T>>
}

export interface SupabaseInsertLike<T = unknown> extends PromiseLike<SupabaseResponse<T[] | null>> {
  select(columns?: string): SupabaseFilterLike<T>
}

export interface SupabaseTableLike {
  select(columns?: string): SupabaseFilterLike
  insert(row: Record<string, unknown>): SupabaseInsertLike
}

export interface SupabaseClientLike {
  auth: {
    getUser(): Promise<SupabaseResponse<{ user: { id: string } | null }>>
  }
  from(table: string): SupabaseTableLike
}

export const PROFILE_COLUMNS = 'id, role, name'
export const LEVEL_COLUMNS = 'id, song_id, chapter, "index", title, target_stars'
export const ATTEMPT_COLUMNS =
  'id, user_id, song_id, level_id, mode, score, pitch_pct, completeness, rhythm_pct, avg_cents, created_at'

export function assertSupabaseClient(value: unknown): SupabaseClientLike {
  if (!isRecord(value)) {
    throw new DataAccessError('Supabase 客户端无效：必须是 createClient(...) 的返回值')
  }
  const auth = value.auth
  if (!isRecord(auth) || typeof auth.getUser !== 'function') {
    throw new DataAccessError('Supabase 客户端无效：缺少 auth.getUser()')
  }
  if (typeof value.from !== 'function') {
    throw new DataAccessError('Supabase 客户端无效：缺少 from()')
  }
  return value as unknown as SupabaseClientLike
}

function readString(row: Record<string, unknown>, field: string, max: number): string {
  const value = row[field]
  if (typeof value !== 'string') {
    throw new DataAccessError(`数据库返回的 ${field} 不是字符串`)
  }
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > max) {
    throw new DataAccessError(`数据库返回的 ${field} 长度不合法`)
  }
  return trimmed
}

function readUuid(row: Record<string, unknown>, field: string): string {
  const value = row[field]
  if (!isUuid(value)) {
    throw new DataAccessError(`数据库返回的 ${field} 不是合法 UUID`)
  }
  return normalizeUuid(value)
}

function readNullableUuid(row: Record<string, unknown>, field: string): string | null {
  const value = row[field]
  if (value === null || value === undefined) return null
  if (!isUuid(value)) {
    throw new DataAccessError(`数据库返回的 ${field} 不是合法 UUID`)
  }
  return normalizeUuid(value)
}

function readNumber(row: Record<string, unknown>, field: string): number {
  const value = row[field]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new DataAccessError(`数据库返回的 ${field} 不是有限数字`)
  }
  return value
}

function readNullableNumber(row: Record<string, unknown>, field: string): number | null {
  const value = row[field]
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new DataAccessError(`数据库返回的 ${field} 不是有限数字`)
  }
  return value
}

function readInteger(row: Record<string, unknown>, field: string): number {
  const value = readNumber(row, field)
    if (!Number.isInteger(value)) {
    throw new DataAccessError(`数据库返回的 ${field} 不是整数`)
  }
  return value
}

export function parseProfileRow(value: unknown): Profile {
  if (!isRecord(value)) throw new DataAccessError('数据库返回的账号资料格式异常')
  const role = value.role
  if (role !== 'student' && role !== 'teacher') {
    throw new DataAccessError('数据库返回的账号角色无效')
  }
  return {
    id: readUuid(value, 'id'),
    role: role as Role,
    name: readString(value, 'name', 40),
  }
}

export function parseLevelRow(value: unknown): Level {
  if (!isRecord(value)) throw new DataAccessError('数据库返回的关卡格式异常')
  const chapter = readInteger(value, 'chapter')
  const index = readInteger(value, 'index')
  const targetStars = readInteger(value, 'target_stars')
  if (chapter < 1 || chapter > 20) throw new DataAccessError('数据库返回的关卡章节无效')
  if (index < 1 || index > 20) throw new DataAccessError('数据库返回的关卡序号无效')
  if (targetStars < 1 || targetStars > 3) throw new DataAccessError('数据库返回的关卡目标星无效')
  return {
    id: readUuid(value, 'id'),
    songId: readUuid(value, 'song_id'),
    chapter,
    index,
    title: readString(value, 'title', 80),
    targetStars: targetStars as Level['targetStars'],
  }
}

export function parseAttemptRow(value: unknown): Attempt {
  if (!isRecord(value)) throw new DataAccessError('数据库返回的练习报告格式异常')
  const mode = value.mode
  if (mode !== 'follow' && mode !== 'continuous') {
    throw new DataAccessError('数据库返回的练习模式无效')
  }
  const createdAt = value.created_at
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) {
    throw new DataAccessError('数据库返回的 created_at 无效')
  }
  const levelId = readNullableUuid(value, 'level_id')
  return {
    id: readUuid(value, 'id'),
    userId: readUuid(value, 'user_id'),
    songId: readUuid(value, 'song_id'),
    levelId,
    mode,
    score: readNumber(value, 'score'),
    pitchPct: readNumber(value, 'pitch_pct'),
    completeness: readNumber(value, 'completeness'),
    rhythmPct: readNullableNumber(value, 'rhythm_pct'),
    avgCents: readNullableNumber(value, 'avg_cents'),
    createdAt,
  }
}

function mapPostgrestError(error: PostgrestErrorLike, fallback: string): never {
  switch (error.code) {
    case '23505':
      throw new DataConflictError('同一 attempt ID 已存在且内容不同', { cause: error })
    case '23503':
    case '23514':
    case '22P02':
      throw new DataValidationError('attempt', '报告数据不符合数据库约束', { cause: error })
    case '42501':
      throw new DataAccessError('没有权限写入该数据', { cause: error })
    case 'PGRST301':
    case 'PGRST302':
      throw new AuthRequiredError('登录状态已失效，请重新登录', { cause: error })
    default:
      throw new DataAccessError(fallback, { cause: error })
  }
}

/**
 * Supabase/Postgres 实现。
 *
 * 身份绑定：provider 在构造时固定“本次会话的学习者”，此后每次读写都会在发起前
 * 核对 SDK 当前账号是否仍是它：
 *   - 换号 / 另一标签页退出后，旧 provider 立刻失效（SessionChangedError）并永久
 *     拒绝后续操作，迟到的请求不会把报告写到新账号名下；
 *   - 列表读取始终按绑定的 user_id 过滤，不会把新账号的数据读进旧页面；
 *   - user_id 不从入参读取：插入时不发送 user_id，交给数据库 auth.uid() 默认值；
 *   - created_at 不发送，交给数据库时钟（20250101000200 迁移保证客户端值被忽略）；
 *   - 重复提交同一 attempt id：主键冲突后读回原记录，内容一致返回原记录，不一致抛冲突。
 */
export class SupabaseDataProvider implements DataProvider {
  private readonly client: SupabaseClientLike
  private readonly userId: string
  private stale = false

  constructor(client: unknown, sessionUserId: string) {
    this.client = assertSupabaseClient(client)
    if (!isUuid(sessionUserId)) {
      throw new DataValidationError(
        'sessionUserId',
        'SupabaseDataProvider 需要一个本次会话的 user id（UUID）',
      )
    }
    this.userId = normalizeUuid(sessionUserId)
  }

  /** 当前绑定的学习者；换号后不再变化，供 UI 调试/断言使用。 */
  get sessionUserId(): string {
    return this.userId
  }

  /** 会话是否已经失效（账号变更 / 跨标签页退出）。 */
  get isStale(): boolean {
    return this.stale
  }

  async getProfile(): Promise<Profile | null> {
    await this.assertIdentity()
    const { data, error } = await this.client
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', this.userId)
      .maybeSingle()

    if (error) mapPostgrestError(error, '读取账号资料失败')
    if (!data) return null
    return parseProfileRow(data)
  }

  async listLevels(): Promise<Level[]> {
    const { data, error } = await this.client
      .from('levels')
      .select(LEVEL_COLUMNS)
      .order('index', { ascending: true })

    if (error) mapPostgrestError(error, '读取关卡目录失败')
    if (!Array.isArray(data)) throw new DataAccessError('数据库返回的关卡目录格式异常')
    return data.map(parseLevelRow).sort((a, b) => a.index - b.index)
  }

  async listAttempts(): Promise<Attempt[]> {
    // 用绑定的 user_id 过滤：即使 SDK 已经换成另一个账号，旧页面也读不到新账号的数据。
    await this.assertIdentity()
    const { data, error } = await this.client
      .from('attempts')
      .select(ATTEMPT_COLUMNS)
      .eq('user_id', this.userId)
      .order('created_at', { ascending: true })

    if (error) mapPostgrestError(error, '读取练习记录失败')
    if (!Array.isArray(data)) throw new DataAccessError('数据库返回的练习记录格式异常')

    return data.map(row => {
      const attempt = parseAttemptRow(row)
      if (attempt.userId !== this.userId) {
        throw new DataAccessError('数据库返回了其他学习者的练习记录')
      }
      return attempt
    })
  }

  async saveAttempt(input: AttemptInput): Promise<Attempt> {
    // 1. 先做与存储无关的输入校验（UUID 归一化到小写，数值保留原始精度）。
    const normalized = normalizeAttemptInput(input)

    // 2. 写入前确认身份没有变：变了就绝不下发 insert。
    await this.assertIdentity()

    // 3. levelId 非空时校验与 songId 一致（数据库复合外键是最后防线）。
    if (normalized.levelId !== null) {
      const { data, error } = await this.client
        .from('levels')
        .select('id, song_id')
        .eq('id', normalized.levelId)
        .maybeSingle()

      if (error) mapPostgrestError(error, '读取关卡失败')
      const levelSongId = isRecord(data) && typeof data.song_id === 'string' ? data.song_id : null
      assertLevelSongMatch(normalized, levelSongId)
    }

    const payload = {
      id: normalized.id,
      song_id: normalized.songId,
      level_id: normalized.levelId,
      mode: normalized.mode,
      score: normalized.score,
      pitch_pct: normalized.pitchPct,
      completeness: normalized.completeness,
      rhythm_pct: normalized.rhythmPct,
      avg_cents: normalized.avgCents,
    }

    const { data, error } = await this.client
      .from('attempts')
      .insert(payload)
      .select(ATTEMPT_COLUMNS)
      .single()

    if (!error) {
      const attempt = parseAttemptRow(data)
      if (attempt.userId !== this.userId) {
        // 极端竞态：校验后、insert 前 SDK 换了账号。报告可能已落在另一个用户名下，
        // 这里标记失效并报错，让调用方回到登录页；后续请求不会再发出。
        this.stale = true
        throw new SessionChangedError('保存期间登录账号发生变化，请重新登录后重试')
      }
      return attempt
    }

    if (error.code === '23505') {
      const existing = await this.findAttempt(normalized.id)
      if (
        existing &&
        existing.userId === this.userId &&
        sameAttemptContent(existing, normalized)
      ) {
        return existing
      }
      throw new DataConflictError('同一 attempt ID 已存在且内容不同', { cause: error })
    }

    mapPostgrestError(error, '保存练习报告失败')
  }

  private async findAttempt(id: string): Promise<Attempt | null> {
    const { data, error } = await this.client
      .from('attempts')
      .select(ATTEMPT_COLUMNS)
      .eq('id', normalizeUuid(id))
      .maybeSingle()

    if (error) mapPostgrestError(error, '读取已存在的练习报告失败')
    if (!data) return null
    return parseAttemptRow(data)
  }

  /**
   * 核对 SDK 当前账号仍是构造时绑定的学习者。
   * 一旦发现变化就永久失效（fail-closed），不再发出任何读写。
   */
  private async assertIdentity(): Promise<void> {
    if (this.stale) {
      throw new SessionChangedError()
    }
    const { data, error } = await this.client.auth.getUser()
    if (error) mapPostgrestError(error, '登录状态校验失败')
    const user = isRecord(data) ? data.user : null
    const liveId = isRecord(user) && isUuid(user.id) ? normalizeUuid(user.id) : null
    if (!liveId) {
      throw new AuthRequiredError()
    }
    if (liveId !== this.userId) {
      this.stale = true
      throw new SessionChangedError()
    }
  }
}

/**
 * 供主控构造 SupabaseDataProvider 的便捷入口。
 * sessionUserId 必须是当前会话（AuthSession.userId）的学习者 ID：
 * 这是“在途请求绑定发起者身份”的唯一来源，不能从入参或 SDK 实时读取。
 */
export function createSupabaseDataProvider(
  client: unknown,
  sessionUserId: string,
): SupabaseDataProvider {
  return new SupabaseDataProvider(client, sessionUserId)
}

/** 供登录控制器复用：按 user id 读取受 RLS 保护的 profiles 行。 */
export function createSupabaseProfileLoader(
  client: unknown,
): (userId: string) => Promise<Profile | null> {
  const supabase = assertSupabaseClient(client)
  return async (userId: string) => {
    if (!isUuid(userId)) throw new DataValidationError('userId', 'userId 必须是合法 UUID')
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle()
    if (error) mapPostgrestError(error, '读取账号资料失败')
    return data ? parseProfileRow(data) : null
  }
}
