import { useLayoutEffect, useRef, useState } from 'react'
import { DemoButton } from '../listen/DemoButton'
import { classQuestions, farewell, type ClassQuestion } from './afterClass'
import { THEORY_LEVELS } from './levels'
import type { TheoryProgress } from './room'
import type { StudioOrder } from './studio'
import { StudentPortrait } from './StudioArt'
import { DeskDialog } from './StudioDesk'
import { Glyph } from './TheoryLayout'
import { Notation, useNotation } from './Notation'
import type { TheoryLevel } from './types'

const letter = (index: number) => String.fromCharCode(65 + index)

function StudentPage({ card, level, student, index, count, next }: {
  card: ClassQuestion
  level: TheoryLevel
  student: string
  index: number
  count: number
  next: () => void
}) {
  const { question, choices, solution, student: picked } = card
  const [judge, setJudge] = useState<boolean | null>(null)
  const notation = useNotation(question.image)
  const result = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLDivElement>(null)
  const revealed = judge !== null
  const last = index === count - 1
  const accurate = judge === (solution === picked)
  const pick = letter(picked)

  useLayoutEffect(() => {
    const dialog = header.current?.closest('dialog')
    if (dialog) dialog.scrollTop = 0
    if (index) header.current?.focus({ preventScroll: true })
  }, [index])

  useLayoutEffect(() => {
    if (!revealed) return
    result.current?.focus({ preventScroll: true })
    result.current?.parentElement?.scrollIntoView({ block: 'nearest' })
  }, [revealed])

  return (
    <section className="class-page" aria-label={level.title + ' · 第 ' + (index + 1) + ' 题'}>
      <div className="class-student" tabIndex={-1} ref={header}>
        <StudentPortrait name={student} badge />
        <div>
          <strong>{student}</strong>
          <p>{['老师，我选 ' + pick + '，对吗？', '这题选 ' + pick + '，行吗？', '最后一题，我选 ' + pick + '。'][index]}</p>
        </div>
        <span className="class-counter">{index + 1} <span>/ {count}</span></span>
      </div>
      <div className="class-board">
        <div className="class-heading"><Glyph name="book" size={15} />{level.title}</div>
        <h3 className="class-prompt">{question.prompt}</h3>
        {question.image && <figure><Notation load={notation} alt="题目谱例" /></figure>}
        <ol className="class-choices" aria-label="题目选项">
          {choices.map((text, i) => (
            <li key={i} data-picked={i === picked} data-solution={revealed && i === solution ? true : undefined}>
              <b>{letter(i)}</b><span>{text}</span>
              {i === picked && <span className="sr-only">学员的选择</span>}
              {revealed && i === solution && <Glyph name="check" size={17} />}
            </li>
          ))}
        </ol>
      </div>
      {revealed ? (
        <div className="class-notes">
          <div className="class-result" tabIndex={-1} ref={result} data-accurate={accurate}>
            <h3><Glyph name={accurate ? 'check' : 'idea'} size={18} />
              {accurate ? '判断正确' : '一起再看一眼'}<span>应选 {letter(solution)}</span>
            </h3>
            <p>{question.explanation}</p>
          </div>
          {last && <p className="class-bye"><b>{student}</b>　{farewell(student)}</p>}
          <div className="class-tools">
            <DemoButton levelId={level.id} title={level.title} className="room-quiet">
              <Glyph name="listen" size={16} />听本课示范
            </DemoButton>
            <button type="button" className="room-action" onClick={next}>
              {last ? '结束答疑' : '下一题'} <Glyph name={last ? 'check' : 'next'} size={15} />
            </button>
          </div>
        </div>
      ) : (
        <div className="class-judge">
          <p>你会怎么回答{student}？</p>
          <div className="class-tools">
            <button type="button" className="room-action" disabled={!notation.ready} onClick={() => setJudge(true)}>
              <Glyph name="check" size={17} />选对了
            </button>
            <button type="button" className="room-quiet" disabled={!notation.ready} onClick={() => setJudge(false)}>
              <Glyph name="idea" size={17} />再想想
            </button>
          </div>
          <small>不计分 · 不录音</small>
        </div>
      )}
    </section>
  )
}

export function AfterClass({ progress, order, onDismiss }: {
  progress: TheoryProgress
  order: StudioOrder
  onDismiss: () => void
}) {
  const [cards] = useState(() => classQuestions(progress, order))
  const [index, setIndex] = useState(0)
  const level = THEORY_LEVELS.find(item => item.id === order.levelId)
  if (!level || !cards[index]) return null
  return (
    <DeskDialog title="课后答疑" variant="desk-paper desk-class" onDismiss={onDismiss}>
      <StudentPage key={index} card={cards[index]} index={index} count={cards.length}
        level={level} student={order.student}
        next={() => index + 1 < cards.length ? setIndex(index + 1) : onDismiss()} />
    </DeskDialog>
  )
}
