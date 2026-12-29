import { dayKey } from './calendar'
import { allAttempts, type TheoryProgress } from './room'

/** 当日已记账的收入。订单只有 paid 可证明交付时金额，不能从后来买的设施反推。 */
export function dailyLedger(progress: TheoryProgress, now = new Date()) {
  const day = dayKey(now)
  let sessions = 0
  let questions = 0
  let reviewed = 0
  let practice = 0
  for (const attempt of allAttempts(progress)) {
    if (dayKey(new Date(attempt.finishedAt)) !== day) continue
    if (!Number.isSafeInteger(attempt.total) || attempt.total < 1) continue
    if (attempt.kind === 'review') {
      reviewed += attempt.total
    } else {
      sessions++
      questions += attempt.total
      if (Number.isSafeInteger(attempt.points) && attempt.points >= 0) practice += attempt.points
    }
  }
  const orders = progress.studio?.day === day ? progress.studio.orders : []
  const completed = orders.filter(o => o.delivered)
  let tuition = 0
  let unknown = 0
  for (const item of completed) {
    if (item.paid !== undefined && Number.isSafeInteger(item.paid) && item.paid >= 0) tuition += item.paid
    else unknown++
  }
  return {
    day, sessions, questions, reviewed, practice, tuition, unknown,
    total: practice + tuition, done: completed.length, slots: orders.length,
  }
}

export type Ledger = ReturnType<typeof dailyLedger>

export function afterClassNote({ done, slots, sessions, reviewed }: Ledger) {
  if (slots && done === slots) return '今天的课都上完啦。轻一点，休止符已经睡着了。'
  if (done > 0) return '上完的课我都记好啦，剩下的谱子就放在窗边。'
  if (sessions || reviewed) return '桌上还摊着你的练习谱。要不要听听今天最难的那一段？'
  return '我在第一页写好了日期，今天想从哪一关开始？'
}
