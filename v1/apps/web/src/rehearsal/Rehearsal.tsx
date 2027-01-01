import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useListening } from '../listen/useListening'
import { Glyph } from '../theory/TheoryLayout'
import { Mark, Musician } from '../theory/StudioArt'
import { loadProgress } from '../theory/storage'
import { dayKey } from '../theory/calendar'
import {
  CARDS, SETS, checkBar, choose, clearBeat, clip, complete, description, duet, feedback,
  place, position, result, showClue, slotFor, startBar, tiles, width,
  type Bar, type Card, type Draft,
} from './score'
import { RhythmInk } from './RhythmInk'
import './rehearsal.css'

type RecordBar = { task: Bar; answer: Draft }
type Source = 'a' | 'b' | 'both'

function Teacher({ partner, title, instructions }: { partner?: string; title: string; instructions: string }) {
  return (
    <header className="rhythm-coach">
      <div className="rhythm-portrait"><Musician index={1} /></div>
      <div>
        <p className="rhythm-overline">小满的节奏排练{partner && <span>搭档 · {partner}</span>}</p>
        <h1 tabIndex={-1}>{title}</h1>
        <p className="rhythm-request">{instructions}</p>
      </div>
    </header>
  )
}

function BarLine({ task, draft, select, playing }: {
  task: Bar; draft: Draft; select: (place: number) => void; playing: number
}) {
  const length = width(task)
  const [top, bottom] = task.meter.split('/')
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const mistake = draft.difference
  useEffect(() => {
    if (mistake) refs.current[mistake.index]?.focus()
  }, [mistake])
  return (
    <div className="rhythm-bar" role="group" aria-label={task.meter + ' 拍节奏谱'}>
      <div className="rhythm-meter" aria-hidden="true"><b>{top}</b><b>{bottom}</b></div>
      {draft.line.map((id, i) => {
        const here = i === draft.index && !draft.done
        const selected = draft.difference?.index === i
        const editable = task.blanks.includes(i) && !draft.done
        const label = position(task, i)
        const active = Math.floor(playing / length) === i
        const ink = (
          <>
            <span className="rhythm-division">
              {id ? <RhythmInk id={id} /> : <span className="rhythm-blank" aria-hidden="true">＋</span>}
            </span>
            <span className="rhythm-pips" aria-hidden="true">
              {Array.from({ length }, (_, j) => <i key={j} data-active={playing === i * length + j} />)}
            </span>
            <span className="rhythm-location">{label}{selected && <Glyph name="alert" size={13} />}</span>
          </>
        )
        return editable ? (
          <button key={i} type="button" className="rhythm-cell" ref={el => { refs.current[i] = el }}
            aria-label={label + (id ? '，' + description(id) : '，待补') + (selected ? '，这里要调整' : '')}
            aria-pressed={here} data-wrong={selected} data-playing={active}
            onClick={() => select(i)} onKeyDown={event => {
              const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
              if (!direction) return
              event.preventDefault()
              const list = task.blanks
              const next = list[(list.indexOf(i) + list.length + direction) % list.length]
              select(next)
              refs.current[next]?.focus()
            }}>
            {ink}
          </button>
        ) : (
          <span key={i} className="rhythm-cell" data-playing={active} role="img"
            aria-label={label + '，' + description(id!) + (draft.done ? '' : '，已写好')}>
            {ink}
          </span>
        )
      })}
      <i className="rhythm-end" aria-hidden="true" />
    </div>
  )
}

function PlayIcon({ active }: { active: boolean }) {
  return active ? <i className="rhythm-stop" aria-hidden="true" /> : <Glyph name="play" size={13} />
}

