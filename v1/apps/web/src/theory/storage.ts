import { allAttempts, alreadySettled, applyAttempt, applyPurchase, emptyProgress, RECENT_LIMIT, type PurchaseResult, type TheoryProgress } from './room'
import type { Stars, TheoryAttempt } from './types'
import { correctsTriad, reviewPlan, wrongEntries, type RecallEntry, type WrongEntry } from './review'
import {
  arrangeStudio, buyFacility, dayKey, deliverOrder, readAlbum, isDecor, isSpecialLesson, isStoredStudio, isStudioOrder,
  refreshOrders, scheduleSpecial, swapLesson, type SwapOffer, type LessonMode, type StudioDecor, type StudioResult, type StudioState,
} from './studio'
import type { TheoryLevel } from './types'
import { integer, isRoundId, record } from './validate'
import { loadCustomLevels, readEditableLevels, preservesQuestions } from './customLevels'
import { THEORY_LEVELS } from './levels'

const STORAGE_KEY = 'solfege.theory.v1'

function storage(): Storage | null {
  try {
    const candidate = (globalThis as { localStorage?: Storage }).localStorage
    if (!candidate) return null
    return candidate
  } catch {
    return null
  }
}

function isStars(value: unknown): value is Stars {
  return value === 0 || value === 1 || value === 2 || value === 3
}

function parseStudio(value: unknown, upgrades: TheoryProgress['upgrades']): StudioState | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Partial<StudioState>
  if (typeof raw.day !== 'string') return undefined
  const orders = Array.isArray(raw.orders) ? raw.orders.filter(isStudioOrder) : []
  const special = isSpecialLesson(raw.special, orders) ? raw.special : undefined
  const delivered = Number.isSafeInteger(raw.delivered) && (raw.delivered as number) >= 0 ? raw.delivered as number : 0
  const studio: StudioState = { day: raw.day, orders, delivered }
  if (special) studio.special = special
  const album = readAlbum(raw.album)
  if (album) studio.album = album
  if (isDecor(raw.decor, upgrades)) studio.decor = raw.decor
  return studio
}

function parseProgress(parsed: Partial<TheoryProgress>): TheoryProgress {
  const bestStars: Record<string, Stars> = {}
  if (parsed.bestStars && typeof parsed.bestStars === 'object') {
    for (const [key, value] of Object.entries(parsed.bestStars)) {
      if (isStars(value)) bestStars[key] = value
    }
  }
  const upgrades: Record<string, number> = {}
  if (parsed.upgrades && typeof parsed.upgrades === 'object') {
    for (const [key, value] of Object.entries(parsed.upgrades)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        upgrades[key] = Math.floor(value)
      }
    }
  }
  const studio = parseStudio(parsed.studio, upgrades)
  const readAttempts = (items: unknown) => Array.isArray(items)
    ? items
        .filter(
          (item): item is TheoryAttempt =>
            typeof item === 'object' && item !== null && typeof item.levelId === 'string' &&
            (item.roundId === undefined || isRoundId(item.roundId)) &&
            typeof item.finishedAt === 'string' && Number.isFinite(Date.parse(item.finishedAt)) &&
            [item.correct, item.total, item.maxCombo, item.points, item.stars].every(v => v === undefined || integer(v)),
        )
        .map(item => ({
          ...item,
          answers: Array.isArray(item.answers)
            ? item.answers.filter(
                answer =>
                  typeof answer === 'object' &&
                  answer !== null &&
                  typeof answer.questionId === 'string' &&
                  typeof answer.correct === 'boolean',
              )
            : [],
        }))
    : []
  return {
    points: typeof parsed.points === 'number' && parsed.points >= 0 ? Math.floor(parsed.points) : 0,
    upgrades,
    bestStars,
    ...(Array.isArray(parsed.importedBalances) ? { importedBalances: parsed.importedBalances.filter(v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)) } : {}),
    attempts: readAttempts(parsed.attempts).slice(-RECENT_LIMIT),
    ...(Array.isArray(parsed.archive) ? { archive: readAttempts(parsed.archive) } : {}),
    members: Array.isArray(parsed.members) ? parsed.members.filter(item => typeof item === 'string') : [],
    ...(studio ? { studio } : {}),
  }
}

type ProgressSource = {
  progress: TheoryProgress
  raw: string | null
  issue: 'blocked' | 'damaged' | null
}

