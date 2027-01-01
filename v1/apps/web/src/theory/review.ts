import { allLevels, CHORD_LEVEL } from './levels'
import { allAttempts, type TheoryProgress } from './room'
import type { TheoryAttempt, TheoryLevel, TheoryQuestion } from './types'

import { dayKey } from './calendar'
import { hasScore } from './scoreCatalog'

interface ReviewEntry {
  levelId: string
  levelTitle: string
  question: TheoryQuestion
}

export interface WrongEntry extends ReviewEntry {
  lastWrongAt: string
}

export interface RecallEntry extends ReviewEntry {
  round: number
  dueOn: string
  lastCorrectAt: string
}

/** ADR-034。正常到访时，订正后第 1、3、7 天各自测一次，逾期不挤在同一天。 */
export const RECALL_INTERVALS = [1, 2, 4] as const
export const RECALL_BATCH = 5

export function nextRecallDate(after: Date, round: number) {
  const days = RECALL_INTERVALS[round - 1]
  if (!days || !Number.isFinite(after.getTime())) return null
  const next = new Date(after.getFullYear(), after.getMonth(), after.getDate() + days)
  return Number.isFinite(next.getTime()) ? dayKey(next) : null
}

/**
 * 最近一次答错的题才属于待订正。订正过的题另排回顾，只有同关同题的明细参与。
 * 逐题回放而不存第二份状态，这样合并、还原备份和第 51 次练习后的口径相同。
 */
export function reviewPlan(progress: TheoryProgress, now = new Date(), levels: readonly TheoryLevel[] = allLevels()) {
  const index = new Map(levels.map(level => [
    level.id, new Map(level.questions.map(question => [question.id, {
      levelId: level.id, levelTitle: level.title, question,
    }])),
  ]))
  const states = new Map<ReviewEntry, WrongEntry | RecallEntry>()
  for (const attempt of allAttempts(progress)) {
    const questions = index.get(attempt.levelId)
    if (!questions) continue
    for (const answer of attempt.answers ?? []) {
      const entry = questions.get(answer.questionId)
      if (!entry) continue
      if (!answer.correct) {
        states.set(entry, { ...entry, lastWrongAt: attempt.finishedAt })
        continue
      }
      const previous = states.get(entry)
      if (!previous) continue
      const date = new Date(attempt.finishedAt)
      if ('dueOn' in previous && dayKey(date) < previous.dueOn) continue
      const round = 'round' in previous ? previous.round + 1 : 1
      const dueOn = nextRecallDate(date, round)
      if (dueOn) states.set(entry, { ...entry, lastCorrectAt: attempt.finishedAt, round, dueOn })
      else states.delete(entry)
    }
  }

  const today = dayKey(now)
  const mistakes: WrongEntry[] = []
  const paused: (WrongEntry | RecallEntry)[] = []
  const due: RecallEntry[] = []
  const upcoming: RecallEntry[] = []
  for (const entry of states.values()) {
    if (entry.question.image && !hasScore(entry.question.image)) paused.push(entry)
    else if ('lastWrongAt' in entry) mistakes.push(entry)
    else if (entry.dueOn <= today) due.push(entry)
    else upcoming.push(entry)
  }
  mistakes.sort((a, b) => Date.parse(b.lastWrongAt) - Date.parse(a.lastWrongAt))
  const byDate = (a: RecallEntry, b: RecallEntry) => a.dueOn.localeCompare(b.dueOn)
  return { mistakes, paused, due: due.sort(byDate), upcoming: upcoming.sort(byDate), today }
}

export function wrongEntries(progress: TheoryProgress): WrongEntry[] {
  return reviewPlan(progress).mistakes
}

/** ADR-032：只关联大小三和弦。其他关也会使用 q1 等题号。 */
export function isMajorMinorQuestion(levelId: string, questionId: string) {
  return levelId === CHORD_LEVEL.id && ['q1', 'q2', 'q3'].includes(questionId)
}

/** 整关结算时和写入前的错题本比较，避免重练、续答或跨标签页时重复邀请。 */
export function correctsTriad(previous: TheoryProgress, attempt: TheoryAttempt) {
  if (attempt.levelId !== CHORD_LEVEL.id) return false
  return wrongEntries(previous).some(({ levelId, question }) =>
    isMajorMinorQuestion(levelId, question.id)
      && attempt.answers.some(answer => answer.questionId === question.id && answer.correct),
  )
}

/** 掌握判定：练过且正确率不低于这个百分比。首页、章节进度和下一步建议共用。 */
export const MASTERED_PERCENT = 90

export interface Mastery {
  answered: number
  correct: number
  /** 0–100；没有作答时为 0。 */
  percent: number
}

/** 显示用的百分数不能参与达标判断。 */
export function hasMastered({ answered, correct }: Pick<Mastery, 'answered' | 'correct'>) {
  return answered > 0 && correct * 100 >= answered * MASTERED_PERCENT
}

/** 已作答的关卡按实际比例从小到大排序。 */
export function compareMastery(a: Mastery, b: Mastery) {
  return a.correct * b.answered - b.correct * a.answered
}

export function displayPercent(value: number) {
  const rounded = Math.round(value)
  if ((rounded === MASTERED_PERCENT || rounded === 100) && value < rounded) {
    return Math.min(rounded - 0.1, Math.round(value * 10) / 10)
  }
  return rounded
}

export function masteryFromCounts(correct: number, answered: number): Mastery {
  return { correct, answered, percent: answered ? displayPercent(correct * 100 / answered) : 0 }
}

/** 总报告和每关掌握度都按题量加权，最后才计算百分比。 */
export function summarizeAttempts(attempts: readonly TheoryAttempt[]): Mastery {
  let answered = 0
  let correct = 0
  for (const attempt of attempts) {
    if (attempt.answers?.length) {
      answered += attempt.answers.length
      for (const answer of attempt.answers) {
        if (answer.correct) correct += 1
      }
      continue
    }
    // 旧记录只有汇总，读取后 answers 可能为空数组。逐次封顶，避免异常答对数抵消其他场次的错题。
    const { total, correct: count } = attempt
    if (!Number.isSafeInteger(total) || total <= 0 || !Number.isSafeInteger(count) || count < 0) continue
    answered += total
    correct += Math.min(count, total)
  }
  return masteryFromCounts(correct, answered)
}

export function masteryFor(progress: TheoryProgress, levelId: string): Mastery {
  return summarizeAttempts(allAttempts(progress).filter(attempt => attempt.levelId === levelId))
}
