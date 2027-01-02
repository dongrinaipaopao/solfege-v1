import { useLayoutEffect, useRef, useState } from 'react'
import { useListening } from '../listen/useListening'
import { Mark } from '../theory/StudioArt'
import { Glyph } from '../theory/TheoryLayout'
import { BarLine, PlayIcon, Teacher, Tray } from './RehearsalParts'
import {
  checkBar, choose, clearBeat, complete, place, result, showClue, startBar, width, type Bar, type Card, type Draft,
} from './score'
import { METERS, hintFor, perBar, relayClip, relayFeedback, revision, type Meter } from './relay'

type Author = {
  draft?: Draft
  change: (draft: Draft) => void
  setMeter: (meter: Meter) => void
  handover: (task: Bar) => void
  invite: (task: Bar) => void
  solo: () => void
}
type Solver = { from: 'phone' | 'code' | 'solo'; again: () => void; swap: () => void }
type Board = { task: Bar } & ({ author: Author; solver?: never } | { solver: Solver; author?: never })
type Mode = 'a' | 'b' | 'both' | 'step'

function Seal({ task, active, phone }: { task: Bar; active: number; phone: boolean }) {
  const count = perBar(task.meter)
  const length = width(task)
  return (
    <div className="rhythm-page relay-seal">
      <div className="relay-stamp"><Mark name="drum" size={37} /></div>
      <strong>{phone ? '请把手机交给同学' : '鼓点已封好'}</strong>
      <p>{task.meter} 拍 · 两小节 · 每小节{length === 3 ? '两组' : count === 2 ? '两拍' : '三拍'}</p>
      <div className="relay-count" aria-hidden="true">
        {[0, 1].map(row => (
          <div key={row}>
            {Array.from({ length: count }, (_, cell) => (
              <span key={cell}>
                {Array.from({ length }, (_, i) => {
                  const index = (row * count + cell) * length + i
                  return <i key={i} data-now={active === index} data-past={active > index} />
                })}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function RelayBoard({ task, author, solver }: Board) {
  const { play, stop, playing, error, clearError } = useListening()
  const [answer, setAnswer] = useState(() => startBar(task))
  const [first, setFirst] = useState<Card[] | null>(null)
  const [heard, setHeard] = useState(false)
  const [slow, setSlow] = useState(false)
  const [tick, setTick] = useState(Boolean(solver))
  const [showText, setShowText] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const draft = author ? author.draft ?? startBar(task) : answer
  const { done, difference, line, index } = draft
  const sealed = Boolean(solver && !heard && !draft.clue)
  const ready = complete(line) ? line : null
  const own = playing?.mode === 'b' || playing?.frame?.clip === 1
  const original = done ? first : null
  const printed = original && own ? { ...draft, line: original } : draft
  const sourceLabel = original ? '我的第一稿' : '我的鼓点'
  const status = done ? '完成谱' : (line.filter(Boolean).length + ' / ' + line.length + ' 张')
  const clipLabel = playing?.waiting ? '准备中' : own ? sourceLabel : '原题'
  const compare = !sealed && (!done || first !== null)
  const measure = difference && difference.index >= perBar(task.meter) ? 1 : 0
  const offset = playing?.mode === 'step' ? measure * perBar(task.meter) * width(task) : 0
  const current = playing?.frame ? playing.frame.step + offset : -1
  const title = author ? '拼两小节' : done ? '接住啦！' : sealed ? '先听，再还原' : '拼回原来的鼓点'
  const instructions = author ? '选拍号，点卡片填谱。排好后传给同学，或请小满出题。'
    : original ? '现在听听原题和你的第一稿。哪一拍听起来不一样？'
    : done ? '再听一遍，试着跟鼓声一起拍手。'
    : tick ? '高音是拍点，只记低鼓声。可以慢放，或用文字提示。' : '跟着光点数拍。听不清拍头时，可以打开拍点。'

  useLayoutEffect(() => {
    if (!sealed && !author) {
      stage.current?.querySelector<HTMLElement>(done ? 'h1' : '.rhythm-cell')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [sealed, done, author])

  function edit(next: Draft) {
    stop()
    clearError()
    if (author) author.change(next)
    else setAnswer(next)
  }

  function submit() {
    if (!ready || difference || done) return
    const next = checkBar(task, draft)
    if (!first && next.difference) setFirst(ready)
    edit(next)
  }

  function listen(mode: Mode) {
    if (playing?.mode === mode) { stop(); return }
    const bar = mode === 'step' ? measure : undefined
    const source = relayClip(task, task.score, tick, bar)
    if (mode === 'a') void play(mode, [source], slow, () => setHeard(true))
    else if (ready) {
      const mine = relayClip(task, original ?? ready, tick, bar)
      void play(mode, mode === 'b' ? [mine] : [source, mine], slow)
    }
  }

  function control(mode: Mode, label: string) {
    const active = playing?.mode === mode
    const order = original ? '先听原题，再听第一稿' : '先听原题，再听我的鼓点'
    return (
      <button type="button" disabled={mode !== 'a' && !ready} aria-pressed={active} onClick={() => listen(mode)}
        title={mode === 'both' ? order : label}>
        <PlayIcon active={active} />{label}
      </button>
    )
  }

  return (
    <div className="rhythm-stage" ref={stage}>
      <Teacher series={'听鼓接力 · ' + (author ? '我出题' : solver.from === 'solo' ? '小满出题' : '同学出题')}
        title={title} instructions={instructions} />
      <div className="rhythm-desk">
        {author && (
          <div className="relay-meter">
            <div role="group" aria-label="选择拍号">
              {METERS.map(m => (
                <button key={m} type="button" aria-pressed={m === task.meter}
                  onClick={() => { stop(); clearError(); author.setMeter(m) }}>{m}</button>
              ))}
            </div>
            <button type="button" onClick={author.solo}><Mark name="sparkle" size={16} />小满出题</button>
          </div>
        )}
        {sealed ? <Seal task={task} active={current} phone={solver?.from === 'phone'} /> : (
          <section className="rhythm-page relay-score" aria-label="两小节鼓谱">
            <div className="rhythm-caption">
              <span><b>{task.meter}</b> 拍 · {width(task) === 3 ? '三格一组' : '两格一拍'}</span>
              <b className="rhythm-source">{playing ? clipLabel : status}</b>
            </div>
            <BarLine task={task} draft={printed} relay select={i => edit(choose(task, draft, i))} playing={current} />
          </section>
        )}
        {solver && (
          <div className={'rhythm-listen' + (compare ? '' : ' relay-start')}>
            {control('a', sealed ? '听题' : done && !first ? '完整回听' : '听原题')}
            {compare && control('b', original ? '听首稿' : '听我的')}
            {compare && control('both', '对照听')}
          </div>
        )}
        <div className="rhythm-options">
          {author && control('b', '试听')}
          <button type="button" aria-pressed={slow} onClick={() => { stop(); setSlow(!slow) }}>
            <Glyph name="clock" size={16} />慢放<span aria-hidden="true">{slow ? '开' : '关'}</span>
          </button>
          <button type="button" aria-pressed={tick} onClick={() => { stop(); setTick(!tick) }}>
            <Mark name="drum" size={17} />拍点<span aria-hidden="true">{tick ? '开' : '关'}</span>
          </button>
          {solver && !done && (
            <button type="button" aria-pressed={showText} onClick={() => {
              if (!showText) edit(showClue(draft))
              setShowText(!showText)
            }}>
              <Glyph name="idea" size={16} />文字提示
            </button>
          )}
        </div>
        {error && <p className="rhythm-alert" role="alert">声音暂时中断，请再播一次。{solver && !done && !showText && '也可以打开文字提示。'}</p>}
        {!sealed && <>
          <div className="rhythm-guide" data-outcome={done ? 'right' : difference ? 'wrong' : 'draft'}>
            <div role="status" aria-atomic="true">
              {done && <strong><Glyph name="check" size={18} />{result(draft)}</strong>}
              {original ? revision(task, original)
                : author && ready ? '可以试听或交给同学了。' : relayFeedback(task, draft)}
              {showText && !done && <p>{hintFor(task, index)}</p>}
            </div>
            {!done && (difference ? control('step', '对照这小节') : (
              <button type="button" aria-disabled={!line[index]} onClick={() => { if (line[index]) edit(clearBeat(task, draft)) }}>
                <Mark name="reset" size={15} />撤下这张
              </button>
            ))}
          </div>
          {!done && <Tray task={task} draft={draft} relay pick={id => edit(place(task, draft, id))} />}
          {author ? (
            <div className="relay-actions">
              <button type="button" disabled={!ready} onClick={() => ready && author.invite({ ...task, score: ready })}>
                <Mark name="ticket" size={17} />分享题码
              </button>
              <button type="button" className="rhythm-submit" disabled={!ready}
                onClick={() => ready && author.handover({ ...task, score: ready })}>
                传给同学 <Glyph name="next" size={17} />
              </button>
            </div>
          ) : done ? (
            <div className="relay-actions">
              <button type="button" onClick={solver.again}><Mark name="reset" size={16} />再听一题</button>
              <button type="button" className="rhythm-submit" onClick={solver.swap}>
                换我出题 <Glyph name="next" size={17} />
              </button>
            </div>
          ) : (
            <button type="button" className="rhythm-submit" disabled={!ready || Boolean(difference)}
              onClick={submit}>核对鼓点 <Glyph name="check" size={18} /></button>
          )}
        </>}
      </div>
    </div>
  )
}
