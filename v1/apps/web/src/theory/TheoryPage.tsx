import { useContext, useEffect, useRef, useState } from 'react'
import { ChapterMemory } from './ChapterSession'
import { DemoButton } from '../listen/DemoButton'
import { LevelArt, Starlight, Treasure } from './AtlasArt'
import { chapterFor } from './chapters'
import { Glyph } from './TheoryLayout'
import { FerryLetter } from './FerryLetter'
import { Notation, ReadOnlyNotation, useNotation } from './Notation'
import { hasLessonScores } from './scoreCatalog'
import { useQuizKeys } from './useQuizKeys'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from '@solfege/ui'
import { clearLevelDraft, hiddenOptions, newRoundId, pendingDraft, saveLevelDraft } from './levelDraft'
import { shuffleOptions } from './optionOrder'
import { allLevels, nextLevel } from './levels'
import { useStudyRefresh } from './useStudyRefresh'
import { creditedPoints, upgradeLevel } from './room'
import { nextCombo as resolveCombo, pointsFor, starsForCorrect } from './scoring'
import { bestStarsFor, loadProgress, recordAttempt } from './storage'
import { dayKey, orderReady, specialFor, studioOf } from './studio'
import type { Stars, TheoryAnswer, TheoryAttempt, TheoryLevel } from './types'

type Phase = 'concept' | 'quiz' | 'result'

interface Result {
  saved: boolean
  changed?: boolean
  duplicate?: boolean
  stars: Stars
  points: number
  best: Stars
  correctedTriad: boolean
}

const OPTION_KEYS: string[] = ['A', 'B', 'C', 'D']

const PRIMARY = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 text-body font-semibold text-white'
const SECONDARY = 'inline-flex min-h-11 items-center justify-center rounded-control border border-line px-4 text-body text-muted hover:text-ink'
const KEYCAP = 'inline-flex min-h-5 min-w-5 items-center justify-center rounded border border-line bg-canvas px-1 font-sans text-[11px] leading-5 text-muted'

/** 答题和续答都按题库顺序重放，每道题的唯一选择决定对错和连击。 */
function scorePicks(level: TheoryLevel, picks: Record<string, number>, shieldAvailable: boolean) {
  const answers: TheoryAnswer[] = []
  let correct = 0
  let combo = 0
  let maxCombo = 0
  let shieldedId: string | null = null
  for (const question of level.questions) {
    if (!Object.hasOwn(picks, question.id)) continue
    const isRight = picks[question.id] === question.answer
    answers.push({ questionId: question.id, correct: isRight })
    if (isRight) correct++
    const resolved = resolveCombo(isRight, combo, shieldAvailable, shieldedId !== null)
    if (resolved.shielded) shieldedId = question.id
    combo = resolved.combo
    maxCombo = Math.max(maxCombo, combo)
  }
  return { picks, answers, correct, combo, maxCombo, shieldedId }
}

/** 谱例题面：手机保持原来的 200px 上限，PC 分栏后放大，看清符头与调号。 */
function NotationFigure({ image, load }: { image: string; load?: ReturnType<typeof useNotation> }) {
  const className = 'mx-auto block h-auto max-h-[200px] w-auto max-w-full object-contain lg:w-full lg:max-h-[340px]'
  return (
    <figure className="overflow-hidden rounded-control border border-line bg-white p-2 lg:p-3">
      {load ? <Notation load={load} className={className} /> : <ReadOnlyNotation image={image} className={className} />}
    </figure>
  )
}

function StarsRow({ value, size = 'text-heading' }: { value: Stars; size?: string }) {
  return (
    <span role="img" className={`${size} tracking-[0.2em]`} aria-label={`${value} 星`}>
      {[1, 2, 3].map(n => (
        <span key={n} className={n <= value ? 'best' : 'text-line'}>
          {n <= value ? '★' : '☆'}
        </span>
      ))}
    </span>
  )
}

