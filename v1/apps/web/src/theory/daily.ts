import { buildReport } from './report'
import { hasLessonScores } from './scoreCatalog'
import type { TheoryProgress } from './room'
import type { TheoryLevel } from './types'

/**
 * 今日一练：先补最弱的已练关卡，其次开一个没练过的，最后才回到第一关复习。
 * 首页与学习报告共用这一个入口，保证两处点进去是同一关。
 */
export function pickDaily(levels: TheoryLevel[], progress: TheoryProgress, report = buildReport(progress, levels)): TheoryLevel {
  return report.suggestion?.level ?? levels.find(hasLessonScores) ?? levels[0]
}
