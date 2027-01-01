import { useEffect, useRef, useState } from 'react'
import { chapterFor } from './chapters'
import { findLevel } from './levels'
import { Glyph } from './TheoryLayout'
import { Notation, useNotation } from './Notation'
import { useQuizKeys } from './useQuizKeys'
import { isMajorMinorQuestion, RECALL_INTERVALS, type RecallEntry, type WrongEntry } from './review'
import { recordRecall, recordReview } from './storage'

/** 一次「只练错题」的固定队列：开始时就冻结，中途新增或订正不会插队。 */
export type DrillItem = (WrongEntry | RecallEntry) & {
  /** 显示位置 → 原始选项下标；判分、正确答案和存储都只认原始下标。 */
  order: number[]
}

export interface RecallResult {
  answered: number
  correct: number
  missed: number
  unsaved: number
}

interface Answer {
  /** 用户点的显示位置。 */
  choice: number
  correct: boolean
  /** recordReview 的返回值：false 说明这次作答没写进本机。 */
  saved: boolean
}

const OPTION_KEYS = ['A', 'B', 'C', 'D']
const KEYCAP = 'inline-flex min-h-5 min-w-5 items-center justify-center rounded border border-line bg-canvas px-1 font-sans text-[11px] leading-5 text-muted'
const PRIMARY = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 text-body font-semibold text-white disabled:opacity-40'

/**
 * 错题专项练习：逐道作答，选择即锁定并落盘（答对移出错题本，答错留着）。
 * 单题订正不授星、不发练习点，也不碰关卡草稿。
 */
