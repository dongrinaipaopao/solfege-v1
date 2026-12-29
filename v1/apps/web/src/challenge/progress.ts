import { challengeProgress } from '@solfege/core/practice'
import type { Attempt, Level } from '@solfege/core/practice'
import { createAttemptId } from './attempt'
import type {
  AttemptMode,
  ChallengeChapterView,
  ChallengeLevelView,
  ChallengeProgressView,
  LevelAccess,
  LevelStartPlan,
  PracticeSelection,
} from './types'

function betterAttempt(candidate: Attempt, current: Attempt | undefined): boolean {
  if (!current) return true
  if (candidate.score !== current.score) return candidate.score > current.score
  return candidate.createdAt > current.createdAt
}

/**
 * Joins the core progression rules with per-level display data.
 *
 * Unlocking and best stars come from `challengeProgress`; this module only adds
 * grouping, the best attempt, and the blocking level for locked entries.
 */
export function buildChallengeProgress(
  levels: readonly Level[],
  attempts: readonly Attempt[],
): ChallengeProgressView {
  const entries = challengeProgress(levels, attempts)

  const bestAttempts = new Map<string, Attempt>()
  for (const attempt of attempts) {
    if (attempt.levelId === null) continue
    if (betterAttempt(attempt, bestAttempts.get(attempt.levelId))) {
      bestAttempts.set(attempt.levelId, attempt)
    }
  }

  const frontierEntry = entries.find(entry => entry.stars < entry.level.targetStars) ?? null

  const views: ChallengeLevelView[] = entries.map(entry => {
    const locked = !entry.unlocked
    return {
      level: entry.level,
      stars: entry.stars,
      unlocked: entry.unlocked,
      bestAttempt: bestAttempts.get(entry.level.id) ?? null,
      requiredLevel: locked ? (frontierEntry?.level ?? null) : null,
      requiredStars: locked ? (frontierEntry?.level.targetStars ?? null) : null,
    }
  })

  const chapters: ChallengeChapterView[] = []
  const byChapter = new Map<number, ChallengeLevelView[]>()
  for (const view of views) {
    const group = byChapter.get(view.level.chapter)
    if (group) group.push(view)
    else byChapter.set(view.level.chapter, [view])
  }
  for (const chapter of [...byChapter.keys()].sort((a, b) => a - b)) {
    const chapterLevels = byChapter.get(chapter) ?? []
    chapters.push({
      chapter,
      levels: chapterLevels,
      unlockedCount: chapterLevels.filter(view => view.unlocked).length,
      starsEarned: chapterLevels.reduce((sum, view) => sum + view.stars, 0),
      starsTotal: chapterLevels.length * 3,
    })
  }

  return {
    levels: views,
    chapters,
    totalLevels: views.length,
    unlockedCount: views.filter(view => view.unlocked).length,
    starsEarned: views.reduce((sum, view) => sum + view.stars, 0),
    starsTotal: views.length * 3,
    frontier: frontierEntry?.level ?? null,
  }
}

export function findLevelView(
  progress: ChallengeProgressView,
  levelId: string,
): ChallengeLevelView | null {
  return progress.levels.find(view => view.level.id === levelId) ?? null
}

export function resolveLevelAccessFromProgress(
  progress: ChallengeProgressView,
  levelId: string,
): LevelAccess {
  const view = findLevelView(progress, levelId)
  if (!view) return { kind: 'missing', levelId }
  if (!view.unlocked) {
    return {
      kind: 'locked',
      level: view.level,
      requiredLevel: view.requiredLevel ?? progress.frontier,
      requiredStars: view.requiredStars ?? progress.frontier?.targetStars ?? 1,
    }
  }
  return {
    kind: 'playable',
    level: view.level,
    stars: view.stars,
    bestAttempt: view.bestAttempt,
  }
}

export function resolveLevelAccess(
  levels: readonly Level[],
  attempts: readonly Attempt[],
  levelId: string,
): LevelAccess {
  return resolveLevelAccessFromProgress(buildChallengeProgress(levels, attempts), levelId)
}

export function levelAccessMessage(access: LevelAccess): string {
  switch (access.kind) {
    case 'missing':
      return `未找到关卡 ${access.levelId}。`
    case 'locked':
      return access.requiredLevel
        ? `第 ${access.level.index} 关尚未解锁：请先在第 ${access.requiredLevel.index} 关达到 ${access.requiredStars} 星。`
        : `第 ${access.level.index} 关尚未解锁：请先完成前置关卡。`
    case 'playable':
      return `第 ${access.level.index} 关已解锁。`
  }
}

export interface PracticePlanOptions {
  mode?: AttemptMode
  /** Injectable id generator; defaults to `createAttemptId` (crypto UUID). */
  createId?: () => string
}

/**
 * Decides whether a level may start real practice.
 *
 * Map clicks, deep links and replay all go through this guard, so a locked or
 * unknown level never reaches the practice callback and every start carries a
 * freshly generated attempt id. The practice module keeps that id for the
 * report it hands back.
 */
export function planLevelStart(
  access: LevelAccess,
  hasStartPractice: boolean,
  options: PracticePlanOptions = {},
): LevelStartPlan {
  const createId = options.createId ?? createAttemptId
  const mode = options.mode ?? 'follow'

  if (access.kind === 'missing') {
    return { kind: 'missing', levelId: access.levelId, message: levelAccessMessage(access) }
  }
  if (access.kind === 'locked') {
    return {
      kind: 'locked',
      level: access.level,
      requiredLevel: access.requiredLevel,
      requiredStars: access.requiredStars,
      message: levelAccessMessage(access),
    }
  }

  let attemptId: string
  try {
    attemptId = createId()
  } catch (error) {
    return {
      kind: 'practice-error',
      level: access.level,
      message: `无法开始练习：${error instanceof Error && error.message ? error.message : '无法生成成绩 id'}`,
    }
  }

  const selection: PracticeSelection = {
    level: access.level,
    songId: access.level.songId,
    mode,
    attemptId,
  }

  if (!hasStartPractice) {
    return {
      kind: 'practice-unavailable',
      level: access.level,
      selection,
      message: '练习模块尚未接入，暂时无法开始录唱。',
    }
  }
  return { kind: 'start', selection }
}

/** Plans a click/deep link by level id against the current progress. */
export function planLevelEntry(
  progress: ChallengeProgressView,
  levelId: string,
  hasStartPractice: boolean,
  options: PracticePlanOptions = {},
): LevelStartPlan {
  return planLevelStart(
    resolveLevelAccessFromProgress(progress, levelId),
    hasStartPractice,
    options,
  )
}