/** 区分首次使用、暂时读不到和原始内容损坏。旧版本缺少的新字段仍可补全。 */
export function readProgressSource(): ProgressSource {
  const store = storage()
  const blocked: ProgressSource = { progress: emptyProgress(), raw: null, issue: 'blocked' }
  if (!store) return blocked
  let raw: string | null
  try { raw = store.getItem(STORAGE_KEY) } catch { return blocked }
  if (raw === null) return { progress: emptyProgress(), raw, issue: null }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!record(parsed)) return { progress: emptyProgress(), raw, issue: 'damaged' }
    const progress = parseProgress(parsed)
    const validCount = (value: unknown, count: number) =>
      value === undefined || (Array.isArray(value) && value.length === count)
    // 较早的汇总可能没有 answers。若原来有明细，显示时可以跳过坏项，保存时不能抹掉它。
    const intact = (value: unknown, kept: TheoryAttempt[]) =>
      value === undefined || (Array.isArray(value) && value.length === kept.length &&
        kept.every((a, i) => validCount(value[i].answers, a.answers.length)))
    const usable = (parsed.points === undefined || integer(parsed.points)) &&
      (parsed.bestStars === undefined || (record(parsed.bestStars) && Object.values(parsed.bestStars).every(isStars))) &&
      (parsed.upgrades === undefined || (record(parsed.upgrades) && Object.values(parsed.upgrades).every(n => integer(n)))) &&
      intact(parsed.attempts, progress.attempts) && intact(parsed.archive, progress.archive ?? []) &&
      validCount(parsed.members, progress.members.length) &&
      validCount(parsed.importedBalances, progress.importedBalances?.length ?? 0) &&
      (parsed.studio === undefined || isStoredStudio(parsed.studio, progress.upgrades))
    return { progress, raw, issue: usable ? null : 'damaged' }
  } catch {
    return { progress: emptyProgress(), raw, issue: 'damaged' }
  }
}

export function loadProgress(): TheoryProgress {
  return readProgressSource().progress
}

export function saveProgress(progress: TheoryProgress, source = readProgressSource()): boolean {
  const store = storage()
  if (!store || source.issue) return false
  try {
    // 不覆盖读取失败时的原件，也不把旧快照覆盖到其他标签页的新进度上。
    if (store.getItem(STORAGE_KEY) !== source.raw) return false
    store.setItem(STORAGE_KEY, JSON.stringify(progress))
    return true
  } catch {
    return false
  }
}

/** 写入失败时保留旧的历史最佳。 */
export function recordAttempt(attempt: TheoryAttempt, original?: TheoryLevel, timetable?: readonly TheoryLevel[]) {
  const source = readProgressSource()
  const { progress } = source
  if (!source.issue && alreadySettled(progress, attempt.levelId, attempt.roundId)) {
    return { saved: false, best: progress.bestStars[attempt.levelId] ?? 0, correctedTriad: false, duplicate: true }
  }
  if (original && attempt.levelId.startsWith('custom-')) {
    const current = loadCustomLevels().find(level => level.id === attempt.levelId)
    if (!current || !preservesQuestions(original, current) || current.questions.length !== original.questions.length) {
      return { saved: false, best: progress.bestStars[attempt.levelId] ?? 0, correctedTriad: false, changed: true }
    }
  }
  // ADR-037。直接练了推荐关，订单随成绩一起保存。没匹配上就让首次进店时优先安排新错题。
  const finished = new Date(attempt.finishedAt)
  const forecast = timetable && attempt.kind !== 'review' ? refreshOrders(progress, timetable, finished) : progress
  const scheduled = forecast.studio?.orders.some(o => o.levelId === attempt.levelId) ? forecast : progress
  // 备份用关卡和时间识别一笔结算。同毫秒连做两次不同练习时保留先后。
  const previous = allAttempts(progress)
  if (previous.some(a => a.finishedAt === attempt.finishedAt && a.levelId === attempt.levelId)) {
    const used = new Set(previous.filter(a => a.levelId === attempt.levelId).map(a => a.finishedAt))
    let ms = finished.getTime()
    while (used.has(new Date(ms).toISOString())) ms++
    attempt = { ...attempt, finishedAt: new Date(ms).toISOString() }
  }
  const next = applyAttempt(scheduled, attempt)
  const saved = saveProgress(next, source)
  return {
    saved,
    best: (saved ? next : progress).bestStars[attempt.levelId] ?? 0,
    correctedTriad: saved && correctsTriad(progress, attempt),
  }
}

/** 核对进入队列时的题目。导入题库可能在另一页被删除或同号替换。 */
function sameQuestion(current: WrongEntry | RecallEntry, original: WrongEntry | RecallEntry) {
  const a = current.question
  const b = original.question
  return current.levelId === original.levelId && a.id === b.id && a.prompt === b.prompt &&
    a.image === b.image && a.answer === b.answer && a.options.length === b.options.length &&
    a.options.every((option, index) => option === b.options[index])
}

