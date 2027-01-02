import { THEORY_LEVELS } from './levels'
import { record, label, integer, question, checkBackupField as check } from './validate'
import { readOrders } from './optionOrder'
import type { TheoryQuestion } from './types'

/** 每个知识点最多抽几题（内容少时用满，内容多时按上限截断）。 */
const PER_LEVEL = 2
/** 模拟卷题数上限：手机端 10–15 分钟可完成，不随知识点扩容无限增长。 */
const MOCK_CAP = 40
export const MOCK_RESULT_KEY = 'solfege.theory.mock.v1'
const DRAFT_KEY = 'solfege.theory.mock.draft.v1'
export const MOCK_TOTAL = Math.min(MOCK_CAP, THEORY_LEVELS.length * PER_LEVEL)

export interface MockQuestion {
  levelId: string
  question: TheoryQuestion
}

export interface MockResult {
  correct: number
  total: number
  topics: { knowledgePoint: string; correct: number; total: number }[]
  wrong: MockQuestion[]
  /** 旧卷仅有错题。新卷按错题顺序记录题号（从 1 起）和原始选项下标。 */
  wrongMarks?: { no: number; choice: number }[]
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const swap = copy[i]
    copy[i] = copy[j]
    copy[j] = swap
  }
  return copy
}

/**
 * 抽卷规则：按「轮」均匀覆盖各知识点，先每关抽 1 题，不够再抽第 2 轮，
 * 直到达到 MOCK_TOTAL。这样知识点扩容后题数不膨胀，且覆盖面均匀。
 */
export function drawMock(random = Math.random): MockQuestion[] {
  const pools = THEORY_LEVELS.map(level => ({
    levelId: level.id,
    questions: shuffled(level.questions, random),
  }))
  const paper: MockQuestion[] = []
  for (let round = 0; round < PER_LEVEL; round += 1) {
    for (const pool of pools) {
      if (paper.length >= MOCK_TOTAL) break
      const question = pool.questions[round]
      if (question) paper.push({ levelId: pool.levelId, question })
    }
    if (paper.length >= MOCK_TOTAL) break
  }
  return shuffled(paper, random)
}

export function gradeMock(paper: MockQuestion[], answers: (number | null)[]): MockResult | null {
  if (paper.length !== answers.length) return null
  const wrong: MockQuestion[] = []
  const wrongMarks: NonNullable<MockResult['wrongMarks']> = []
  for (const [index, item] of paper.entries()) {
    const choice = answers[index]
    if (!integer(choice, item.question.options.length - 1)) return null
    if (choice !== item.question.answer) {
      wrong.push(item)
      wrongMarks.push({ no: index + 1, choice })
    }
  }
  const topics = THEORY_LEVELS.map(level => {
    const total = paper.filter(item => item.levelId === level.id).length
    const missed = wrong.filter(item => item.levelId === level.id).length
    return { knowledgePoint: level.knowledgePoint, correct: total - missed, total }
  })
  return { correct: paper.length - wrong.length, total: paper.length, topics, wrong, wrongMarks }
}

/** 未交卷的作答或暂时未能保存的成绩，仅留在当前标签页。 */
export interface MockDraft {
  pendingSave?: true
  /** 恢复时发现有作答来自旧版题面；仅供页面提示，不写入存储。 */
  recheck?: number
  orders?: number[][]
  paper: MockQuestion[]
  answers: (number | null)[]
  index: number
}

/** 指纹用于识别题库修订，而非安全校验。题号、判分及题面仍以当前内置题库为准。 */
function questionRevision(q: TheoryQuestion): string {
  const source = JSON.stringify([q.prompt, q.options, q.answer, q.image ?? null])
  let hash = 0xcbf29ce484222325n
  for (let i = 0; i < source.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(source.charCodeAt(i))) * 0x100000001b3n)
  }
  return hash.toString(16)
}

function draftStorage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}

/**
 * 只认得出自题库的题：题面按 levelId + 题号从内置关卡重建，
 * 不信任存储里的文字，避免旧版本或手改的 JSON 污染试卷。
 */
function parseDraft(raw: string): MockDraft | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const candidate = parsed as Partial<MockDraft> & { revisions?: unknown }
  if (!Array.isArray(candidate.paper) || candidate.paper.length !== MOCK_TOTAL) return null
  if (!Array.isArray(candidate.answers) || candidate.answers.length !== candidate.paper.length) {
    return null
  }
  if (
    typeof candidate.index !== 'number' ||
    !Number.isInteger(candidate.index) ||
    candidate.index < 0 ||
    candidate.index >= candidate.paper.length
  ) {
    return null
  }

  const seen = new Set<string>()
  const paper: MockQuestion[] = []
  for (const item of candidate.paper) {
    const levelId = typeof item?.levelId === 'string' ? item.levelId : null
    const questionId = typeof item?.question?.id === 'string' ? item.question.id : null
    const level = levelId ? THEORY_LEVELS.find(entry => entry.id === levelId) : undefined
    const question = questionId ? level?.questions.find(entry => entry.id === questionId) : undefined
    if (!level || !question || seen.has(`${level.id}:${question.id}`)) return null
    seen.add(`${level.id}:${question.id}`)
    paper.push({ levelId: level.id, question })
  }

  const answers: (number | null)[] = []
  const revisions = candidate.revisions
  // 早期草稿没有指纹，无法判断历史题面是否更新；保留原有兼容逻辑。
  const hasRevisions = revisions !== undefined
  const checked = Array.isArray(revisions) && revisions.length === paper.length
  const changed: number[] = []
  for (const [index, answer] of candidate.answers.entries()) {
    if (answer === null) {
      answers.push(null)
      continue
    }
    if (hasRevisions && (!checked || revisions[index] !== questionRevision(paper[index].question))) {
      changed.push(index)
      answers.push(null)
      continue
    }
    const optionCount = paper[index].question.options.length
    if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer >= optionCount) {
      return null
    }
    answers.push(answer)
  }

  const orders = readOrders(candidate.orders, paper.map(item => item.question))
  const draft: MockDraft = { paper, answers, index: changed[0] ?? candidate.index, orders }
  if (changed.length) draft.recheck = changed.length
  if (candidate.pendingSave === true && !answers.includes(null)) draft.pendingSave = true
  return draft
}

