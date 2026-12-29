import type { Clip, Pair } from './examples'
import { midi } from './timeline'

const black = (note: number) => [1, 3, 6, 8, 10].includes(note % 12)

/** A、B 共用相同音域。以白键为网格，黑键的中心始终在两枚白键交界处。 */
function Keyboard({ pair, clip, index }: { pair: Pair; clip: Clip; index: number }) {
  const notes = pair.clips.flatMap(item =>
    [...item.steps.flatMap(step => step.notes), ...(item.support ?? [])]).map(midi)
  const low = Math.min(...notes)
  const high = Math.max(...notes)
  let left = low - Number(black(low))
  let right = high + Number(black(high))
  for (let i = 0; i < 12 - (high - low); i++) {
    if (i % 2 === 0) left--
    else right++
  }
  if (black(left)) left--
  if (black(right)) right++
  const keys = Array.from({ length: right - left + 1 }, (_, i) => left + i)
  const white = keys.filter(note => !black(note))
  const pressed = clip.steps[index].notes.map(midi)
  const held = clip.support?.map(midi)
  return (
    <div className="listen-keys" aria-hidden="true">
      {keys.map(note => {
        const dark = black(note)
        const edge = white.indexOf(dark ? note + 1 : note)
        return (
          <i key={note} className={dark ? 'ebony' : 'ivory'}
            data-key={pressed.includes(note) ? 'on' : held?.includes(note) ? 'held' : undefined}
            style={{ left: edge * 100 / white.length + '%', width: (dark ? 62 : 100) / white.length + '%' }}>
            {note % 12 === 0 && <span>C{note / 12 - 1}</span>}
          </i>
        )
      })}
    </div>
  )
}

function Beats({ clip, index }: { clip: Clip; index: number }) {
  return (
    <div className="listen-beats" aria-hidden="true">
      {clip.steps.map((step, i) => (
        <span key={i} style={{ flexGrow: step.units }} data-active={i === index || undefined}>
          <i style={{ height: (step.accent ?? 2) * 13 + 'px' }} />
          <b>{step.label}</b>
        </span>
      ))}
    </div>
  )
}

interface Props {
  pair: Pair
  clip: Clip
  index: number
  onStep: (index: number) => void
}

export function ScoreView({ pair, clip, index, onStep }: Props) {
  const beats = clip.steps[0].accent || clip.tick
  return (
    <div className="listen-score">
      <div className="listen-console">
        {beats ? <Beats clip={clip} index={index} /> : <Keyboard pair={pair} clip={clip} index={index} />}
      </div>
      {clip.support && <p className="listen-pedal">持续和弦　{clip.support.join(' · ')}</p>}
      <div className="listen-steps" role="group" aria-label="分步试听">
        {clip.steps.map((step, i) => (
          <button type="button" key={i} aria-pressed={i === index} onClick={() => onStep(i)}
            aria-label={`分步听，第 ${i + 1} 声，${step.label}`}>
            {step.label}
          </button>
        ))}
      </div>
      <p className="listen-help">{clip.steps.length === 1 ? '点上方标签重听' : '点上方标签，逐声听'}
        {clip.tick && ' · 轻响标记正拍'}</p>
    </div>
  )
}
