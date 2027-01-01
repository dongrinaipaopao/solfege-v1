import { THEORY_LEVELS } from './levels'
import type { TheoryLevel } from './types'

/** 题库导入、答题页和练习单只读取发行包内的同一批谱例。 */
const scores = new Map<string, string>()
for (const level of THEORY_LEVELS) {
  for (const question of level.questions) {
    if (question.image && !scores.has(question.image)) scores.set(question.image, level.title)
  }
}

export const scoreFiles = Array.from(scores, ([name, title]) => ({ name, title }))
export const hasScore = (name: string) => scores.has(name)

/** -1 代表概念卡，其余位置与原题数组一致。 */
export function missingScores(level: TheoryLevel) {
  const positions: number[] = []
  if (level.concept.image && !hasScore(level.concept.image)) positions.push(-1)
  level.questions.forEach((q, i) => { if (q.image && !hasScore(q.image)) positions.push(i) })
  return positions
}

/** 只判断发行包是否支持。设备暂时离线时仍可以重试原课。 */
export function hasLessonScores(level: TheoryLevel) {
  return level.questions.every(q => !q.image || hasScore(q.image))
}