export function saveMockDraft(draft: MockDraft): boolean {
  const store = draftStorage()
  if (!store) return false
  try {
    const payload = {
      pendingSave: draft.pendingSave,
      paper: draft.paper.map(({ levelId, question }) => ({ levelId, question: { id: question.id } })),
      revisions: draft.paper.map(({ question }) => questionRevision(question)),
      answers: [...draft.answers],
      index: draft.index,
      orders: draft.orders,
    }
    store.setItem(DRAFT_KEY, JSON.stringify(payload))
    return true
  } catch {
    return false
  }
}

export function loadMockDraft(): MockDraft | null {
  const store = draftStorage()
  if (!store) return null
  try {
    const raw = store.getItem(DRAFT_KEY)
    return raw ? parseDraft(raw) : null
  } catch {
    return null
  }
}

export function clearMockDraft(): void {
  try {
    draftStorage()?.removeItem(DRAFT_KEY)
  } catch {
    // 清除失败不影响结果页。
  }
}

export const MOCK_DRAFT_KEY = DRAFT_KEY

/** 导入、报告与交卷共用。题量可与当前卷长不同，保留旧卷兼容性。 */
export function validateMock(m: unknown): asserts m is MockResult | null {
  if (m === null) return
  check(record(m) && integer(m.total) && m.total > 0 && integer(m.correct, m.total) &&
    Array.isArray(m.wrong) && m.wrong.length === m.total - m.correct && Array.isArray(m.topics), '模考成绩')
  const missed = new Set<string>()
  const counts = new Map<string, number>()
  const marks = m.wrongMarks
  check(marks === undefined || (Array.isArray(marks) && marks.length === m.wrong.length), '模考作答数')
  let lastNo = 0
  for (const [index, item] of m.wrong.entries()) {
    check(record(item) && label(item.levelId) && question(item.question), '模考错题')
    if (marks) {
      const mark = marks[index]
      check(record(mark) && integer(mark.no, m.total) && mark.no > lastNo &&
        integer(mark.choice, item.question.options.length - 1) && mark.choice !== item.question.answer, '模考作答')
      lastNo = mark.no
    }
    const point = THEORY_LEVELS.find(l => l.id === item.levelId)
    const questionId = item.question.id
    const key = item.levelId + ':' + questionId
    check(point && point.questions.some(q => q.id === questionId) && !missed.has(key), '模考题号')
    missed.add(key)
    counts.set(point.knowledgePoint, (counts.get(point.knowledgePoint) ?? 0) + 1)
  }
  let total = 0, correct = 0
  const topics = new Set<string>()
  for (const t of m.topics) {
    check(record(t) && label(t.knowledgePoint) && !topics.has(t.knowledgePoint) &&
      THEORY_LEVELS.some(l => l.knowledgePoint === t.knowledgePoint) && integer(t.total) &&
      integer(t.correct, t.total) && t.total - t.correct === (counts.get(t.knowledgePoint) ?? 0), '模考知识点')
    topics.add(t.knowledgePoint)
    total += t.total
    correct += t.correct
  }
  check(total === m.total && correct === m.correct, '模考汇总')
}

export function saveMockResult(result: MockResult): boolean {
  try {
    validateMock(result)
    const store = globalThis.localStorage
    if (!store) return false
    const raw = store.getItem(MOCK_RESULT_KEY)
    if (raw !== null) {
      const previous: unknown = JSON.parse(raw)
      validateMock(previous)
      if (!previous) return false
    }
    store.setItem(MOCK_RESULT_KEY, JSON.stringify(result))
    return true
  } catch {
    return false
  }
}

export function lastMockScore(): number | null {
  try {
    const raw = globalThis.localStorage?.getItem(MOCK_RESULT_KEY)
    if (!raw) return null
    const result: unknown = JSON.parse(raw)
    validateMock(result)
    if (result?.total === MOCK_TOTAL) return result.correct
  } catch {
    // 跳过不可读的历史成绩。
  }
  return null
}

/** 当前标签页内的草稿比上次已交成绩更优先。 */
export function mockEntry() {
  const draft = loadMockDraft()
  if (draft?.pendingSave) return { summary: '成绩待保存', action: '查看成绩' }
  if (draft) {
    const taken = draft.answers.filter(answer => answer !== null).length
    return { summary: `已答 ${taken}/${draft.paper.length}`, action: `继续第 ${draft.index + 1} 题` }
  }
  const score = lastMockScore()
  return { summary: score === null ? '' : `上次模拟考 ${score}/${MOCK_TOTAL}`, action: '去模拟' }
}