export function TheoryPage({ level, withStudio = true }: { level: TheoryLevel; withStudio?: boolean }) {
  const chapter = chapterFor(level)
  const total = level.questions.length
  // 首次渲染读一次草稿：刷新/切后台回来接着答，结算后清掉。
  const [progress] = useState(() => loadProgress())
  const location = useLocation()
  const fromRoom = new URLSearchParams(location.search).get('from') === 'room'
  const [finder] = useState(() => location.state?.fromFinder)
  const place = useContext(ChapterMemory)?.current
  const fromFinder = !fromRoom && place?.finder && place.levelId === level.id && place.key === finder
  const returnPath = fromFinder ? place.path : '/'
  const returnState = fromFinder ? { returnToFinder: finder } : undefined
  useStudyRefresh()
  const shieldAvailable = progress.members.includes('pitch')
  const builtin = !level.id.startsWith('custom-')
  const [pending] = useState(() => builtin ? pendingDraft(progress) : null)
  const restored = pending?.level.id === level.id ? pending.draft : null
  const [roundId, setRoundId] = useState(() => restored ? restored.roundId ?? newRoundId() : undefined)
  const [switching, setSwitching] = useState(false)
  const [draftFailed, setDraftFailed] = useState(false)
  const begin = useRef<HTMLButtonElement>(null)
  const keep = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (switching) keep.current?.focus()
  }, [switching])
  const [phase, setPhase] = useState<Phase>(restored ? 'quiz' : 'concept')
  // 本轮的连击与加成不受其他页面影响。课表和交付按钮则以当前存档为准。
  const current = phase === 'quiz' ? progress : loadProgress()
  const studio = studioOf(current)
  const booking = withStudio && studio.day === dayKey(new Date())
    ? studio.orders.find(item => item.levelId === level.id && !item.delivered) : undefined
  const lesson = booking && specialFor(studio, booking)
  const [orders, setOrders] = useState(restored?.orders)
  const [index, setIndex] = useState(restored?.index ?? 0)
  const [{ picks, answers, correct, combo, maxCombo, shieldedId }, setScore] = useState(() =>
    scorePicks(level, restored?.answers ?? {}, shieldAvailable && restored?.shieldUsed !== false),
  )
  const [resumed, setResumed] = useState(Boolean(restored))
  const [result, setResult] = useState<Result | null>(null)
  const [best, setBest] = useState<Stars>(() => bestStarsFor(level.id))
  const hintBudget = upgradeLevel(progress, 'instrument')
  const [hints, setHints] = useState<string[]>(() => restored?.hints?.slice(0, hintBudget) ?? [])
  const hintsLeft = hintBudget - hints.length

  const question = level.questions[index]
  const notation = useNotation(phase === 'quiz' ? question.image : undefined)
  const hidden = hiddenOptions(question, hints)
  const order = orders?.[index] ?? question.options.map((_, i) => i)
  const answered = Object.hasOwn(picks, question.id)
  const selected = answered ? picks[question.id] : null
  const firstMissing = level.questions.findIndex(q => !Object.hasOwn(picks, q.id))
  const following = nextLevel(level.id)
  const isRight = answered && selected === question.answer

  function start() {
    // 自编题可能用字母指代其它选项，保留作者顺序。
    if (builtin) {
      setOrders(shuffleOptions(level.questions))
      setRoundId(newRoundId())
      clearLevelDraft()
    }
    setSwitching(false)
    setDraftFailed(false)
    setPhase('quiz')
    setIndex(0)
    setScore(scorePicks(level, {}, shieldAvailable))
    setResumed(false)
    setResult(null)
    setHints([])
  }

  function stay() {
    setSwitching(false)
    begin.current?.focus()
  }

  function saveDraft(position: number, choices: typeof picks, shield: string | null, used = hints) {
    if (builtin) setDraftFailed(!saveLevelDraft({
      roundId, orders, levelId: level.id, answers: choices, index: position, shieldUsed: shield !== null, hints: used,
    }))
  }

  function choose(option: number) {
    if (!notation.ready || answered || hidden.includes(option)) return
    const nextPicks = { ...picks, [question.id]: option }
    const score = scorePicks(level, nextPicks, shieldAvailable)
    setScore(score)
    saveDraft(index, nextPicks, score.shieldedId)
  }

  function useHint() {
    if (!notation.ready || answered || hintsLeft <= 0 || hidden.length >= question.options.length - 1) return
    const used = [...hints, question.id]
    setHints(used)
    saveDraft(index, picks, shieldedId, used)
  }

  function finish() {
    // 不把残缺或重复的作答写入历史，否则会破坏整份备份。
    if (answers.length !== total || new Set(answers.map(a => a.questionId)).size !== total) return
    setResumed(false)
    const stars = starsForCorrect(correct, total)
    const points = creditedPoints(progress, pointsFor(correct, maxCombo), correct)
    const attempt: TheoryAttempt = {
      ...(roundId ? { roundId } : {}),
      levelId: level.id,
      correct,
      total,
      maxCombo,
      stars,
      points,
      finishedAt: new Date().toISOString(),
      answers,
    }
    const receipt = recordAttempt(attempt, level, withStudio ? allLevels() : undefined)
    if ((receipt.saved || receipt.duplicate) && builtin) clearLevelDraft()
    setBest(receipt.best)
    setResult({ stars, points, ...receipt })
    setPhase('result')
  }

  function next() {
    if (!answered) return
    if (firstMissing < 0) return finish()
    setIndex(firstMissing)
    saveDraft(firstMissing, picks, shieldedId)
  }

  useQuizKeys(phase === 'quiz', position => {
    const option = order[position]
    if (option !== undefined) choose(option)
  }, answered ? next : undefined)

  const phaseTitle = useRef<HTMLHeadingElement>(null)
  const nextLevelLink = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    const title = phaseTitle.current
    if (!title) return
    title.focus({ preventScroll: true })
    // 从上一题的长解析翻页后，让下一题的题干重新可见。
    if (title.getBoundingClientRect().top < 0) window.scrollTo(0, 0)
  }, [phase, index])

  if (phase === 'concept') {
    const { definition, image, points, example, pitfalls } = level.concept
    const playable = builtin || hasLessonScores(level)
    return (
      <section className="lesson-concept" data-chapter={chapter.id}>
        <header className="lesson-head">
          <Starlight />
          <div>
            <p className="lesson-caption"><LevelArt level={level} /><span>{level.chapter} · 第 {level.index} 关 · {level.knowledgePoint}</span></p>
            <h1 className="mt-1 text-display font-bold">{level.title}</h1>
            {booking && (
              <p className="mt-2 text-caption text-ink">
                {booking.student} · {lesson?.name ?? '普通课'} · 80% 可交付
                {lesson && (lesson.target === 100 ? ' · 全对' : ' · 达标') + '额外 +' + lesson.bonus + ' 点'}
              </p>
            )}
          </div>
          <div className="lesson-actions">
            {playable ? (
              <button ref={begin} type="button" onClick={() => pending ? setSwitching(true) : start()}
                aria-expanded={pending ? switching : undefined} className={PRIMARY}>
                <Glyph name="play" size={16} />开始 {total} 题
              </button>
            ) : (
              <Link to="/theory/import" className={PRIMARY + ' mt-4'}><Glyph name="book" size={16} />去修订谱例</Link>
            )}
            {builtin && (
              <DemoButton levelId={level.id} title={level.title} className="lesson-demo">
                <Glyph name="listen" size={18} />听示范
              </DemoButton>
            )}
          </div>
        </header>
        {!playable && <p className="score-issue mt-4" role="alert">
          这关有题图不在内置谱例中。请选图修订，或修正 CSV 后重新导入。
        </p>}
        {playable && switching && pending && (
          <section className="lesson-switch" aria-labelledby="draft-title" onKeyDown={event => {
            if (event.key === 'Escape') stay()
          }}>
            <div>
              <h2 id="draft-title">《{pending.level.title}》还没答完</h2>
              <p>开始新关会清除上一关的草稿。看概念卡和听示范可以保留草稿。</p>
            </div>
            <div>
              <button ref={keep} type="button" onClick={stay}>留在这里</button>
              <Link to={'/theory/' + pending.level.id}>继续上一关</Link>
              <button type="button" onClick={start}>换到本关</button>
            </div>
          </section>
        )}
        <div className="lesson-body">
          <div className="lesson-notes stationery">
            <p>{definition}</p>
            {points.length > 0 && (
              <>
                <h2><Treasure name="book" />记住这几点</h2>
                <ol>
                  {points.map((point, i) => (
                    <li key={i}><span aria-hidden="true">{i + 1}</span>{point}</li>
                  ))}
                </ol>
              </>
            )}
          </div>
          <div className="lesson-examples">
            {image && <NotationFigure image={image} />}
            {example && (
              <div className="lesson-example">
                <h2><Treasure name="pearl" />例子</h2>
                <p>{example}</p>
              </div>
            )}
            {pitfalls.length > 0 && (
              <div className="lesson-warning">
                <h2><Treasure name="bell" />容易错</h2>
                <ul>
                  {pitfalls.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
        <footer className="mt-4 flex items-center justify-between gap-3">
          <Link to={fromRoom ? '/theory/room' : returnPath} state={returnState} className={SECONDARY}>
            {fromRoom ? '回琴房' : fromFinder ? '返回查找' : '先回首页'}
          </Link>
          {best > 0 && (
            <p className="text-caption text-muted">历史最佳 <StarsRow value={best} size="text-body" /></p>
          )}
        </footer>
      </section>
    )
  }

  if (phase === 'quiz') {
    return (
      <section data-chapter={chapter.id} className="lesson-quiz rounded-card border border-line bg-card p-4 sm:p-6 lg:p-7">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-caption text-muted">
          <span className="quiz-count flex items-center gap-3">
            <LevelArt level={level} />
            <span className="text-body font-semibold text-blue">第 {index + 1} / {total} 题</span>
            <span className="hidden sm:inline">{level.title}</span>
          </span>
          <span className="flex items-center gap-3">
            <span aria-live="polite" className={combo > 1 ? 'streak' : undefined}>{combo > 1 ? `连击 ×${combo}` : '答对可以连击'}</span>
            <Link
              to={fromRoom ? '/theory/room' : returnPath} state={returnState}
              className="inline-flex min-h-11 items-center rounded-control px-2 text-caption text-muted hover:text-ink"
            >
              {fromRoom ? '回琴房' : fromFinder ? '返回查找' : '回首页'}
            </Link>
          </span>
        </div>
        <div className="lesson-track" aria-hidden="true">
          {level.questions.map((q, i) => {
            const state = !Object.hasOwn(picks, q.id) ? (index === i ? 'active' : undefined)
              : picks[q.id] === q.answer ? 'right' : 'wrong'
            return <span key={q.id} data-state={state} />
          })}
        </div>

        {draftFailed && <p className="draft-alert" role="alert">最新作答未存入草稿。请留在本页完成练习，刷新可能丢失进度。</p>}
        {resumed ? (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-control border border-blue/40 bg-primary/10 px-3 py-2">
            <span className="text-caption text-blue">已恢复上次未答完的作答</span>
            <button
              type="button"
              onClick={start}
              className="min-h-11 text-caption font-semibold text-blue underline"
            >
              重新开始
            </button>
          </div>
        ) : null}

        {/* PC 分栏：左边谱例大图（无图时只留题干），右边选项与反馈；窄屏按同样阅读顺序单栏。 */}
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="prompt-card">
            <h1 ref={phaseTitle} tabIndex={-1} className="text-heading font-semibold leading-snug lg:text-[24px]">
              {question.prompt}
            </h1>
            {question.image ? <NotationFigure image={question.image} load={notation} /> : <div className="prompt-illustration" aria-hidden="true" />}
          </div>

          <div className="grid content-start gap-3">
            {!answered && hintsLeft > 0 ? (
              <button
                type="button"
                disabled={!notation.ready}
                onClick={useHint}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-control border border-blue/40 bg-primary/10 px-4 text-caption text-blue"
              >
                排除一个错误选项（剩 {hintsLeft} 次）
              </button>
            ) : null}

            <div className="grid gap-2">
              {order.map((optionIndex, displayIndex) => {
                const option = question.options[optionIndex]
                if (hidden.includes(optionIndex)) return null
                const chosen = selected === optionIndex
                const correctOption = answered && optionIndex === question.answer
                const wrongChosen = answered && chosen && !correctOption
                const tone = correctOption
                  ? 'border-blue bg-primary/20 text-ink'
                  : wrongChosen
                    ? 'border-muted text-muted line-through'
                    : 'border-line bg-card-raised text-ink'
                return (
                  <button
                    key={option}
                    type="button"
                    disabled={answered || !notation.ready}
                    onClick={() => choose(optionIndex)}
                    aria-keyshortcuts={OPTION_KEYS[displayIndex]}
                    data-outcome={correctOption ? 'right' : wrongChosen ? 'wrong' : undefined}
                    className={`answer-option flex min-h-11 items-start gap-2 rounded-control border px-4 py-3 text-left text-body ${tone} disabled:cursor-default`}
                  >
                    <kbd className={`${KEYCAP} mt-0.5 shrink-0`}>{OPTION_KEYS[displayIndex]}</kbd>
                    <span className="min-w-0">{option}</span>
                    {correctOption && <Glyph name="check" />}
                    {wrongChosen && <Glyph name="cross" />}
                  </button>
                )
              })}
            </div>

            {answered ? (
              <div className="answer-detail" data-outcome={isRight ? 'right' : 'wrong'} role="status" aria-live="polite">
                <p className="text-body font-semibold">
                  {isRight ? '答对了' : '答错了'}
                </p>
                {!isRight && <p className="mt-1 text-body">正确答案：{question.options[question.answer]}</p>}
                <p className="mt-1 text-body leading-relaxed text-muted">{question.explanation}</p>
                {!isRight && shieldedId === question.id ? (
                  <p className="mt-1 text-caption text-blue">音准担当帮你保住了连击。</p>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              onClick={next}
              disabled={!answered}
              aria-keyshortcuts="Enter"
              className={`${PRIMARY} w-full disabled:opacity-40`}
            >
              {answers.length + (answered ? 0 : 1) === total ? '看结果' : '下一题'}
            </button>

            <p className="hidden text-center text-caption text-muted md:block">
              <kbd className={KEYCAP}>A</kbd>–<kbd className={KEYCAP}>D</kbd> 选答案，
              <kbd className={KEYCAP}>Enter</kbd> 下一题／看结果
            </p>
          </div>
        </div>
      </section>
    )
  }

  const readyToDeliver = result?.saved && booking && orderReady(current, booking)
  // 保留进入关卡时的返回路径。交卷时才匹配上的订单有独立的交付入口。
  const roomOrigin = fromRoom || Boolean(booking && progress.studio?.orders.some(order =>
    order.id === booking.id && order.levelId === level.id && !order.delivered))
  return (
    <section data-chapter={chapter.id} className="lesson-result mx-auto w-full max-w-[600px] rounded-card border border-line bg-card p-5 text-center sm:p-6">
      <header className="result-banner">
        <Starlight />
        <p>{level.title}</p>
        <StarsRow value={result?.stars ?? 0} />
        <h1 ref={phaseTitle} tabIndex={-1}>
          {result?.stars === 3 ? '全对，漂亮' : result?.stars ? '过了，还能更好' : '再来一次'}
        </h1>
      </header>

      <dl className="mt-5 grid grid-cols-2 gap-3 text-left">
        <div className="rounded-control border border-line bg-card-raised p-3">
          <dt className="text-caption text-muted">正确</dt>
          <dd className="mt-1 text-heading font-semibold">
            {correct} / {total}
          </dd>
        </div>
        <div className="rounded-control border border-line bg-card-raised p-3">
          <dt className="text-caption text-muted">最高连击</dt>
          <dd className="mt-1 text-heading font-semibold">{maxCombo}</dd>
        </div>
        <div className="rounded-control border border-line bg-card-raised p-3">
          <dt className="text-caption text-muted">练习点</dt>
          <dd className="mt-1 text-heading font-semibold text-blue">{result?.saved ? `+${result.points}` : result?.duplicate ? '已结算' : '未入账'}</dd>
        </div>
        <div className="rounded-control border border-line bg-card-raised p-3">
          <dt className="text-caption text-muted">历史最佳</dt>
          <dd className="mt-1">
            <StarsRow value={result?.best ?? best} size="text-body" />
          </dd>
        </div>
      </dl>

      {result?.duplicate ? (
        <p role="status" className="mt-3 text-body">这轮练习已经结算。本页展示你的作答，记录以第一次提交为准，不再加练习点。</p>
      ) : !result?.saved && (
        <p role="alert" className="mt-3 text-body">{result?.changed
          ? '题库已更新或无法读取，本次成绩未保存。请返回知识点列表查看最新关卡。'
          : '本次成绩未保存。请检查浏览器存储权限或可用空间后再试。'}</p>
      )}
      {result && !result.saved && !result.changed && !result.duplicate && (
        <button type="button" onClick={finish} className={PRIMARY + ' mt-3 w-full'}>重新保存成绩</button>
      )}
      {result?.saved && upgradeLevel(progress, 'room') + (progress.members.includes('rhythm') ? correct : 0) > 0 ? (
        <p className="mt-2 text-center text-caption text-muted">
          含琴房 +{upgradeLevel(progress, 'room')}
          {progress.members.includes('rhythm') ? ` · 节奏担当 +${correct}` : ''}
        </p>
      ) : null}

      {progress.members.includes('theory') ? (
        <div className="mt-4 rounded-control border border-blue/40 bg-primary/10 p-3 text-left">
          <p className="text-caption font-semibold text-blue">理论担当提醒</p>
          <p className="mt-1 text-body text-muted">
            {level.concept.pitfalls[0] ?? level.knowledgePoint}
          </p>
        </div>
      ) : null}

      {readyToDeliver && (
        <Link to="/theory/room" className={PRIMARY + ' mt-5 w-full'}>
          回琴房交付 · {booking?.student}<Glyph name="next" size={16} />
        </Link>
      )}
      {(fromRoom || booking) && !readyToDeliver && result?.saved && (
        <p className="mt-4 text-caption text-muted">
          {studio.day === dayKey(new Date()) && booking ? '整关达到 80% 就能交付，试试再练一次吧。' : '回琴房查看今天的课表。'}
        </p>
      )}
      {result?.saved && answers.some(answer => !answer.correct) ? (
        <Link
          to="/theory/review"
          className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-control border border-blue/50 bg-primary/10 px-4 text-body font-semibold text-blue"
        >
          错题已记录，去错题本
        </Link>
      ) : null}

      {result?.correctedTriad && (
        <FerryLetter
          from={roomOrigin ? 'room' : 'lesson'}
          onSkip={() => {
            setResult({ ...result, correctedTriad: false })
            nextLevelLink.current?.focus()
          }}
        />
      )}
      {following ? (
        <Link ref={nextLevelLink} to={`/theory/${encodeURIComponent(following.id)}`} className={`${readyToDeliver ? SECONDARY : PRIMARY} mt-6 w-full`}>
          <Icon name="arrow" size={16} />
          下一关 · {following.title}
        </Link>
      ) : null}
      <div className="result-actions">
        <button
          type="button"
          onClick={start}
          className={`inline-flex min-h-11 w-full items-center justify-center rounded-control px-4 text-body font-semibold ${
            following ? 'border border-line text-muted hover:text-ink' : 'bg-primary text-white'
          }`}
        >
          再练一次
        </button>
        <Link to={fromRoom && !readyToDeliver ? '/theory/room' : returnPath} state={returnState} className={SECONDARY}>
          {fromRoom && !readyToDeliver ? '回琴房' : fromFinder ? '返回查找' : '回首页'}
        </Link>
      </div>
    </section>
  )
}
