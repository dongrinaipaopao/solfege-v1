import { useEffect, useRef } from 'react'
import { Glyph } from '../theory/TheoryLayout'
import { Musician } from '../theory/StudioArt'
import { CARDS, description, position, tiles, width, type Bar, type Card, type Draft } from './score'
import { barLabel } from './relay'
import { RhythmInk } from './RhythmInk'

export function Teacher({ partner, title, instructions, series = '小满的节奏排练' }: { series?: string; partner?: string; title: string; instructions: string }) {
  return (
    <header className="rhythm-coach">
      <div className="rhythm-portrait"><Musician index={1} /></div>
      <div>
        <p className="rhythm-overline">{series}{partner && <span>搭档 · {partner}</span>}</p>
        <h1 tabIndex={-1}>{title}</h1>
        <p className="rhythm-request">{instructions}</p>
      </div>
    </header>
  )
}

export function BarLine({ task, draft, select, playing, relay = false }: {
  task: Bar; draft: Draft; select: (place: number) => void; playing: number; relay?: boolean
}) {
  const length = width(task)
  const count = relay ? task.score.length / 2 : task.score.length
  const [top, bottom] = task.meter.split('/')
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const mistake = draft.difference
  useEffect(() => {
    if (mistake) refs.current[mistake.index]?.focus()
  }, [mistake])
  return (relay ? [0, 1] : [0]).map(row => (
    <div key={row} className="rhythm-bar" role="group"
      aria-label={relay ? '第 ' + (row + 1) + ' 小节' : task.meter + ' 拍节奏谱'}>
      {relay ? <span className="relay-index" aria-hidden="true">0{row + 1}</span>
        : <div className="rhythm-meter" aria-hidden="true"><b>{top}</b><b>{bottom}</b></div>}
      {draft.line.slice(row * count, (row + 1) * count).map((id, local) => {
        const i = row * count + local
        const here = i === draft.index && !draft.done
        const selected = draft.difference?.index === i
        const editable = task.blanks.includes(i) && !draft.done
        const lineLabel = position(task, local)
        const label = relay ? barLabel(task, i) : lineLabel
        const active = Math.floor(playing / length) === i
        const ink = (
          <>
            <span className="rhythm-division">
              {id ? <RhythmInk id={id} /> : <span className="rhythm-blank" aria-hidden="true">＋</span>}
            </span>
            <span className="rhythm-pips" aria-hidden="true">
              {Array.from({ length }, (_, j) => <i key={j} data-active={playing === i * length + j} />)}
            </span>
            <span className="rhythm-location">{lineLabel}{selected && <Glyph name="alert" size={13} />}</span>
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
  ))
}

export function PlayIcon({ active }: { active: boolean }) {
  return active ? <i className="rhythm-stop" aria-hidden="true" /> : <Glyph name="play" size={13} />
}

export function Tray({ task, draft, pick, relay = false }: {
  task: Bar; draft: Draft; pick: (id: Card) => void; relay?: boolean
}) {
  const label = relay ? barLabel(task, draft.index) : position(task, draft.index)
  function card(id: Card) {
    const chosen = id === draft.line[draft.index]
    return (
      <button type="button" key={id} aria-pressed={chosen} onClick={() => pick(id)}
        aria-label={CARDS[id].name + '，' + description(id)}>
        <RhythmInk id={id} />
        <span>{CARDS[id].name}</span>
      </button>
    )
  }

  return (
    <div className="rhythm-tray" role="group" aria-label={'为' + label + '选择节奏卡'}>
      {tiles(task).map(card)}
    </div>
  )
}
