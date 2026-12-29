import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Treasure } from './AtlasArt'
import { THEORY_LEVELS } from './levels'
import type { MockQuestion, MockResult } from './mock'
import { MockNotation, mockPrimary, mockSecondary } from './MockParts'

const LEVEL_TITLES = new Map(THEORY_LEVELS.map(level => [level.id, level.title]))

/**
 * 交卷后的成绩页：先给分数与错题（带重练入口），再看各知识点的详细统计。
 * 判分与统计口径全部来自 gradeMock 的结果，这里只做展示。
 */
export function MockReview({
  saved,
  canResume,
  result,
  paper,
  answers,
  onRetry,
  onSave,
}: {
  saved: boolean
  canResume: boolean
  result: MockResult
  paper: MockQuestion[]
  answers: (number | null)[]
  onRetry: () => void
  onSave: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const retry = useRef<HTMLButtonElement>(null)
  const keep = useRef<HTMLButtonElement>(null)
  const [discard, setDiscard] = useState(false)
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    if (discard) keep.current?.focus()
  }, [discard])
  function cancel() {
    setDiscard(false)
    retry.current?.focus()
  }
  const percent = result.total === 0 ? 0 : Math.round((result.correct / result.total) * 100)
  const missed = result.total - result.correct
  const positionOf = new Map(paper.map((item, position) => [`${item.levelId}:${item.question.id}`, position]))

  return (
    <div className="exam-result grid gap-4">
      <section className="postcard exam-summary">
        <h1 tabIndex={-1} ref={heading} className="postcard-kicker"><Treasure name="prize" />模拟考成绩</h1>
        {!saved && (
          <div className="draft-alert">
            <p role="alert">本次成绩未能保存在本机。{canResume
              ? '作答暂留在这个标签页，关闭前请重新保存。'
              : '请留在本页重试或截图留存，刷新可能丢失作答。'}</p>
            <button type="button" className={mockSecondary} onClick={() => {
              setDiscard(false)
              onSave()
            }}>重新保存成绩</button>
          </div>
        )}
        <p className="exam-score">
          得分 {result.correct}/{result.total}
        </p>
        <p className="mt-1 text-body text-muted">
          正确率 {percent}% · 答对 {result.correct} 题 · 答错 {missed} 题
        </p>
        <div className="exam-scoreline mt-3 h-2 overflow-hidden rounded-full bg-line" role="presentation">
          <div className="h-full rounded-full bg-blue" style={{ width: `${percent}%` }} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" ref={retry} onClick={() => saved ? onRetry() : setDiscard(true)}
          aria-expanded={saved ? undefined : discard} className={mockPrimary}>
          再考一次
        </button>
        <Link to="/" className={mockSecondary}>
          回首页
        </Link>
      </div>
      {discard && !saved && (
        <section className="lesson-switch" aria-labelledby="discard-result-title" onKeyDown={event => {
          if (event.key === 'Escape') cancel()
        }}>
          <div>
            <h2 id="discard-result-title">这次成绩还没保存</h2>
            <p>再考一次会换成新试卷，当前作答将无法找回。</p>
          </div>
          <div>
            <button type="button" ref={keep} onClick={cancel}>保留成绩</button>
            <button type="button" onClick={onRetry}>放弃成绩并再考</button>
          </div>
        </section>
      )}

      <section aria-labelledby="mock-wrong-title">
        <h2 id="mock-wrong-title" className="text-heading font-semibold">
          错题清单
        </h2>
        {result.wrong.length === 0 ? (
          <p className="mt-2 rounded-card border border-blue/40 bg-primary/10 p-4 text-body text-blue">
            全部答对了！可以直接再考一次，看看能不能稳住。
          </p>
        ) : (
          <>
            <p className="mt-1 text-caption text-muted">共 {result.wrong.length} 道，先看错在哪里，再回对应知识点重练。</p>
            <ol className="mt-3 grid gap-3 md:grid-cols-2">
              {result.wrong.map(({ levelId, question }) => {
                const position = positionOf.get(`${levelId}:${question.id}`)
                const chosen = position === undefined ? null : answers[position]
                return (
                  <li key={`${levelId}:${question.id}`} className="correction">
                    <p className="text-caption text-muted">{LEVEL_TITLES.get(levelId) ?? levelId}</p>
                    <h3 className="mt-1 text-body font-semibold leading-relaxed">{question.prompt}</h3>
                    {question.image ? <MockNotation image={question.image} /> : null}
                    <p className="mt-2 text-body text-blue">正确答案：{question.options[question.answer]}</p>
                    {chosen != null && (
                      <p className="mt-1 text-body text-muted">你的答案：{question.options[chosen]}</p>
                    )}
                    <p className="mt-1 text-body leading-relaxed text-muted">{question.explanation}</p>
                    <Link
                      to={`/theory/${levelId}`}
                      className="mt-2 inline-flex min-h-11 items-center text-body text-blue hover:underline"
                    >
                      去练这个知识点
                    </Link>
                  </li>
                )
              })}
            </ol>
          </>
        )}
      </section>

      <section aria-labelledby="mock-topics-title">
        <h2 id="mock-topics-title" className="text-heading font-semibold">
          各知识点答对题数
        </h2>
        <p className="mt-1 text-caption text-muted">
          标有「待复习」的知识点有错题。
        </p>
        <dl className="mt-3 grid gap-x-6 sm:grid-cols-2">
          {result.topics.map(topic => {
            const missedHere = topic.correct < topic.total
            return (
              <div
                key={topic.knowledgePoint}
                className="flex items-center justify-between gap-3 border-b border-line py-2 text-body"
              >
                <dt className={missedHere ? 'text-ink' : 'text-muted'}>{topic.knowledgePoint}</dt>
                <dd className={`shrink-0 font-semibold ${missedHere ? 'text-blue' : 'text-muted'}`}>
                  {missedHere && <span className="topic-revisit">待复习</span>}{topic.correct}/{topic.total}
                </dd>
              </div>
            )
          })}
        </dl>
      </section>
    </div>
  )
}