function Rehearse({ task, partner, byEar, last, onNext }: {
  task: Bar; partner?: string; byEar: boolean; last: boolean; onNext: (answer: Draft) => void
}) {
  const [draft, setDraft] = useState(() => startBar(task))
  const [slow, setSlow] = useState(false)
  const [tick, setTick] = useState(byEar)
  const { play, stop, playing, error } = useListening()
  const { line, done, difference, index, clue } = draft
  const model = clip(task, task.score, tick)
  const mine = complete(line) ? clip(task, line, tick) : null
  const frame = playing?.frame
  const ownTrack = playing?.mode === 'b' || frame?.clip === 1
  const active = frame ? slotFor(ownTrack && mine ? mine : model, frame.step) : -1
  const reveal = !byEar || done || clue
  const coach = reveal ? task.request : tick
    ? '听示范。高音是拍点，只把低鼓声填进谱里。需要文字就点「看提示」。'
    : '听示范，按鼓声补好空白处。可以开拍点，或点「看提示」读文字要求。'
  const compound = width(task) === 3
  const controls = [
    ['a', '听示范'], ['b', '听我的'], ['both', '对照听'],
  ] as const

  function listen(source: Source) {
    if (playing?.mode === source) { stop(); return }
    if (source === 'a') void play(source, [model], slow)
    else if (mine) void play(source, source === 'both' ? [model, mine] : [mine], slow)
  }

  function edit(next: Draft) {
    stop()
    setDraft(next)
  }

  function submit() {
    stop()
    if (done) onNext(draft)
    else setDraft(checkBar(task, draft))
  }

  function card(id: Card) {
    const chosen = id === line[index]
    return (
      <button type="button" key={id} aria-pressed={chosen} onClick={() => edit(place(task, draft, id))}
        aria-label={CARDS[id].name + '，' + description(id)}>
        <RhythmInk id={id} />
        <span>{CARDS[id].name}</span>
      </button>
    )
  }

  return (
    <div className="rhythm-stage">
      <Teacher partner={partner} title={task.title} instructions={coach} />
      <div className="rhythm-desk">
        <section className="rhythm-page" aria-label="排练谱">
          <div className="rhythm-caption">
            <span>{compound ? '三格一组' : '两格一拍'} · 每格一个八分音符</span>
            <b className="rhythm-source">{playing ? playing.waiting ? '准备中' : ownTrack ? '我的排法' : '小满示范' : '鼓谱'}</b>
          </div>
          <BarLine task={task} draft={draft} select={i => setDraft(choose(task, draft, i))} playing={active} />
        </section>
        <div className="rhythm-listen">
          {controls.map(([mode, label]) => (
            <button key={mode} type="button" onClick={() => listen(mode)}
              disabled={mode !== 'a' && !mine} aria-pressed={playing?.mode === mode}
              title={mode === 'both' ? '先听小满示范，再听我的排法' : label}>
              <PlayIcon active={playing?.mode === mode} />{label}
            </button>
          ))}
        </div>
        <div className="rhythm-options">
          <button type="button" aria-pressed={slow} onClick={() => { stop(); setSlow(!slow) }}>
            <Glyph name="clock" size={16} />慢放<span aria-hidden="true">{slow ? '开' : '关'}</span>
          </button>
          <button type="button" aria-pressed={tick} onClick={() => { stop(); setTick(!tick) }}
            title={compound ? '每三格加一声轻响' : '每拍加一声轻响'}>
            <Mark name="drum" size={17} />拍点<span aria-hidden="true">{tick ? '开' : '关'}</span>
          </button>
          {!done && <button type="button" aria-disabled={clue} onClick={() => setDraft(showClue(draft))}>
            <Glyph name="idea" size={16} />{clue ? '已提示' : '看提示'}
          </button>}
        </div>
        {error && <p role="alert" className="rhythm-alert">{error}</p>}
        <div className="rhythm-guide" data-outcome={done ? 'right' : difference ? 'wrong' : 'draft'}>
          <div role="status" aria-atomic="true">
            {done && <strong><Glyph name="check" size={18} />排对了</strong>}
            {feedback(task, draft)}
            {clue && !done && <p>{position(task, index)}用{description(task.score[index])}。</p>}
          </div>
          {!done && <button type="button" aria-disabled={!line[index]} onClick={() => { if (line[index]) edit(clearBeat(task, draft)) }}>
            <Mark name="reset" size={15} />撤下这张
          </button>}
        </div>
        {!done && (
          <div className="rhythm-tray" role="group" aria-label={'为' + position(task, index) + '选择节奏卡'}>
            {tiles(task).map(card)}
          </div>
        )}
        <button type="button" className="rhythm-submit" disabled={!mine || Boolean(difference)} onClick={submit}>
          {done ? last ? '排练回顾' : '下一小节' : '核对节奏'} <Glyph name={done ? 'next' : 'check'} size={19} />
        </button>
      </div>
    </div>
  )
}