/** 单题复习不发整关奖励，重复点击或另一标签页已订正时不再写入。 */
export function recordReview(levelId: string, questionId: string, correct: boolean, original?: WrongEntry): boolean {
  const source = readProgressSource()
  const { progress } = source
  const pending = wrongEntries(progress).find(entry =>
    entry.levelId === levelId && entry.question.id === questionId,
  )
  if (!pending || (original && (pending.lastWrongAt !== original.lastWrongAt || !sameQuestion(pending, original)))) return false
  return saveReview(source, levelId, questionId, correct)
}

/** 只能提交从当前到期列表中选取的这一轮，不能提前练或重复计入。 */
export function recordRecall(original: RecallEntry, correct: boolean): boolean {
  const source = readProgressSource()
  const { progress } = source
  const pending = reviewPlan(progress).due.find(item =>
    item.round === original.round && item.dueOn === original.dueOn &&
    item.lastCorrectAt === original.lastCorrectAt && sameQuestion(item, original),
  )
  return !!pending && saveReview(source, pending.levelId, pending.question.id, correct)
}

function saveReview(source: ProgressSource, levelId: string, questionId: string, correct: boolean) {
  const { progress } = source
  // 备份以关卡和时间去重。同一毫秒的两次作答也须保留先后关系。
  const last = progress.attempts.at(-1) ?? progress.archive?.at(-1)
  const time = Math.max(Date.now(), last ? Date.parse(last.finishedAt) + 1 : 0)
  if (!Number.isFinite(new Date(time).getTime())) return false
  const next = applyAttempt(progress, {
    kind: 'review', levelId, finishedAt: new Date(time).toISOString(),
    total: 1, correct: Number(correct), points: 0, stars: 0, maxCombo: 0,
    answers: [{ questionId, correct }],
  })
  return saveProgress(next, source)
}

export function purchaseUpgrade(id: string): PurchaseResult {
  const source = readProgressSource()
  const { progress } = source
  const result = applyPurchase(progress, id)
  if (result.ok && !saveProgress(result.progress, source)) return { ok: false, reason: 'storage', progress }
  return result
}

/** 进店或主动开始今日一练时，先按练习前的进度排课。同日复用原课表。 */
export function openStudio(levels: readonly TheoryLevel[], now = new Date()): TheoryProgress {
  return visitStudio(levels, now).progress
}

export function visitStudio(levels: readonly TheoryLevel[], now = new Date(), action: 'enter' | 'sync' = 'enter') {
  const source = readProgressSource()
  const { progress } = source
  // 另一页刚清空时，同步只读取最终状态。不要让还开着的琴房立刻重建一份存档。
  if (action === 'sync' && !source.issue && !progress.studio) return { progress, issue: null }
  const next = refreshOrders(progress, levels, now)
  const saved = next === progress || saveProgress(next, source)
  return { progress: next, issue: source.issue ?? (saved ? null : 'temporary' as const) }
}

function persist(result: StudioResult, source: ProgressSource): StudioResult {
  if (result.ok && !saveProgress(result.progress, source)) return { ok: false, reason: 'storage', progress: source.progress }
  return result
}

/** 重新读取，避免隔夜或在另一标签页操作后沿用过期的排课和金额。 */
function updateToday(change: (progress: TheoryProgress) => StudioResult): StudioResult {
  const source = readProgressSource()
  const { progress } = source
  if (!progress.studio) return { ok: false, reason: 'storage', progress }
  if (progress.studio.day !== dayKey(new Date())) return { ok: false, reason: 'unknown-order', progress }
  return persist(change(progress), source)
}

export function scheduleStudioLesson(orderId: string, mode: LessonMode | null): StudioResult {
  return updateToday(progress => scheduleSpecial(progress, orderId, mode))
}

export function swapStudioLesson(offer: SwapOffer): StudioResult {
  return updateToday(progress => {
    let levels: TheoryLevel[]
    try { levels = [...THEORY_LEVELS, ...readEditableLevels()] }
    catch { return { ok: false, reason: 'storage', progress } }
    return swapLesson(progress, offer, levels)
  })
}

export function deliverStudioOrder(orderId: string): StudioResult {
  return updateToday(progress => deliverOrder(progress, orderId))
}

export function saveStudioDecor(decor: StudioDecor, levels: readonly TheoryLevel[]): StudioResult {
  const source = readProgressSource()
  const { progress } = source
  return persist(arrangeStudio(refreshOrders(progress, levels, new Date()), decor, levels), source)
}

export function buyStudioFacility(id: string, levels: readonly TheoryLevel[]): StudioResult {
  const source = readProgressSource()
  const { progress } = source
  return persist(buyFacility(progress, id, levels), source)
}

export function bestStarsFor(levelId: string): Stars {
  return loadProgress().bestStars[levelId] ?? 0
}

export const THEORY_STORAGE_KEY = STORAGE_KEY
