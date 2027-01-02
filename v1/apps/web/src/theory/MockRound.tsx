import { useLayoutEffect, useRef, useState } from 'react'
import { DemoButton } from '../listen/DemoButton'
import { LevelArt, Starlight, Treasure } from './AtlasArt'
import { chapterFor } from './chapters'
import { MockNotation, mockPrimary, mockSecondary } from './MockParts'
import { otherQuestions, roundSummary, studyRound, type StudyItem } from './mockStudy'
import { useNotation } from './Notation'
import { Glyph } from './TheoryLayout'
import { useQuizKeys } from './useQuizKeys'

/** 与模考答卷分开。重练的作答只保留在本次打开的成绩页内。 */
export function MockRound({ source, onBack }: { source: StudyItem[]; onBack: () => void }) {
  const [round, setRound] = useState(() => studyRound(source))
  const [choice, setChoice] = useState<number | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const feedback = useRef<HTMLDivElement>(null)
  const { items, answers, orders, variant } = round
  const index = answers.length
  const item = items[index]
  const notation = useNotation(item?.question.image)
  const name = variant ? '换题巩固' : '错题再练'
  const answered = choice !== null
  const order = orders[index]

  function pick(option: number) {
    if (item && !answered && notation.ready) setChoice(option)
  }
  function advance() {
    if (!item) return
    setRound({ ...round, answers: [...answers, choice] })
    setChoice(null)
  }

  useQuizKeys(Boolean(item), position => {
    if (order[position] !== undefined) pick(order[position])
  }, answered ? advance : undefined)
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [round])
  useLayoutEffect(() => {
    if (!answered) return
    feedback.current?.focus({ preventScroll: true })
    feedback.current?.scrollIntoView?.({ block: 'nearest' })
  }, [answered])

  if (!item) {
    const { remaining, correct, skipped, wrong } = roundSummary(round)
    return (
      <section className="retake-finish">
        <div className="postcard exam-summary">
          <Starlight />
          <p className="postcard-kicker"><Treasure name="prize" />{name} · 本轮小结</p>
          <h1 ref={title} tabIndex={-1}>本轮答对 {correct}/{items.length} 题</h1>
          <p>{wrong ? `答错 ${wrong} 题。` : null}{skipped ? `跳过 ${skipped} 题。` : null}
            {!remaining.length && (variant ? '换了新题，也全部答对了！' : '这轮全部答对了！')}
          </p>
        </div>
        <div className="retake-actions">
          {remaining.length > 0 ? (
            <button type="button" className={mockPrimary}
              onClick={() => setRound(studyRound(remaining, variant))}>
              再练剩下 {remaining.length} 题
            </button>
          ) : !variant && (
            <button type="button" className={mockPrimary}
              onClick={() => setRound(studyRound(otherQuestions(source), true))}>
              换题巩固
            </button>
          )}
          <button type="button" onClick={onBack} className={mockSecondary}>返回模考成绩</button>
        </div>
        <p className="retake-note">
          {remaining.length > 0 ? '可以只练这轮答错或跳过的题。' : !variant ? '换题会从本次所选的每个知识点再出一道新题。' : null}
          练习不改原卷成绩，不计入掌握度和错题本。
        </p>
        <ul className="retake-checklist">
          {items.map(({ level, question }, i) => {
            const hit = question.answer === answers[i]
            return (
              <li key={level.id + question.id} data-hit={hit}>
                <LevelArt level={level} /><span>{level.title}</span>
                <strong>{hit ? '答对' : answers[i] === null ? '跳过' : '答错'}</strong>
              </li>
            )
          })}
        </ul>
      </section>
    )
  }

  const { level, question, mark } = item
  const hit = question.answer === choice
  return (
    <section className="retake" data-chapter={chapterFor(level).id}>
      <div className="retake-head">
        <strong><Treasure name="compass" />{name}<span>{index + 1} / {items.length}</span></strong>
        <button type="button" className={mockSecondary} onClick={onBack}>返回成绩</button>
      </div>
      <div className="lesson-track" aria-hidden="true">
        {items.map((entry, i) =>
          <span key={i} data-state={i === index ? 'active' : i > index ? undefined :
            answers[i] === null ? 'skipped' : entry.question.answer === answers[i] ? 'right' : 'wrong'} />)}
      </div>
      <div className="retake-body">
        <div>
          <div className="prompt-card">
            <p className="retake-topic">
              <LevelArt level={level} />
              {mark ? `原卷第 ${mark.no} 题 · ` : ''}{level.title}
            </p>
            <h1 ref={title} tabIndex={-1}>{question.prompt}</h1>
            {question.image ? <MockNotation image={question.image} load={notation} /> :
              <div className="prompt-illustration" aria-hidden="true" />}
          </div>
          <p className="retake-note">选择后立即核对。这轮不计分，退出后不保留进度。</p>
        </div>
        <div>
          <div className="grid gap-2">
            {order.map((option, position) => {
              const outcome = !answered ? undefined : option === question.answer ? 'right' : choice === option ? 'wrong' : undefined
              return (
                <button type="button" key={option} className="answer-option flex w-full border text-left"
                  data-outcome={outcome} aria-keyshortcuts={'ABCD'[position]} aria-pressed={choice === option}
                  disabled={answered || !notation.ready} onClick={() => pick(option)}>
                  <kbd>{'ABCD'[position]}</kbd><span>{question.options[option]}</span>
                  {outcome && <Glyph name={outcome === 'right' ? 'check' : 'cross'} />}
                </button>
              )
            })}
          </div>
          {answered && (
            <div className="retake-feedback" ref={feedback} tabIndex={-1} data-hit={hit}>
              <h2>{hit ? '答对了' : '答错了'} · 正确答案是「{question.options[question.answer]}」</h2>
              {mark && <p className="retake-original">原卷选择了「{question.options[mark.choice]}」</p>}
              <p>{question.explanation}</p>
              <DemoButton className="exam-hear" levelId={level.id} title={level.title}>
                <Glyph name="listen" size={17} />听知识点示范
              </DemoButton>
            </div>
          )}
          <button type="button" aria-keyshortcuts={answered ? 'Enter' : undefined}
            className={`retake-next ${answered ? mockPrimary : mockSecondary}`} onClick={advance}>
            {!answered ? '先跳过' : index + 1 === items.length ? '看本轮小结' : '下一题'}
          </button>
        </div>
      </div>
    </section>
  )
}
