import type { KeyboardEvent } from 'react'
import { chordNotes, keyboard, type Attempt, type Task } from './chords'
import { readablePitch } from './KeysScore'

function move(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
  const index = buttons.indexOf(event.target as HTMLButtonElement)
  if (index === -1) return
  event.preventDefault()
  const offset = event.key === 'ArrowLeft' ? -1 : 1
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : index + offset
  buttons[next]?.focus()
}

export function ToneKeyboard({ task, state, sounding, onPlay }: {
  task: Task
  state: Attempt
  sounding: string[]
  onPlay: (pitch: string) => void
}) {
  const keys = keyboard(task.root)
  const white = keys.filter(k => !k.black).length
  const showSteps = state.checked !== 'done' && (state.hinted || state.checked === 'miss' || state.misses >= 2)
  const mark = state.checked !== 'done' && state.misses >= 2 ? chordNotes(task)[1] : undefined
  return (
    <div className="piano-casing">
      <div className="tone-board" role="group" aria-label="选择三音的琴键" onKeyDown={move}>
        {keys.map(({ pitch, edge, role, black }, i) => {
          const selected = state.selected === pitch
          const playing = sounding.includes(pitch)
          const candidate = role === 'pick' && state.checked !== 'done'
          const action = candidate ? '选择' : role === 'root' ? '根音' : role === 'fifth' ? '五音' : '试听'
          const spelling = black ? '，' + pitch : ''
          const tip = pitch === mark ? '，提示音' : showSteps && candidate ? `，距根音 ${i} 个半音` : ''
          const cue = role === 'root' ? '根' : role === 'fifth' ? '五'
            : selected ? state.checked === 'miss' ? '×' : state.checked === 'done' ? '✓' : '●'
            : pitch === mark ? '↓' : showSteps && candidate ? i : ''
          return (
            <button key={pitch} type="button" className={`piano-key ${black ? 'key-ebony' : 'key-ivory'}`}
              style={{ left: edge * 100 / white + '%', width: (black ? 62 : 100) / white + '%' }}
              aria-label={`${action} ${readablePitch(pitch)}${spelling}${candidate || role === 'listen' ? '' : '，点按试听'}${tip}`}
              aria-pressed={candidate ? selected : undefined}
              data-role={role} data-checked={selected ? state.checked ?? 'selected' : undefined}
              data-hint={pitch === mark || undefined} data-sounding={playing || undefined}
              onClick={() => onPlay(pitch)}>
              <span aria-hidden="true">
                <small data-cue={cue} />{pitch.slice(0, -1)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
