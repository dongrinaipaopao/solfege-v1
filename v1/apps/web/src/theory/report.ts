import { MASTERED_PERCENT, summarizeAttempts } from './review'
import { allAttempts, type TheoryProgress } from './room'
import type { Stars, TheoryAttempt, TheoryLevel } from './types'

export interface LevelReport {
  level: TheoryLevel
  mastery: { answered: number; correct: number; percent: number }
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
  recent: RecentAttempt[]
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

  const practised = levelReports.filter(item => item.mastery.answered > 0)
  const weakest =
    practised.length === 0
      ? null
      : [...practised].sort(
          (a, b) =>
            a.mastery.percent - b.mastery.percent || b.attempts - a.attempts,
        )[0]

  const suggestion =
    answered === 0
      ? null
      : weakest && weakest.mastery.percent < MASTERED_PERCENT
        ? weakest
        : (levelReports.find(item => item.mastery.answered === 0) ?? null)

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
    recent,
  }
}