function Recap({ records, partner, byEar, repeat }: {
  records: RecordBar[]; partner?: string; byEar: boolean; repeat: (alternate: boolean) => void
}) {
  const { play, stop, playing, error } = useListening()
  const [active, setActive] = useState(-1)
  const current = playing ? active < 0 ? playing.frame?.clip : active : undefined
  function replay(index: number) {
    if (playing && active === index) { stop(); return }
    setActive(index)
    const chosen = index < 0 ? records : [records[index]]
    void play('a', chosen.map(({ task }) => clip(task, task.score, false)), false)
  }
  return (
    <div className="rhythm-stage rhythm-recap">
      <Teacher partner={partner} title="排练回顾" instructions="三小节都排好了。连起来听一遍，留意最后一小节怎样分成两组。" />
      <div className="rhythm-desk">
        <ol className="rhythm-page">
          {records.map(({ task, answer }, i) => (
            <li key={task.meter} data-current={current === i}>
              <div>
                <span><b>{task.meter}</b><small>{result(answer)}</small></span>
                <p>{task.takeaway}</p>
              </div>
              <button type="button" aria-label={'回听 ' + task.meter} aria-pressed={Boolean(playing && active === i)}
                onClick={() => replay(i)}><PlayIcon active={Boolean(playing && active === i)} />回听</button>
            </li>
          ))}
        </ol>
        {error && <p role="alert" className="rhythm-alert">{error}</p>}
        <button type="button" className="rhythm-submit" aria-pressed={Boolean(playing && active === -1)} onClick={() => replay(-1)}>
          <PlayIcon active={Boolean(playing && active === -1)} />三段连听
        </button>
        <div className="rhythm-again">
          <button type="button" onClick={() => repeat(false)}><Mark name="reset" size={16} />重排这组</button>
          <button type="button" onClick={() => repeat(true)}>{byEar ? '换谱跟练' : '换谱听写'}<Glyph name="next" size={17} /></button>
        </div>
        <Link to="/theory/theory-rhythm-03" className="rhythm-class">回看 B-03 拍子分组 <Glyph name="next" size={14} /></Link>
      </div>
    </div>
  )
}

export default function Rehearsal() {
  const [partner] = useState(() => duet(loadProgress().studio, dayKey(new Date())))
  const fromListen = useLocation().state?.from === 'listen'
  const [byEar, setByEar] = useState<boolean>(fromListen)
  const [records, setRecords] = useState<RecordBar[]>([])
  const group = SETS[byEar ? 1 : 0]
  const index = records.length
  const task = group[index]
  const shell = useRef<HTMLDivElement>(null)
  useEffect(() => {
    shell.current?.querySelector('h1')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [index])
  return (
    <main className="sea atlas rhythm-room">
      <div className="rhythm-shell" ref={shell}>
        <nav aria-label="节奏排练导航">
          <Link to={fromListen ? '/theory/room/listen' : '/theory/room'}>
            <Mark name="back" size={18} />{fromListen ? '返回听辨' : '返回琴房'}
          </Link>
          <span>
            {group.map((_, i) => <i key={i} data-phase={i < index ? 'done' : i === index ? 'here' : undefined} />)}
            {task ? '第 ' + (index + 1) + ' / 3 小节' : '排练完成'}
          </span>
        </nav>
        {task ? (
          <Rehearse key={index} task={task} partner={partner} byEar={byEar} last={index === group.length - 1}
            onNext={answer => setRecords([...records, { task, answer }])} />
        ) : (
          <Recap records={records} partner={partner} byEar={byEar} repeat={alternate => {
            if (alternate) setByEar(!byEar)
            setRecords([])
          }} />
        )}
        <p className="rhythm-foot">不录音 · 不计入成绩或琴房交付</p>
      </div>
    </main>
  )
}
