import { compareMastery, hasMastered, MASTERED_PERCENT, masteryFromCounts, summarizeAttempts, type Mastery } from './review'
import { allAttempts, type TheoryProgress } from './room'
import { hasLessonScores } from './scoreCatalog'
import type { Stars, TheoryAttempt, TheoryLevel } from './types'

export interface LevelReport {
  level: TheoryLevel
  mastery: Mastery
  attempts: number
  bestStars: Stars
}

export interface RecentAttempt {
  kind?: 'review'
  levelId: string
  levelTitle: string
  correct: number
  total: number
  stars: Stars
  at: string
}

export interface TheoryReport {
  answered: number
  correct: number
  /** 0–100。 */
  accuracy: number
  /** 有练习记录的天数。 */
  days: number
  levels: LevelReport[]
  weakest: LevelReport | null
  /** 下一步建议：优先最弱且未掌握，其次未练过的关卡；没有作答或没有候选关卡时为 null。 */
  suggestion: LevelReport | null
  needsScores: boolean
  recent: RecentAttempt[]
}

/** 下一次完整闯关的假设结果。required 大于题量表示仅靠这一轮还无法过线。 */
export function forecastMastery(current: Mastery, size: number, hits: number) {
  const answered = current.answered + size
  return {
    after: masteryFromCounts(current.correct + hits, answered),
    required: Math.max(0, Math.ceil(answered * MASTERED_PERCENT / 100) - current.correct),
  }
}

export function buildReport(
  progress: TheoryProgress,
  levels: readonly TheoryLevel[],
): TheoryReport {
  const history = allAttempts(progress)
  const { answered, correct, percent: accuracy } = summarizeAttempts(history)
  const days = new Set<string>()
  const byLevel = new Map<string, TheoryAttempt[]>()

  for (const attempt of history) {
    const list = byLevel.get(attempt.levelId)
    if (list) list.push(attempt)
    else byLevel.set(attempt.levelId, [attempt])
    const date = new Date(attempt.finishedAt)
    if (Number.isFinite(date.getTime())) days.add(date.toDateString())
  }

  const levelReports: LevelReport[] = levels.map(level => {
    const attempts = byLevel.get(level.id) ?? []
    return {
      level,
      mastery: summarizeAttempts(attempts),
      attempts: attempts.length,
      bestStars: progress.bestStars[level.id] ?? 0,
    }
  })

  // 原始统计保留失效题的成绩，只从下一次能练完的关卡里挑建议。
  const available = levelReports.filter(item => hasLessonScores(item.level))
  const practised = levelReports.filter(item => item.mastery.answered > 0)
    .sort((a, b) => compareMastery(a.mastery, b.mastery) || b.attempts - a.attempts)
  const weakest = practised[0] ?? null
  const suggestion = answered === 0 ? null
    : practised.find(item => !hasMastered(item.mastery) && hasLessonScores(item.level))
      ?? available.find(item => item.mastery.answered === 0) ?? null

  const titleById = new Map(levels.map(level => [level.id, level.title]))
  const recent = progress.attempts
    .slice(-5)
    .reverse()
    .map(attempt => ({
      kind: attempt.kind,
      levelId: attempt.levelId,
      levelTitle: titleById.get(attempt.levelId) ?? attempt.levelId,
      correct: attempt.correct,
      total: attempt.total,
      stars: attempt.stars,
      at: attempt.finishedAt,
    }))

  return {
    answered,
    correct,
    accuracy,
    days: days.size,
    levels: levelReports,
    weakest,
    suggestion,
    needsScores: available.length < levelReports.length,
    recent,
  }
}
