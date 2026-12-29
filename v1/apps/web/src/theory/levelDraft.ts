import { THEORY_LEVELS } from './levels'
import { readOrders } from './optionOrder'
import { alreadySettled, UPGRADES, type TheoryProgress } from './room'
import { hintOption } from './scoring'
import type { TheoryLevel } from './types'
import { isRoundId } from './validate'

/**
 * 闯关作答草稿：只存当前关，预览其他概念卡不影响续答。
 * 与模拟卷草稿（solfege.theory.mock.draft.v1）、学习进度（solfege.theory.v1）互不混用。
 */
export const LEVEL_DRAFT_KEY = 'solfege.theory.level.draft.v1'

/** 结构版本；不匹配时整份丢弃，避免旧格式混进新逻辑。 */
export const LEVEL_DRAFT_VERSION = 1

export interface LevelDraft {
  version: typeof LEVEL_DRAFT_VERSION
  levelId: string
  roundId?: string
  /** questionId -> 选项下标；只存题库里认得的题。 */
  answers: Record<string, number>
  /** 当前题号。 */
  index: number
  /** 兼容早期 v1 草稿，缺省时从作答重放。 */
  shieldUsed?: boolean
  orders?: number[][]
  /** 每消耗一次乐器架提示记一个题号，不保存选项文字或正确答案。 */
  hints?: string[]
}

export type LevelDraftInput = Omit<LevelDraft, 'version'>

/** 只给一次练习编号，无设备标识。普通 HTTP 也可以使用。 */
export function newRoundId() {
  const parts = new Uint32Array(4)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(parts)
  else for (let i = 0; i < parts.length; i++) parts[i] = Math.random() * 0x100000000
  return Array.from(parts, n => n.toString(16).padStart(8, '0')).join('')
}

/** 存储空间满时仍可读取和清除，交给实际的写入操作处理额度错误。 */
function draftStorage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}

const maxHints = UPGRADES.find(u => u.id === 'instrument')?.costs.length ?? 0

/** 与答题时使用同一套排除顺序。不能隐藏正确答案或恢复时的已选项。 */
export function hiddenOptions(question: TheoryLevel['questions'][number], hints: readonly string[]) {
  const hidden: number[] = []
  for (const id of hints) {
    if (id !== question.id) continue
    const option = hintOption(question.answer, question.options.length, hidden)
    if (option !== null) hidden.push(option)
  }
  return hidden
}

/** 题库里的关卡；导入关卡不在其中，草稿不支持它们。 */
function builtinLevel(levelId: unknown): TheoryLevel | undefined {
  if (typeof levelId !== 'string') return undefined
  return THEORY_LEVELS.find(entry => entry.id === levelId)
}

/** 存储里的 levelId 只用来判断「是不是同一关」，不参与题面重建。 */
function peekLevelId(raw: string): string | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const value = (parsed as { levelId?: unknown }).levelId
    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
}

/**
 * 仅在 JSON.parse 成功后扫描 answers 的直接键。跳过字符串内容和嵌套对象，
 * 按 JSON 规则解码键名，防止转义写法绕过重复检测。
 */
