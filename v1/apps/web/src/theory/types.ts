export type Stars = 0 | 1 | 2 | 3

export interface TheoryQuestion {
  id: string
  prompt: string
  options: string[]
  /** Index into options. */
  answer: number
  explanation: string
  /** 谱面图（public/theory 下的文件名），题目需要看图时提供。 */
  image?: string
}

export interface TheoryConcept {
  definition: string
  points: string[]
  example: string
  /** 概念卡里的示例谱面。 */
  image?: string
  pitfalls: string[]
}

export interface TheoryLevel {
  id: string
  chapter: string
  index: number
  title: string
  knowledgePoint: string
  concept: TheoryConcept
  questions: TheoryQuestion[]
}

export interface TheoryAnswer {
  questionId: string
  correct: boolean
}

export interface TheoryAttempt {
  /** 缺省为整关结算。 */
  kind?: 'review'
  /** 同一份内置关卡草稿的多次提交共享一个编号。旧版结算没有此字段。 */
  roundId?: string
  levelId: string
  correct: number
  total: number
  maxCombo: number
  stars: Stars
  points: number
  finishedAt: string
  /** 逐题结果，供错题本与知识点掌握度使用。 */
  answers: TheoryAnswer[]
}
