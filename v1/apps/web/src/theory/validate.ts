import type { TheoryLevel, TheoryQuestion } from './types'

/** 自编关卡和个人备份共用同一套结构检查。 */
export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
export function integer(value: unknown, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max
}
export function label(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
export function isRoundId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
}
export function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(v => typeof v === 'string')
}
export function question(q: unknown): q is TheoryQuestion {
  return record(q) && label(q.id) && label(q.prompt) && strings(q.options) &&
    q.options.length >= 2 && q.options.length <= 4 && q.options.every(label) &&
    integer(q.answer, q.options.length - 1) && typeof q.explanation === 'string' &&
    (q.image === undefined || typeof q.image === 'string')
}
export function isCustomLevel(v: unknown): v is TheoryLevel {
  if (!record(v) || !label(v.id) || !v.id.startsWith('custom-') || v.id.length <= 7 ||
      !label(v.title) || !label(v.chapter) || !integer(v.index) || !label(v.knowledgePoint)) return false
  const c = v.concept
  return record(c) && label(c.definition) && strings(c.points) && strings(c.pitfalls) &&
    typeof c.example === 'string' && (c.image === undefined || typeof c.image === 'string') &&
    Array.isArray(v.questions) && v.questions.length > 0 && v.questions.every(question) &&
    new Set(v.questions.map(q => q.id)).size === v.questions.length
}

export function checkBackupField(condition: unknown, field: string): asserts condition {
  if (!condition) throw new Error(`备份格式有误：${field}`)
}