function answerKeyCounts(raw: string): Map<string, number> {
  const counts = new Map<string, number>()
  let depth = 0
  let inAnswers = false
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (ch === '{' || ch === '[') depth++
    if (ch === '}' || ch === ']') depth--
    if (ch !== '"') continue
    const start = i
    while (raw[++i] !== '"') {
      if (raw[i] === '\\') i++
    }
    let next = i + 1
    while (raw[next] === ' ' || raw[next] === '\t' || raw[next] === '\r' || raw[next] === '\n') next++
    if (raw[next] !== ':') continue
    const key: string = JSON.parse(raw.slice(start, i + 1))
    if (depth === 1) inAnswers = key === 'answers'
    if (depth === 2 && inAnswers) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/**
 * 只认得出自内置题库的题：题号必须能在 `levelId + questionId` 定位到，
 * 选项下标必须在四个选项之内。不合格的**单项**直接丢掉（不影响同一份草稿里
 * 其它答过的题）；只有 version 不符、levelId 不是当前关、题面无法重建时整份丢弃。
 */
export function parseLevelDraft(raw: string, levelId: string): LevelDraft | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  const candidate = parsed as Partial<LevelDraft>
  // 版本不符整份丢弃：旧格式的字段含义可能已经变了。
  if (candidate.version !== LEVEL_DRAFT_VERSION) return null
  if (candidate.levelId !== levelId) return null

  const level = builtinLevel(candidate.levelId)
  if (!level) return null

  const answers: Record<string, number> = {}
  const rawAnswers = candidate.answers
  if (typeof rawAnswers === 'object' && rawAnswers !== null && !Array.isArray(rawAnswers)) {
    const counts = answerKeyCounts(raw)
    for (const [questionId, option] of Object.entries(rawAnswers)) {
      const question = level.questions.find(entry => entry.id === questionId)
      // 无来源题号（旧版本、别的关卡或手改的键）：丢这一项。
      if (!question) continue
      // 重复题号：JSON.parse 只留最后一个，原始文本里出现两次就整项丢掉。
      if (counts.get(questionId) !== 1) continue
      // 下标必须是该题选项范围内的整数。
      if (typeof option !== 'number' || !Number.isInteger(option)) continue
      if (option < 0 || option >= question.options.length) continue
      answers[questionId] = option
    }
  }

  // 保留正常作答后的反馈页。游标损坏时定位到首道未答题，全答完只允许查看结果。
  const firstMissing = level.questions.findIndex(q => !Object.hasOwn(answers, q.id))
  const feedbackIndex = (firstMissing === -1 ? level.questions.length : firstMissing) - 1
  const showingFeedback = feedbackIndex >= 0 && candidate.index === feedbackIndex &&
    Object.keys(answers).length === feedbackIndex + 1
  const index = showingFeedback ? feedbackIndex : Math.max(0, firstMissing)

  const draft: LevelDraft = { version: LEVEL_DRAFT_VERSION, levelId: level.id, answers, index }
  if (isRoundId(candidate.roundId)) draft.roundId = candidate.roundId
  const orders = readOrders(candidate.orders, level.questions)
  if (orders) draft.orders = orders
  if (typeof candidate.shieldUsed === 'boolean') draft.shieldUsed = candidate.shieldUsed
  if (Array.isArray(candidate.hints) && candidate.hints.length && candidate.hints.length <= maxHints) {
    const hints: string[] = []
    for (const id of candidate.hints) {
      const q = level.questions.find(item => item.id === id)
      if (!q || (id !== level.questions[index].id && !Object.hasOwn(answers, id))) continue
      const excluded = hiddenOptions(q, [...hints, id])
      if (!excluded.includes(answers[id])) hints.push(id)
    }
    if (hints.length) draft.hints = hints
  }
  return draft
}

/**
 * 写入草稿。导入关卡不在内置题库里，不写（否则读回时必然被丢弃）。
 * 一个 key 只存当前关，所以写入新关会直接覆盖旧关。
 */
export function saveLevelDraft(draft: LevelDraftInput): boolean {
  if (!builtinLevel(draft.levelId)) return false
  const store = draftStorage()
  if (!store) return false
  try {
    const payload: LevelDraft = {
      version: LEVEL_DRAFT_VERSION,
      levelId: draft.levelId,
      roundId: draft.roundId,
      answers: { ...draft.answers },
      index: draft.index,
      shieldUsed: draft.shieldUsed,
      orders: draft.orders,
      hints: draft.hints?.length ? draft.hints : undefined,
    }
    store.setItem(LEVEL_DRAFT_KEY, JSON.stringify(payload))
    return true
  } catch {
    return false
  }
}

/**
 * 读回当前关的草稿。存的是别的关（切关/上一个演示）就先清掉再返回空，
 * 保证不同关卡互不串题。
 */
export function loadLevelDraft(levelId: string): LevelDraft | null {
  const store = draftStorage()
  if (!store) return null
  try {
    const raw = store.getItem(LEVEL_DRAFT_KEY)
    if (!raw) return null
    if (peekLevelId(raw) !== levelId) {
      store.removeItem(LEVEL_DRAFT_KEY)
      return null
    }
    return parseLevelDraft(raw, levelId)
  } catch {
    return null
  }
}

/** 首页和概念卡只预览草稿，不触发切关清理。 */
export function pendingDraft(progress?: TheoryProgress) {
  try {
    const raw = draftStorage()?.getItem(LEVEL_DRAFT_KEY)
    if (!raw) return null
    const level = builtinLevel(peekLevelId(raw))
    if (!level) return null
    const draft = parseLevelDraft(raw, level.id)
    if (progress && alreadySettled(progress, level.id, draft?.roundId)) return null
    return draft && (Object.keys(draft.answers).length || draft.hints?.length) ? { level, draft } : null
  } catch {
    return null
  }
}

export function pendingLevel(progress?: TheoryProgress) {
  return pendingDraft(progress)?.level ?? null
}

/** 结算后（或重新开始）清掉草稿。 */
export function clearLevelDraft(): void {
  try {
    draftStorage()?.removeItem(LEVEL_DRAFT_KEY)
  } catch {
    // 清除失败不影响结果页。
  }
}
