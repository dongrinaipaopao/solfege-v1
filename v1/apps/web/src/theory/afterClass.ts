import { THEORY_LEVELS } from './levels'
import { shuffleOptions } from './optionOrder'
import { allAttempts, type TheoryProgress } from './room'
import type { StudioOrder } from './studio'
import type { TheoryQuestion } from './types'

export interface ClassQuestion {
  question: TheoryQuestion
  choices: string[]
  /** 两个下标都按眼前这张讲义的显示顺序。 */
  student: number
  solution: number
}

export function canTeach(order: StudioOrder) {
  return !!order.delivered && THEORY_LEVELS.some(level => level.id === order.levelId)
}

/** ADR-050。只在打开时抽一次，学员独立作答，选择不写入学习记录。 */
export function classQuestions(progress: TheoryProgress, order: StudioOrder, random = Math.random): ClassQuestion[] {
  const level = order.delivered && THEORY_LEVELS.find(item => item.id === order.levelId)
  if (!level) return []
  const since = Date.parse(order.issuedAt)
  const misses = new Set<string>()
  for (const attempt of allAttempts(progress)) {
    if (attempt.levelId !== order.levelId || attempt.kind === 'review' || Date.parse(attempt.finishedAt) < since) continue
    for (const answer of attempt.answers) if (!answer.correct) misses.add(answer.questionId)
  }
  const difficult = level.questions.filter(q => misses.has(q.id))
  const rest = level.questions.filter(q => !misses.has(q.id))
  const draw = <T>(items: T[]) => items.splice(Math.floor(random() * items.length), 1)[0]
  const results = [true, false, random() < 0.5]
  const cards: ClassQuestion[] = []
  while (results.length && (difficult.length || rest.length)) {
    const question = draw(difficult.length ? difficult : rest)
    const [indices] = shuffleOptions([question], random)
    const solution = indices.indexOf(question.answer)
    const choices = indices.map(i => question.options[i])
    const others = choices.map((_, i) => i).filter(i => i !== solution)
    const student = draw(results) ? solution : draw(others)
    cards.push({ question, student, solution, choices })
  }
  return cards
}

const lines = new Map([
  ['小鱼', '我先把耳机收起来，回去照着谱子再读一遍。'],
  ['阿澄', '讲义我和乐团报名表夹在一起了，这样就丢不了。'],
  ['珊珊', '我在练习册上折了个角，回家就从这页看起。'],
  ['海川', '搭档还在隔壁练琴，我去讲给他听听。'],
  ['小鸥', '妈妈还在门口等我呢，我想让她也试试这道题。'],
  ['星禾', '隔壁开始调音了，我得抱着谱子去合排啦。'],
  ['浪浪', '潮声响起来了，我去窗边把这几句写进谱本。'],
  ['贝贝', '合唱团的同学在等我，我把讲义夹进伴奏谱啦。'],
  ['潮生', '我把这页夹在汇演节目单里，上台前还可以看。'],
  ['若汐', '我把答案折到背面了，回去想自己再试一遍。'],
])

export function farewell(name: string) {
  return lines.get(name) ?? '谢谢老师，我把今天的讲义收好啦。'
}
