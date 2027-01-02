import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Starlight, Treasure } from './AtlasArt'
import { Glyph } from './TheoryLayout'
import { MockAnswerCard } from './MockAnswerCard'
import { MockNotation, mockGhost, mockPrimary, mockSecondary } from './MockParts'
import { MockReview } from './MockReview'
import { lastMockReview } from './backup'
import { useStudyRefresh } from './useStudyRefresh'
import { shuffleOptions } from './optionOrder'
import { useNotation } from './Notation'
import { useQuizKeys } from './useQuizKeys'
import { THEORY_LEVELS } from './levels'
import {
  clearMockDraft,
  drawMock,
  gradeMock,
  loadMockDraft,
  MOCK_TOTAL,
  saveMockDraft,
  saveMockResult,
  type MockDraft,
  type MockQuestion,
  type MockResult,
} from './mock'

const HIGHLIGHTS = [
  { icon: 'compass', title: '按题号跳转', detail: '点答题卡上的题号切换题目，或直接跳到第一道漏题。' },
  { icon: 'book', title: '交卷前可改答', detail: '重新选择即可修改答案。全部答完后交卷，查看成绩和错题解析。' },
  { icon: 'sail', title: '同一标签页续答', detail: '刷新或返回首页后仍可继续。关闭标签页会丢失草稿。' },
] as const

function LastExam({ review }: { review: (result: MockResult) => void }) {
  useStudyRefresh()
  const previous = lastMockReview()
  if (!previous) return null
  return (
    <button type="button" onClick={() => review(previous)} className={`mt-4 w-full ${mockSecondary}`}>
      回顾上次模考 · {previous.correct}/{previous.total}
    </button>
  )
}

