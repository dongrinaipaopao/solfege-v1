import type { AttemptInput, Level } from '@solfege/core/practice'
import {
  AttemptInputError,
  parseAttemptInput,
  validateHandoffConsistency,
} from './attempt'
import type {
  ChallengeSession,
  HandoffRejection,
  SettlementHandoff,
} from './types'

/** Builds the session descriptor the host must pass to every challenge page. */
export function createChallengeSession(
  key: string,
  learnerId: string | null = null,
): ChallengeSession {
  if (typeof key !== 'string' || key.trim() === '') {
    throw new Error('会话键不能为空：请使用数据源 + 学习者 + 会话代次组成稳定字符串')
  }
  return { key, learnerId: learnerId ?? null }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Runtime check for a level that arrived through navigation state. */
export function parseLevel(raw: unknown): Level | null {
  if (!isRecord(raw)) return null
  const { id, songId, chapter, index, title, targetStars } = raw
  if (typeof id !== 'string' || id.trim() === '') return null
  if (typeof songId !== 'string' || songId.trim() === '') return null
  if (typeof chapter !== 'number' || !Number.isFinite(chapter)) return null
  if (typeof index !== 'number' || !Number.isFinite(index)) return null
  if (typeof title !== 'string') return null
  if (targetStars !== 1 && targetStars !== 2 && targetStars !== 3) return null
  return { id, songId, chapter, index, title, targetStars }
}

/**
 * Validates a finished practice report and packages it for the settlement route.
 *
 * The practice module should call this once when recording finishes: an invalid
 * report or a report that does not match the level throws before it can reach a
 * route or the provider.
 */
export function createSettlementHandoff(
  session: ChallengeSession,
  input: unknown,
  level: Level | null,
): SettlementHandoff {
  const parsed = parseAttemptInput(input)
  if (!parsed.ok) throw new AttemptInputError(parsed.errors)

  const consistency = validateHandoffConsistency(parsed.input, level)
  if (consistency.length > 0) throw new AttemptInputError(consistency)

  return {
    sessionKey: session.key,
    learnerId: session.learnerId,
    input: parsed.input,
    level,
  }
}

/**
 * Parses a handoff that came back from navigation state.
 *
 * Everything is treated as runtime input: hosts are typed TS or plain JS, and
 * browser history survives reloads, so the shape cannot be trusted.
 */
export function readSettlementHandoff(
  raw: unknown,
): { ok: true; handoff: SettlementHandoff } | { ok: false; errors: string[] } {
  if (!isRecord(raw)) return { ok: false, errors: ['导航交接数据缺失或不是对象'] }

  if (typeof raw.sessionKey !== 'string' || raw.sessionKey.trim() === '') {
    return { ok: false, errors: ['导航交接数据缺少会话键，无法确认成绩归属'] }
  }
  if (raw.learnerId !== null && typeof raw.learnerId !== 'string') {
    return { ok: false, errors: ['导航交接数据的学习者 id 必须是字符串或 null'] }
  }

  const parsed = parseAttemptInput(raw.input)
  if (!parsed.ok) return { ok: false, errors: parsed.errors }

  let level: Level | null = null
  if (raw.level !== null && raw.level !== undefined) {
    level = parseLevel(raw.level)
    if (!level) return { ok: false, errors: ['导航交接数据缺少合法关卡信息'] }
  }

  // The level/report cross-check stays in the settlement so a mismatched report
  // is shown as an invalid settlement (with a way back and zero saves) instead
  // of disappearing behind a map notice.
  return {
    ok: true,
    handoff: {
      sessionKey: raw.sessionKey,
      learnerId: raw.learnerId ?? null,
      input: parsed.input,
      level,
    },
  }
}

/**
 * Rejects a handoff captured in another session.
 *
 * This is the rule that stops an old report from being retried into a new
 * learner after signing out or switching account.
 */
export function validateHandoffSession(
  session: ChallengeSession,
  handoff: SettlementHandoff,
): HandoffRejection | null {
  if (handoff.sessionKey !== session.key) {
    return {
      reason: 'session-mismatch',
      message: '这笔成绩来自其他会话（可能已退出或切换数据源），已作废，不会保存。',
    }
  }
  if (handoff.learnerId !== session.learnerId) {
    return {
      reason: 'learner-mismatch',
      message: '登录身份已变更，上一笔成绩已作废，不会保存到当前身份。',
    }
  }
  return null
}
