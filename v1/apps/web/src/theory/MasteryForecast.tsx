import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { hasLessonScores } from './scoreCatalog'
import { LevelArt, Treasure } from './AtlasArt'
import { Glyph } from './TheoryLayout'
import { forecastMastery, type LevelReport } from './report'
import { hasMastered, MASTERED_PERCENT, type Mastery } from './review'

function Comparison({ label, value }: { label: string; value: Mastery }) {
  return (
    <div className="forecast-comparison">
      <span>{label}</span>
      <span>答对 {value.correct}/{value.answered} 题</span>
      <b>{value.percent}%</b>
      <div className="forecast-track" aria-hidden="true">
        <span style={{ width: value.percent + '%' }} />
        <i style={{ left: MASTERED_PERCENT + '%' }} />
      </div>
    </div>
  )
}

function NextRound({ item }: { item: LevelReport }) {
  const { level, mastery } = item
  const size = level.questions.length
  const [hits, setHits] = useState(size)
  const { after, required } = forecastMastery(mastery, size, hits)
  const target = required > size ? '这一轮全对也未到掌握线，可以分几次练。'
    : required === 0 ? '无论本轮答对几题，累计掌握度都能达标。'
      : '下一轮至少答对 ' + required + ' 题，累计掌握度就能达标。'

  return (
    <>
      <div className="forecast-chart" aria-live="polite" aria-atomic="true">
        <div className="forecast-goal">
          <span>掌握线 {MASTERED_PERCENT}%</span>
          <span data-pass={hasMastered(after)}>{hasMastered(after) ? '试算达标' : '试算未达标'}</span>
        </div>
        <Comparison label="当前" value={mastery} />
        <Comparison label="试算后" value={after} />
      </div>
      <div className="forecast-edit">
        <label htmlFor="forecast-count">假如下轮答对 <strong>{hits}</strong> / {size} 题</label>
        <div>
          <button type="button" aria-label="少答对一题" disabled={hits === 0} onClick={() => setHits(hits - 1)}>−</button>
          <input type="range" id="forecast-count" min={0} max={size} step={1} value={hits}
            aria-valuetext={`答对 ${hits} 题，共 ${size} 题`}
            style={{ '--position': hits * 100 / size + '%' } as CSSProperties}
            onChange={event => setHits(event.currentTarget.valueAsNumber)} />
          <button type="button" aria-label="多答对一题" disabled={hits === size} onClick={() => setHits(hits + 1)}>+</button>
        </div>
        <p>{target}</p>
      </div>
      <p className="forecast-note">按本关累计答对数和作答数计算。含单题复习，模考单独计分。试算不保存。</p>
      {hasLessonScores(level)
        ? <Link className="forecast-practice" to={`/theory/${encodeURIComponent(level.id)}`}>
          去练这一关 <Glyph name="next" size={17} />
        </Link>
        : <Link className="forecast-practice" to="/theory/import">去修订谱例 <Glyph name="next" size={17} /></Link>}
    </>
  )
}

function ForecastDialog({ initial, lessons, onClose }: {
  initial: LevelReport; lessons: LevelReport[]; onClose: () => void
}) {
  const modal = useRef<HTMLDialogElement>(null)
  const [id, setId] = useState(initial.level.id)
  const practised = lessons.filter(item => item.mastery.answered > 0)
  const item = practised.find(item => item.level.id === id) ?? initial
  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog className="forecast-dialog" ref={modal} aria-labelledby="forecast-title" onCancel={event => {
      event.preventDefault()
      onClose()
    }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className="forecast-paper">
        <header>
          <h2 id="forecast-title"><Treasure name="compass" />掌握度试算</h2>
          <button type="button" onClick={onClose} aria-label="关闭试算"><Glyph name="cross" size={22} /></button>
        </header>
        <div className="forecast-lesson">
          <LevelArt level={item.level} />
          <select value={item.level.id} aria-label="选择已练关卡" onChange={event => setId(event.target.value)}>
            {practised.map(({ level }) => (
              <option key={level.id} value={level.id}>
                {level.id.startsWith('custom-') ? '自编' : level.knowledgePoint.slice(0, 4)} · {level.title}
              </option>
            ))}
          </select>
          <Glyph name="up" size={18} />
        </div>
        <NextRound key={item.level.id + '/' + item.level.questions.length} item={item} />
      </div>
    </dialog>
  )
}

export function MasteryForecast({ initial, lessons }: { initial: LevelReport; lessons: LevelReport[] }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const restore = useRef(false)
  useLayoutEffect(() => {
    if (!open && restore.current) {
      button.current?.focus({ preventScroll: true })
      restore.current = false
    }
  }, [open])
  function close() {
    restore.current = true
    setOpen(false)
  }
  return (
    <>
      <button ref={button} type="button" className="forecast-launch" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Glyph name="target" size={17} />掌握度试算
      </button>
      {open && <ForecastDialog initial={initial} lessons={lessons} onClose={close} />}
    </>
  )
}
