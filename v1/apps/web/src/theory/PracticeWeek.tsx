import { useState } from 'react'
import { Treasure } from './AtlasArt'
import { summarizeAttempts } from './review'
import { allAttempts, type TheoryProgress } from './room'
import type { TheoryAttempt } from './types'

/** Match report days in local calendar time, including across month and DST transitions. */
function recentWeek(progress: TheoryProgress, today = new Date()) {
  const dates = Array.from({ length: 7 }, (_, index) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index),
  )
  const days = new Map<string, TheoryAttempt[]>(dates.map(date => [date.toDateString(), []]))
  for (const attempt of allAttempts(progress)) {
    days.get(new Date(attempt.finishedAt).toDateString())?.push(attempt)
  }
  return dates.map((date, index) => ({
    label: `${date.getMonth() + 1} 月 ${date.getDate()} 日`,
    weekday: index === 6 ? '今天' : '日一二三四五六'[date.getDay()],
    ...summarizeAttempts(days.get(date.toDateString())!),
  }))
}

export function PracticeWeek({ progress }: { progress: TheoryProgress }) {
  const [active, setActive] = useState(6)
  const days = recentWeek(progress)
  const most = Math.max(1, ...days.map(day => day.answered))
  const selected = days[active]

  return (
    <section className="practice-week" aria-label="近七天练习">
      <h2><Treasure name="lighthouse" />近七天练习</h2>
      <div className="week-plot">
        {days.map(({ weekday, label, answered, correct }, index) => (
          <button key={label} type="button" onClick={() => setActive(index)}
            aria-pressed={index === active}>
            <span className="sr-only">{label}，答对 {correct} 题，共练习 {answered} 题，{index === 6 ? '' : '星期'}</span>
            <span className="week-bar" aria-hidden="true">
              <span style={{ height: `${100 * answered / most}%` }}>
                {answered > 0 && <b>{answered > 9999 ? Math.floor(answered / 10000) + '万+' : answered}</b>}
              </span>
            </span>
            {weekday}
          </button>
        ))}
      </div>
      <p role="status">
        {selected.label} · {selected.answered
          ? `答对 ${selected.correct}/${selected.answered} 题 · 正确率 ${selected.percent}%`
          : '没有练习记录'}
      </p>
    </section>
  )
}