export function TheoryMock({ temporary = false }: { temporary?: boolean }) {
  // 首次渲染读一次草稿：交卷前刷新/锁屏回来还能接着答。
  const [draft] = useState(() => loadMockDraft())
  const [orders, setOrders] = useState(draft?.orders)
  const [replaced, setReplaced] = useState<MockDraft | null>(null)
  const [paper, setPaper] = useState<MockQuestion[]>(draft?.paper ?? [])
  const [index, setIndex] = useState(draft?.index ?? 0)
  const [answers, setAnswers] = useState<(number | null)[]>(draft?.answers ?? [])
  const [resumed, setResumed] = useState(Boolean(draft))
  const [saved, setSaved] = useState(!draft?.pendingSave)
  const [draftFailed, setDraftFailed] = useState(false)
  const [result, setResult] = useState<MockResult | null>(() =>
    draft?.pendingSave ? gradeMock(draft.paper, draft.answers) : null)
  const headingRef = useRef<HTMLHeadingElement | null>(null)

  function start() {
    const nextPaper = drawMock()
    const blank = nextPaper.map(() => null)
    const nextOrders = shuffleOptions(nextPaper.map(item => item.question))
    setOrders(nextOrders)
    setPaper(nextPaper)
    setIndex(0)
    setAnswers(blank)
    setResult(null)
    setSaved(true)
    setResumed(false)
    setDraftFailed(!saveMockDraft({ orders: nextOrders, paper: nextPaper, answers: blank, index: 0 }))
  }

  function restart() {
    if (answers.some(answer => answer !== null)) setReplaced({ paper, answers, index, orders })
    start()
    window.setTimeout(() => headingRef.current?.focus(), 0)
  }

  function undo() {
    if (!replaced) return
    setPaper(replaced.paper)
    setAnswers(replaced.answers)
    setIndex(replaced.index)
    setOrders(replaced.orders)
    setDraftFailed(!saveMockDraft(replaced))
    setReplaced(null)
    setResumed(true)
    window.setTimeout(() => headingRef.current?.focus(), 0)
  }

  function goTo(next: number) {
    const target = Math.min(Math.max(next, 0), paper.length - 1)
    setIndex(target)
    setDraftFailed(!saveMockDraft({ orders, paper, answers, index: target }))
    // 等手机答题卡收起、标题更新后再聚焦，避免跳到屏幕外。
    window.setTimeout(() => {
      const heading = headingRef.current
      heading?.focus({ preventScroll: true })
      heading?.scrollIntoView?.({ block: 'nearest' })
    }, 0)
  }

  function jumpToFirstUnanswered() {
    const next = answers.findIndex(answer => answer === null)
    if (next >= 0) goTo(next)
  }

  function pick(optionIndex: number) {
    if (!notation.ready) return
    setReplaced(null)
    const next = answers.map((answer, i) => (i === index ? optionIndex : answer))
    setAnswers(next)
    setDraftFailed(!saveMockDraft({ orders, paper, answers: next, index }))
  }

  function persist(graded: MockResult) {
    const ok = saveMockResult(graded)
    setSaved(ok)
    if (ok) {
      clearMockDraft()
      setDraftFailed(false)
    } else {
      setDraftFailed(!saveMockDraft({ paper, answers, index, orders, pendingSave: true }))
    }
  }

  function submit() {
    const graded = gradeMock(paper, answers)
    if (!graded) return
    persist(graded)
    setResumed(false)
    setResult(graded)
  }

  const question = paper[index]?.question
  const notation = useNotation(result ? undefined : question?.image)
  const order = orders?.[index] ?? question?.options.map((_, i) => i) ?? []
  useQuizKeys(!result && paper.length > 0, position => {
    if (notation.ready && order[position] !== undefined) {
      pick(order[position])
      headingRef.current?.focus({ preventScroll: true })
    }
  }, index + 1 < paper.length ? () => goTo(index + 1) : undefined)

  if (result) return <MockReview saved={saved} result={result} onRetry={start}
    canResume={!draftFailed && !temporary} onSave={() => persist(result)} />

  if (paper.length === 0) {
    return (
      <section className="mock-front">
        <header className="postcard mock-intro">
          <Starlight />
          <p className="postcard-kicker"><Glyph name="clock" size={18} />{MOCK_TOTAL} 题 · 约 10 分钟</p>
          <h1>乐理模拟卷</h1>
          <button type="button" onClick={start} className={mockPrimary}>
            <Glyph name="play" size={15} />开始模拟考
          </button>
        </header>
        <p className="mt-4 text-body leading-relaxed text-muted">
          覆盖记谱、节奏、音程、和弦、调式。{THEORY_LEVELS.length === MOCK_TOTAL
            ? `从 ${THEORY_LEVELS.length} 个内置知识点各抽 1 题。`
            : `按知识点分轮抽取 ${MOCK_TOTAL} 题。`}模考单独计分，不计入闯关掌握度。
        </p>
        <ul className="exam-features">
          {HIGHLIGHTS.map(item => (
            <li key={item.title}>
              <Treasure name={item.icon} />
              <p className="text-body font-semibold">{item.title}</p>
              <p className="mt-1 text-caption leading-relaxed text-muted">
                {temporary && item.icon === 'sail' ? '返回试玩首页后可继续。刷新、重置或关闭试玩会清空草稿。' : item.detail}
              </p>
            </li>
          ))}
        </ul>
        <LastExam review={setResult} />
        <Link to="/" className={mockGhost + ' mt-4'}>回首页</Link>
      </section>
    )
  }

  const total = paper.length
  const answered = answers.filter(answer => answer !== null).length
  const remaining = total - answered

  return (
    <div className="exam-paper grid gap-4">
      <header className="exam-progress grid gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="exam-name">
            <Treasure name="book" />
            <p className="text-caption text-muted">模拟考</p>
            <p className="mt-1 text-body font-semibold">答完 {total} 题再交卷</p>
          </div>
          <Link to="/" className={`${mockGhost} shrink-0`}>
            返回首页
          </Link>
        </div>
        <div className="flex items-center justify-between gap-3 text-caption text-muted" aria-live="polite">
          <span>
            第 {index + 1} / {total} 题
          </span>
          <span>
            已答 {answered}/{total}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-line" role="presentation">
          <div className="h-full rounded-full bg-blue" style={{ width: `${(answered / total) * 100}%` }} />
        </div>
      </header>

      {resumed && Boolean(draft?.recheck) && (
        <p className="draft-alert" role="status">题库已更新。已清除 {draft?.recheck} 道题的旧作答，请重新作答；其余选择已保留。</p>
      )}
      {draftFailed && <p className="draft-alert" role="alert">模拟卷草稿未更新。请留在本页交卷，刷新可能丢失进度。</p>}
      {resumed ? (
        <div className="flex items-center justify-between gap-2 rounded-control border border-blue/40 bg-primary/10 px-3 py-2">
          <span className="text-caption text-blue">已恢复上次未交卷的作答</span>
          <button type="button" onClick={restart} className="min-h-11 text-caption font-semibold text-blue underline">
            重新开始
          </button>
        </div>
      ) : replaced ? (
        <div className="exam-undo">
          <p role="status">已换新卷。作答或离开前可撤销。</p>
          <button type="button" onClick={undo}>撤销换卷</button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <section aria-labelledby="mock-question-title" className="exam-task">
          <div className="prompt-card">
            <h1 id="mock-question-title" ref={headingRef} tabIndex={-1}>
              {question.prompt}
            </h1>
            {question.image && <MockNotation image={question.image} load={notation} />}
          </div>
          <div className="mt-4 grid gap-2">
            {order.map((optionIndex, displayIndex) => {
              const option = question.options[optionIndex]
              const selected = answers[index] === optionIndex
              return (
                <button
                  key={optionIndex}
                  type="button"
                  disabled={!notation.ready}
                  aria-pressed={selected}
                  aria-keyshortcuts={'ABCD'[displayIndex]}
                  onClick={() => pick(optionIndex)}
                  className="answer-option flex w-full border text-left"
                >
                  <kbd>{'ABCD'[displayIndex]}</kbd>
                  <span>{option}</span>
                  {selected && <Glyph name="check" />}
                </button>
              )
            })}
          </div>
          <nav className="mt-4 grid grid-cols-2 gap-2" aria-label="翻题">
            <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)} className={mockSecondary}>
              上一题
            </button>
            <button
              type="button"
              disabled={index + 1 === total}
              aria-keyshortcuts="Enter"
              onClick={() => goTo(index + 1)}
              className={mockSecondary}
            >
              下一题
            </button>
          </nav>
          <p className="mt-3 text-caption text-muted">
            {remaining > 0 ? `还有 ${remaining} 题未作答，答完才能交卷。` : '全部答完了，交卷前还能改答案。'}
          </p>
          <button type="button" disabled={remaining > 0} onClick={submit} className={`mt-2 w-full ${mockPrimary}`}>
            交卷
          </button>
          <p className="mt-3 hidden text-center text-caption text-muted lg:block">A–D 选答案，Enter 翻到下一题</p>
        </section>

        <MockAnswerCard
          total={total}
          index={index}
          answers={answers}
          onJump={goTo}
          onJumpFirstUnanswered={jumpToFirstUnanswered}
          className="order-first lg:order-none"
        />
      </div>
    </div>
  )
}
