import { chapterFor } from '../theory/chapters'
import { dayKey } from '../theory/calendar'
import { THEORY_LEVELS } from '../theory/levels'
import { wrongEntries } from '../theory/review'
import type { TheoryProgress } from '../theory/room'
import type { TheoryLevel } from '../theory/types'
import { lessonPair, type Pair } from './examples'

export interface Round {
  level: TheoryLevel
  pair: Pair
  student?: string
  target: 0 | 1
}

export const ROUND_COUNT = 3

/** 只读已存在的课表，不在听辨入口排课或写入成绩。手选章节时在章内抽取。 */
export function drawRounds(progress: TheoryProgress, chapter = '', now = new Date(), random = Math.random) {
  const rounds: Round[] = []
  const available = THEORY_LEVELS.filter(level => !chapter || chapterFor(level).id === chapter)
  function add(levelId: string, student?: string) {
    if (rounds.length === ROUND_COUNT || rounds.some(item => item.level.id === levelId)) return
    const level = available.find(item => item.id === levelId)
    const pair = lessonPair(levelId)
    if (level && pair) rounds.push({ level, pair, student, target: random() < 0.5 ? 0 : 1 })
  }

  if (!chapter) {
    if (progress.studio?.day === dayKey(now)) {
      for (const order of progress.studio.orders) if (!order.delivered) add(order.levelId, order.student)
    }
    for (const entry of wrongEntries(progress)) add(entry.levelId)
  }
  while (rounds.length < ROUND_COUNT && available.length) {
    const index = Math.floor(random() * available.length)
    add(available[index].id)
    available.splice(index, 1)
  }
  return rounds
}
