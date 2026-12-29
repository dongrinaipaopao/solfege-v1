import type { AttemptInput, Level, PracticeReport } from '@solfege/core/practice'
import type { AttemptMode, PracticeResult } from './types'

const MODES: readonly AttemptMode[] = ['follow', 'continuous']

/**
 * Attempt ids are database UUIDs: the provider rejects anything else, so a
 * retry with a hand-written id can never recover. Both the id generator and the
 * runtime parser use this one pattern.
 */
const ATTEMPT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export class AttemptInputError extends Error {
  readonly errors: string[]

  constructor(errors: string[]) {
    super(errors.join('；'))
    this.name = 'AttemptInputError'
    this.errors = errors
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** True for a UUID the provider accepts as an attempt id. */
export function isAttemptId(value: unknown): value is string {
  return typeof value === 'string' && ATTEMPT_ID_PATTERN.test(value)
}

function checkPercentage(value: unknown, label: string): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    return `${label}必须是 0–100 的百分值`
  }
  return null
}

function checkNullablePercentage(value: unknown, label: string): string | null {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    return `${label}必须是 0–100 的百分值或 null`
  }
  return null
}

function checkNullableCents(value: unknown, label: string): string | null {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return `${label}必须是有限数值或 null`
  }
  return null
}

/**
 * Validates a practice report at runtime.
 *
 * The report crosses a route/navigation boundary, so this treats the value as
 * untrusted input: missing fields, wrong types and out-of-range numbers are all
 * rejected instead of being rendered or saved.
 */
export function validatePracticeReport(report: unknown): string[] {
  if (!isRecord(report)) return ['练习报告必须是对象']

  const errors: string[] = []
  const score = checkPercentage(report.score, '总分')
  if (score) errors.push(score)

  const pitch = checkPercentage(report.pitchPct, '音准')
  if (pitch) errors.push(pitch)

  const completeness = checkPercentage(report.completeness, '完整度')
  if (completeness) errors.push(completeness)

  const rhythm = checkNullablePercentage(report.rhythmPct, '时值')
  if (rhythm) errors.push(rhythm)

  const cents = checkNullableCents(report.avgCents, '平均音分')
  if (cents) errors.push(cents)

  return errors
}

/**
 * Validates the exact payload sent to `DataProvider.saveAttempt`.
 *
 * Percentages follow the API contract: 0–100, or null when the practice engine
 * has no rhythm/cents result. The id must be the UUID generated when practice
 * started, because retrying a failed save reuses it.
 */
export function validateAttemptInput(input: unknown): string[] {
  if (!isRecord(input)) return ['成绩数据必须是对象']

  const errors = validatePracticeReport(input)

  if (typeof input.id !== 'string' || input.id.trim() === '') {
    errors.push('成绩 id 不能为空')
  } else if (!isAttemptId(input.id)) {
    errors.push('成绩 id 必须是练习开始时生成的 UUID')
  }
  if (!MODES.includes(input.mode as AttemptMode)) {
    errors.push('练习模式必须是 follow 或 continuous')
  }
  if (typeof input.songId !== 'string' || input.songId.trim() === '') {
    errors.push('曲目 id 不能为空')
  }
  if (
    input.levelId !== null &&
    (typeof input.levelId !== 'string' || input.levelId.trim() === '')
  ) {
    errors.push('关卡 id 必须是字符串或 null')
  }

  return errors
}

export function assertValidAttemptInput(input: unknown): asserts input is AttemptInput {
  const errors = validateAttemptInput(input)
  if (errors.length > 0) throw new AttemptInputError(errors)
}

export type AttemptInputParse =
  | { ok: true; input: AttemptInput }
  | { ok: false; errors: string[] }

/**
 * Parses a report that came from another route or from navigation state.
 *
 * The returned input is a field-by-field copy, so later mutation of the host's
 * object cannot change a retry payload.
 */
export function parseAttemptInput(raw: unknown): AttemptInputParse {
  const errors = validateAttemptInput(raw)
  if (errors.length > 0) return { ok: false, errors }

  const value = raw as AttemptInput
  return {
    ok: true,
    input: {
      id: value.id,
      mode: value.mode,
      songId: value.songId,
      levelId: value.levelId,
      score: value.score,
      pitchPct: value.pitchPct,
      completeness: value.completeness,
      rhythmPct: value.rhythmPct,
      avgCents: value.avgCents,
    },
  }
}

/**
 * Checks that a report belongs to the level used for display and replay.
 *
 * The settlement route gets `input` and `level` from two different places; a
 * mismatch would save a result under the wrong level or show a level the report
 * does not belong to.
 */
export function validateHandoffConsistency(
  input: AttemptInput,
  level: Level | null,
): string[] {
  if (level === null) {
    return input.levelId === null
      ? []
      : [`关卡 ${input.levelId} 缺少关卡信息，无法确认成绩属于哪一关`]
  }
  const errors: string[] = []
  if (input.levelId !== level.id) {
    errors.push(
      `成绩关卡 ${input.levelId === null ? 'null' : input.levelId} 与当前关卡 ${level.id} 不一致`,
    )
  }
  if (input.songId !== level.songId) {
    errors.push('练习曲目与关卡曲目不一致，不能写入该关成绩')
  }
  return errors
}

/** Generates the stable id used for one attempt and all of its save retries. */
export function createAttemptId(): string {
  const cryptoApi = globalThis.crypto
  if (!cryptoApi || typeof cryptoApi.randomUUID !== 'function') {
    throw new Error('当前环境不支持 crypto.randomUUID，无法生成练习 id')
  }
  return cryptoApi.randomUUID()
}

/**
 * Converts a finished practice result into the settlement payload.
 *
 * The practice module owns the report; the challenge layer owns `levelId`.
 * Passing `null` means independent practice, which never affects progression.
 */
export function buildAttemptInput(level: Level | null, result: PracticeResult): AttemptInput {
  // Kept as an untyped record on purpose: the practice module can be JavaScript,
  // so a missing or mistyped report field must fail validation instead of being
  // coerced (e.g. undefined rhythm must not silently become null).
  const candidate: Record<string, unknown> = {
    id: result?.id,
    mode: result?.mode,
    songId: result?.songId,
    levelId: level?.id ?? null,
    score: result?.report?.score,
    pitchPct: result?.report?.pitchPct,
    completeness: result?.report?.completeness,
    rhythmPct: result?.report?.rhythmPct,
    avgCents: result?.report?.avgCents,
  }

  const errors = validateAttemptInput(candidate)
  if (level !== null && result?.songId !== level.songId) {
    errors.push('练习曲目与关卡曲目不一致，不能写入该关成绩')
  }

  if (errors.length > 0) throw new AttemptInputError(errors)

  const report = result.report
  return {
    id: result.id,
    mode: result.mode,
    songId: result.songId,
    levelId: level?.id ?? null,
    score: report.score,
    pitchPct: report.pitchPct,
    completeness: report.completeness,
    rhythmPct: report.rhythmPct,
    avgCents: report.avgCents,
  }
}
