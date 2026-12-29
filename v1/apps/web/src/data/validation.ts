import type { AttemptInput } from '@solfege/core/practice'
import { DataValidationError } from './errors'

/** 通用 UUID 校验（接受 v1–v5；目录与 seed 使用固定 v4 UUID）。 */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export interface AttemptContent {
  id: string
  mode: AttemptInput['mode']
  songId: string
  levelId: string | null
  score: number
  pitchPct: number
  completeness: number
  rhythmPct: number | null
  avgCents: number | null
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

/**
 * UUID 的唯一规范形式：小写。
 *
 * PostgreSQL 回读 uuid 时永远是小写；IndexedDB 则以字符串为键。若两端保留调用方
 * 输入的大小写，同一个 attempt ID 会变成两条记录，重试也会被误判成冲突。
 * 因此目录查询、写入、比较之前都必须先过这一层。
 */
export function normalizeUuid(value: string): string {
  return value.toLowerCase()
}

export function parseUuid(value: unknown, field: string): string {
  if (!isUuid(value)) {
    throw new DataValidationError(field, `${field} 必须是合法 UUID`)
  }
  return normalizeUuid(value)
}

function parsePercentage(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new DataValidationError(field, `${field} 必须是 0–100 的有限数字`)
  }
  if (value < 0 || value > 100) {
    throw new DataValidationError(field, `${field} 必须位于 0–100`)
  }
  return value
}

function parseNullablePercentage(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null
  return parsePercentage(value, field)
}

function parseNullableCents(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new DataValidationError(field, `${field} 必须是有限数字或 null`)
  }
  return value
}

/**
 * 运行时校验一次练习报告。DataProvider 的入参可能来自调用方/网络，
 * 不能只依赖 TypeScript 类型。
 *
 * 注意：数值按评分引擎产出原样保留，不做小数位舍入。
 * 舍入会让两份不同的原始输入变成“同一份”，也会把 59.6 变成 60 从而改变星数；
 * 重复提交的一致性靠 UUID + 原始数值的精确比较保证（double 在 JSON/Postgres
 * 往返中保持同一个 IEEE-754 值）。
 */
export function parseAttemptInput(value: unknown): AttemptInput {
  if (!isRecord(value)) {
    throw new DataValidationError('attempt', '练习报告必须是对象')
  }

  const mode = value.mode
  if (mode !== 'follow' && mode !== 'continuous') {
    throw new DataValidationError('mode', "mode 必须是 'follow' 或 'continuous'")
  }

  let levelId: string | null = null
  if (value.levelId !== null && value.levelId !== undefined) {
    levelId = parseUuid(value.levelId, 'levelId')
  }

  return {
    id: parseUuid(value.id, 'id'),
    mode,
    songId: parseUuid(value.songId, 'songId'),
    levelId,
    score: parsePercentage(value.score, 'score'),
    pitchPct: parsePercentage(value.pitchPct, 'pitchPct'),
    completeness: parsePercentage(value.completeness, 'completeness'),
    rhythmPct: parseNullablePercentage(value.rhythmPct, 'rhythmPct'),
    avgCents: parseNullableCents(value.avgCents, 'avgCents'),
  }
}

/**
 * 归一化：校验 + UUID 统一小写。
 * 数值保持评分引擎产出的精度，不再舍入；保存与重试使用同一份数值。
 */
export function normalizeAttemptInput(value: unknown): AttemptInput {
  return parseAttemptInput(value)
}

/** levelId 可空；非空时必须与 song_id 对应，否则拒绝保存（UUID 大小写不敏感）。 */
export function assertLevelSongMatch(
  input: Pick<AttemptInput, 'levelId' | 'songId'>,
  levelSongId: string | null | undefined,
): void {
  if (input.levelId === null) return
  if (levelSongId === null || levelSongId === undefined) {
    throw new DataValidationError('levelId', '关卡不存在，无法保存报告')
  }
  if (normalizeUuid(levelSongId) !== normalizeUuid(input.songId)) {
    throw new DataValidationError('songId', 'songId 与 levelId 对应的曲目不一致')
  }
}

/**
 * 幂等比较：只看一次练习的内容，不看 userId / createdAt。
 * 同一 attempt id 且内容相同 → 返回原记录；内容不同 → 冲突。
 * UUID 统一小写后比较；数值按原样精确比较，不做舍入。
 */
export function sameAttemptContent(
  existing: AttemptContent,
  input: AttemptContent,
): boolean {
  return (
    normalizeUuid(existing.id) === normalizeUuid(input.id) &&
    existing.mode === input.mode &&
    normalizeUuid(existing.songId) === normalizeUuid(input.songId) &&
    (existing.levelId === null
      ? input.levelId === null
      : input.levelId !== null && normalizeUuid(existing.levelId) === normalizeUuid(input.levelId)) &&
    existing.score === input.score &&
    existing.pitchPct === input.pitchPct &&
    existing.completeness === input.completeness &&
    existing.rhythmPct === input.rhythmPct &&
    existing.avgCents === input.avgCents
  )
}
