import { CHAPTERS, chapterFor } from './chapters'
import { THEORY_LEVELS } from './levels'
import type { MockQuestion, MockResult } from './mock'
import { shuffleOptions } from './optionOrder'
import type { TheoryLevel } from './types'
import type { SheetItem } from './worksheet'

export interface StudyItem extends MockQuestion {
  level: TheoryLevel
  mark?: { no: number; choice: number }
}

const byLevel = new Map(THEORY_LEVELS.map(level => [level.id, level]))
const byPoint = new Map(THEORY_LEVELS.map(level => [level.knowledgePoint, chapterFor(level).id]))

/** 统计以本卷抽到的题数为分母。旧卷只展示实际覆盖的章节。 */
export function mockChapters(result: MockResult) {
  return CHAPTERS.map(chapter => {
    const topics = result.topics.filter(t => t.total > 0 && byPoint.get(t.knowledgePoint) === chapter.id)
    const total = topics.reduce((n, t) => n + t.total, 0)
    const correct = topics.reduce((n, t) => n + t.correct, 0)
    return { ...chapter, topics, correct, total }
  }).filter(chapter => chapter.total > 0)
}

/** 先配对原选择再筛选，保留原卷题号。这里只接收已判分或按题号重建的错题。 */
export function mockMistakes(result: MockResult, chapter?: string): StudyItem[] {
  const items: StudyItem[] = []
  result.wrong.forEach(({ levelId, question }, index) => {
    const level = byLevel.get(levelId)
    if (level && (!chapter || chapterFor(level).id === chapter)) {
      items.push({ level, levelId, question, mark: result.wrongMarks?.[index] })
    }
  })
  return items
}

export function mockPaperItems(items: StudyItem[]): SheetItem[] {
  return items.map(({ level, question, mark }) => ({
    key: JSON.stringify([level.id, question.id]),
    chapter: chapterFor(level).id,
    kind: 'mock',
    reference: mark ? `原卷第 ${mark.no} 题` : level.knowledgePoint.slice(0, 4),
    question,
  }))
}

/** 每个出错知识点换一道题，避开这一组中出现过的题。 */
export function otherQuestions(items: StudyItem[], random = Math.random): StudyItem[] {
  const groups = new Map<TheoryLevel, Set<string>>()
  for (const { level, question } of items) {
    if (!groups.has(level)) groups.set(level, new Set())
    groups.get(level)!.add(question.id)
  }
  const next: StudyItem[] = []
  for (const [level, seen] of groups) {
    // 有些题共用同一句提问，只有谱图不同。优先换问法，让第二轮的区别也能读出来。
    const prompts = new Set(level.questions.filter(q => seen.has(q.id)).map(q => q.prompt))
    const unused = level.questions.filter(q => !seen.has(q.id))
    const different = unused.filter(q => !prompts.has(q.prompt))
    const pool = different.length ? different : unused
    if (pool.length) next.push({ level, levelId: level.id, question: pool[Math.floor(random() * pool.length)] })
  }
  return next
}

export interface StudyRound {
  items: StudyItem[]
  orders: number[][]
  answers: (number | null)[]
  variant: boolean
}

export function studyRound(items: StudyItem[], variant = false): StudyRound {
  return { items, variant, answers: [], orders: shuffleOptions(items.map(item => item.question)) }
}

/** 未作答的题单列。它们可以继续练，但不算答错。 */
export function roundSummary({ items, answers }: StudyRound) {
  const remaining: StudyItem[] = []
  let correct = 0
  let skipped = 0
  for (const [index, item] of items.entries()) {
    if (answers[index] === item.question.answer) correct++
    else {
      if (answers[index] == null) skipped++
      remaining.push(item)
    }
  }
  return { remaining, correct, skipped, wrong: remaining.length - skipped }
}