export function ReviewDrill({ items, onExit }: {
  items: DrillItem[]
  onExit: (correctedTriad: boolean, recall?: RecallResult) => void
}) {
  const total = items.length
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const correctedTriad = useRef(false)
  const results = useRef<Answer[]>([])
  function exit() {
    const done = results.current
    onExit(correctedTriad.current, 'round' in items[0] && done.length ? {
      answered: done.length,
      correct: done.filter(a => a.correct).length,
      missed: done.filter(a => a.saved && !a.correct).length,
      unsaved: done.filter(a => !a.saved).length,
    } : undefined)
  }

  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [index])

  const item = items[index]
  const question = item.question
  const notation = useNotation(question.image)
  const level = findLevel(item.levelId)
  const last = index === total - 1
  // 正确答案在本次显示顺序里的位置。
  const answerPosition = item.order.indexOf(question.answer)

  function choose(position: number) {
    if (!notation.ready || answer || results.current[index] || item.order[position] === undefined) return
    const correct = item.order[position] === question.answer
    const saved = 'round' in item ? recordRecall(item, correct) : recordReview(item.levelId, question.id, correct, item)
    if (!('round' in item) && saved && correct && isMajorMinorQuestion(item.levelId, question.id)) correctedTriad.current = true
    const result = { choice: position, correct, saved }
    results.current.push(result)
    setAnswer(result)
  }

  function advance() {
    if (!answer) return
    if (last) {
      exit()
      return
    }
    setIndex(value => value + 1)
    setAnswer(null)
  }

  useQuizKeys(true, choose, answer ? advance : undefined)

  return (
    <section data-chapter={level ? chapterFor(level).id : 'custom'} className="drill rounded-card border border-line bg-card p-5 sm:p-6 lg:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-caption text-muted">
        <span>
          第 {index + 1} / {total} 题
        </span>
        <button
          type="button"
          onClick={exit}
          className="inline-flex min-h-11 items-center rounded-control px-2 text-caption text-muted hover:text-ink"
        >
          回错题本
        </button>
      </div>
      <h1 ref={heading} tabIndex={-1} className="mt-2 text-heading font-semibold">
        {'round' in item ? <>隔天回顾 <span className="recall-round">第 {item.round} / {RECALL_INTERVALS.length} 轮</span></> : '只练错题'}
      </h1>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-blue transition-[width]"
          style={{ width: `${((index + (answer ? 1 : 0)) / total) * 100}%` }}
        />
      </div>

      {/* PC 分栏：左边知识点与谱例/题干，右边选项与反馈；窄屏按同样顺序单栏。 */}
      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="prompt-card">
          <p className="prompt-source">{item.levelTitle}</p>
          {question.image ? (
            <div className="mt-2 overflow-hidden rounded-control border border-line bg-white p-2 lg:p-3">
              <Notation load={notation} className="mx-auto block h-auto max-h-[200px] w-auto max-w-full lg:max-h-[420px]" />
            </div>
          ) : null}
          <h2
            className={`font-semibold leading-snug ${
              question.image ? 'mt-4 text-heading' : 'mt-2 text-heading lg:text-[26px] lg:leading-tight'
            }`}
          >
            {question.prompt}
          </h2>
          {!question.image && <div className="prompt-illustration" aria-hidden="true" />}
        </div>

        <div className="grid content-start gap-3">
          <div className="grid gap-2">
            {item.order.map((original, position) => {
              const chosen = answer?.choice === position
              const isAnswer = position === answerPosition
              const tone = !answer
                ? 'border-line bg-card-raised text-ink'
                : isAnswer
                  ? 'border-blue bg-primary/20 text-ink'
                  : chosen
                    ? 'border-muted text-muted line-through'
                    : 'border-line bg-card-raised text-ink'
              return (
                <button
                  key={original}
                  type="button"
                  aria-keyshortcuts={OPTION_KEYS[position]}
                  disabled={!notation.ready || Boolean(answer)}
                  onClick={() => choose(position)}
                  data-outcome={answer && isAnswer ? 'right' : chosen ? 'wrong' : undefined}
                  className={`answer-option flex min-h-11 items-start gap-2 rounded-control border px-4 py-3 text-left text-body ${tone} disabled:cursor-default`}
                >
                  <kbd className={`${KEYCAP} mt-0.5 shrink-0`}>{OPTION_KEYS[position]}</kbd>
                  <span className="min-w-0">{question.options[original]}</span>
                  {answer && isAnswer && <Glyph name="check" />}
                  {chosen && !isAnswer && <Glyph name="cross" />}
                </button>
              )
            })}
          </div>

          {/* 常驻 live region：作答后才填内容，屏幕阅读器才播报得到反馈。 */}
          <div
            role="status"
            aria-live="polite"
            data-outcome={answer?.correct ? 'right' : 'wrong'}
            className={answer ? 'answer-detail' : ''}
          >
            {answer ? (
              <>
                <p className={`text-body font-semibold ${answer.correct ? 'text-blue' : 'text-ink'}`}>
                  {answer.correct ? '答对了' : '答错了'}
                </p>
                <p className="mt-1 text-body text-blue">
                  正确答案：{question.options[question.answer]}
                </p>
                <p className="mt-1 text-body leading-relaxed text-muted">{question.explanation}</p>
                {answer.saved && 'round' in item && (
                  <p className="recall-feedback">
                    {!answer.correct ? '这题已放回待订正。' : item.round === RECALL_INTERVALS.length
                      ? '这题的三轮回顾都完成了。'
                      : `这题过 ${RECALL_INTERVALS[item.round]} 天再试一次。`}
                  </p>
                )}
                {!answer.saved && (
                  <p className="mt-1 text-caption text-muted">
                    未保存。进度或题目可能已在其他页面更新，也可能是本机存储不可用。
                  </p>
                )}
              </>
            ) : null}
          </div>

          <button type="button" aria-keyshortcuts="Enter" onClick={advance} disabled={!answer} className={`${PRIMARY} w-full`}>
            {last ? '完成复习' : '下一题'}
          </button>
          <p className="hidden text-center text-caption text-muted lg:block">A–D 选答案，Enter 继续</p>
        </div>
      </div>
    </section>
  )
}
