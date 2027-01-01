import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { allLevels, THEORY_LEVELS } from './levels'
import { shuffleOptions } from './optionOrder'
import { Treasure } from './AtlasArt'
import { Glyph } from './TheoryLayout'
import { ReviewDrill, type DrillItem, type RecallResult } from './ReviewDrill'
import { ReviewMistakes, useMistakeFilters } from './ReviewMistakes'
import { FerryLetter } from './FerryLetter'
import { nextRecallDate, RECALL_BATCH, reviewPlan, type RecallEntry, type WrongEntry } from './review'
import { loadProgress } from './storage'
import { useStudyRefresh } from './useStudyRefresh'

const BUILTIN_LEVEL_IDS = new Set(THEORY_LEVELS.map(level => level.id))

function scheduledDate(dueOn: string, now: Date) {
  if (dueOn === nextRecallDate(now, 1)) return '明天'
  const [year, month, day] = dueOn.split('-').map(Number)
  return (year === now.getFullYear() ? '' : year + ' 年 ') + month + ' 月 ' + day + ' 日'
}

function Schedule({ upcoming, now }: { upcoming: RecallEntry[]; now: Date }) {
  const date = upcoming[0]?.dueOn
  return (
    <details className="recall-calendar">
      <summary>
        <Glyph name="calendar" size={18} />
        {date ? <span>下次回顾　<time dateTime={date}>{scheduledDate(date, now)}</time> · {upcoming.filter(e => e.dueOn === date).length} 题</span>
          : <span>隔天回顾怎么安排？</span>}
        <Glyph name="up" size={16} />
      </summary>
      <div>
        <ol>
          {['订正', '隔 1 天', '再隔 2 天', '再隔 4 天'].map((label, index) => (
            <li key={label}><span>{index ? '第 ' + index + ' 轮' : '起点'}</span>{label}</li>
          ))}
        </ol>
        <p>答对才往后排。晚几天来也没关系，按实际答对日算。到期后重练整关也算。答错会回到待订正。</p>
        <p>单题复习计入正确率和掌握度，不发星和练习点。</p>
      </div>
    </details>
  )
}

export function TheoryReview({ allowRevisit = true }: { allowRevisit?: boolean }) {
  useStudyRefresh()
  const [queue, setQueue] = useState<DrillItem[] | null>(null)
  const [letter, setLetter] = useState(false)
  const [result, setResult] = useState<RecallResult>()
  const filters = useMistakeFilters()
  const heading = useRef<HTMLHeadingElement>(null)
  const returning = useRef(false)
  useEffect(() => {
    if (returning.current && !queue) {
      heading.current?.focus()
      returning.current = false
    }
  }, [queue, letter])

  function start(items: (WrongEntry | RecallEntry)[]) {
    if (!items.length) return
    setLetter(false)
    setResult(undefined)
    setQueue(items.map(item => ({
      ...item,
      order: BUILTIN_LEVEL_IDS.has(item.levelId)
        ? shuffleOptions([item.question])[0]
        : item.question.options.map((_, index) => index),
    })))
  }

  function showList(correctedTriad: boolean, summary?: RecallResult) {
    returning.current = true
    setLetter(correctedTriad)
    setResult(summary)
    setQueue(null)
  }

  if (queue) return (
    <main className="review-page mx-auto w-full max-w-[1120px] px-4 py-6">
      <ReviewDrill items={queue} onExit={showList} />
    </main>
  )

  const now = new Date()
  const levels = allLevels()
  const plan = reviewPlan(loadProgress(), now, levels)
  const { mistakes, paused } = plan
  const due = allowRevisit ? plan.due : []
  const upcoming = allowRevisit ? plan.upcoming : []
  const batch = due.slice(0, RECALL_BATCH)
  const recall = !letter && (due.length > 0 || result || (!mistakes.length && upcoming.length > 0))
  const ready = !letter && due.length > 0
  const practiceAll = (
    <button type="button" onClick={() => start(mistakes)} className="inline-flex min-h-11 items-center justify-center bg-primary px-5">
      只练错题
    </button>
  )
  const goStudy = <Link to="/theory" className="inline-flex min-h-11 items-center justify-center bg-primary px-5">去练一关</Link>

  return (
    <main className="review-page mx-auto w-full max-w-[1120px] px-4 py-6">
      <header className={letter ? 'review-return' : recall ? 'postcard recall-cover' : 'postcard review-cover'}>
        {recall && <img className="recall-art" src="/studio/xiaoxi-revisit.webp" alt="" width="1460" height="562" />}
        <p className="postcard-kicker"><Treasure name="book" />错题本{recall && <span>隔天回顾</span>}</p>
        <h1 ref={heading} tabIndex={-1}>
          {letter ? (mistakes.length ? `还有 ${mistakes.length} 道待订正` : '错题都订正好了')
            : ready ? '还记得这几题吗？'
            : result ? (result.unsaved ? '有作答还没保存' : '今天的回顾完成了')
            : recall ? '回顾安排好了' : '答错的题在这里'}
        </h1>
        {!letter && (
          <div className="review-summary">
            {result && (
              <p role="status">
                <strong>本组答对 {result.correct}/{result.answered}</strong>
                {result.missed > 0 && `${result.missed} 题已放回待订正。`}
                {result.unsaved > 0 && `${result.unsaved} 题未保存，请核对本机进度。`}
              </p>
            )}
            {ready ? (
              <p>今天{result ? '还' : ''}有 {due.length} 题，先想一遍再看解析。</p>
            ) : mistakes.length ? (
              <p><strong>共 {mistakes.length} 道待订正</strong>同一道题之后答对，会自动移出。</p>
            ) : !result && (
              <p><strong>{paused.length ? '没有其他待订正的题。' : '还没有错题。'}</strong>
                {upcoming.length ? '订正过的题，隔几天再试试。' : !paused.length && '闯关结束后，答错的题会自动收进来。'}</p>
            )}
          </div>
        )}
        {ready ? (
          <button type="button" className="inline-flex items-center justify-center bg-primary" onClick={() => start(batch)}>
            <Glyph name="play" size={15} />开始回顾 · {batch.length} 题
          </button>
        ) : mistakes.length ? practiceAll : goStudy}
      </header>
      {paused.length > 0 && <aside className="score-paused">
        <span>{paused.length} 道自编题的谱例不可用，暂缓练习。原记录已保留。</span>
        <Link to="/theory/import">去修订谱例 <Glyph name="next" size={15} /></Link>
      </aside>}
      {letter && <FerryLetter from="review" onSkip={() => showList(false)} />}
      {letter && due.length > 0 && (
        <button type="button" className="recall-after-letter" onClick={() => start(batch)}>
          隔天回顾 · 开始回顾 {batch.length} 题 <Glyph name="next" size={15} />
        </button>
      )}
      {allowRevisit && !letter && (upcoming.length > 0 || due.length > 0 || result) && <Schedule upcoming={upcoming} now={now} />}
      {allowRevisit && !letter && (mistakes.length > 0 || due.length > 0) && (
        <Link className="worksheet-link" to="/theory/review/sheet">
          <Glyph name="paper" size={18} />制作练习单
          <span>选题后打印或下载</span><Glyph name="next" size={16} />
        </Link>
      )}
      {mistakes.length > 0 && (
        <ReviewMistakes entries={mistakes} levels={levels} filters={filters} practice={start} needsAction={ready} />
      )}
      <Link to="/theory" className="mt-4 inline-flex min-h-11 items-center text-body text-blue">返回知识点</Link>
    </main>
  )
}
