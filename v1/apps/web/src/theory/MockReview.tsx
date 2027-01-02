import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Treasure } from './AtlasArt'
import type { MockResult } from './mock'
import { mockPrimary, mockSecondary } from './MockParts'
import { ChapterScores, MockCorrections, TopicScores } from './MockBreakdown'
import { MockRound } from './MockRound'
import { mockChapters, mockMistakes } from './mockStudy'
import { Glyph } from './TheoryLayout'

const MockWorksheet = lazy(async () => ({ default: (await import('./WorksheetRoute')).MockWorksheet }))

export function MockReview({
  saved,
  canResume,
  result,
  onRetry,
  onSave,
}: {
  saved: boolean
  canResume: boolean
  result: MockResult
  onRetry: () => void
  onSave: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const retry = useRef<HTMLButtonElement>(null)
  const keep = useRef<HTMLButtonElement>(null)
  const [discard, setDiscard] = useState(false)
  const [scope, setScope] = useState<string>()
  const [view, setView] = useState<'result' | 'practice' | 'sheet'>('result')
  const retake = useRef<HTMLButtonElement>(null)
  const sheet = useRef<HTMLButtonElement>(null)
  const returnTarget = useRef<'practice' | 'sheet' | null>(null)
  const chapters = mockChapters(result)
  const selected = chapters.find(chapter => chapter.id === scope)
  const mistakes = mockMistakes(result, selected?.id)
  function back() {
    if (view !== 'result') returnTarget.current = view
    setView('result')
  }
  useLayoutEffect(() => {
    if (view !== 'result') return
    if (!returnTarget.current) {
      heading.current?.focus()
      return
    }
    const control = returnTarget.current === 'practice' ? retake.current : sheet.current
    control?.focus({ preventScroll: true })
    control?.scrollIntoView?.({ block: 'center' })
    returnTarget.current = null
  }, [view])
  useEffect(() => {
    if (discard) keep.current?.focus()
  }, [discard])
  function cancel() {
    setDiscard(false)
    retry.current?.focus()
  }
  const percent = result.total === 0 ? 0 : Math.round((result.correct / result.total) * 100)
  const missed = result.total - result.correct
  if (view === 'practice') return <MockRound source={mistakes} onBack={back} />
  if (view === 'sheet') return (
    <Suspense fallback={<p role="status">正在准备练习单…</p>}>
      <MockWorksheet questions={mistakes} chapter={selected?.id} onBack={back} saved={saved} />
    </Suspense>
  )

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

      <section className="exam-board" aria-labelledby="chapter-scores">
        <ChapterScores chapters={chapters} selected={scope} select={setScope} />
        <div className="exam-scope">
          <p aria-live="polite">
            <strong>{selected?.name ?? '全卷'} · {mistakes.length ? `错 ${mistakes.length} 题` : '全部答对'}</strong>
            <span>{mistakes.length ? '点选章节，只练本章错题。再练不改原卷成绩。' :
              selected && missed ? '可以选其他章节，或返回全部章节。' : '这份卷子没有错题。'}</span>
          </p>
          {mistakes.length > 0 && (
            <div>
              <button ref={retake} type="button" className={mockPrimary} onClick={() => setView('practice')}>
                <Glyph name="play" size={15} />错题再练
              </button>
              <button ref={sheet} type="button" className={mockSecondary} onClick={() => setView('sheet')}>
                <Glyph name="paper" size={16} />制作练习单
              </button>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" ref={retry} onClick={() => saved ? onRetry() : setDiscard(true)}
          aria-expanded={saved ? undefined : discard} className={missed ? mockSecondary : mockPrimary}>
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

      <MockCorrections mistakes={mistakes} chapter={selected?.name} />
      <TopicScores topics={selected?.topics ?? result.topics} />
    </div>
  )
}
