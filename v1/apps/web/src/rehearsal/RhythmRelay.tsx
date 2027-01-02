import { useLayoutEffect, useRef, useState } from 'react'
import { Glyph } from '../theory/TheoryLayout'
import { Mark } from '../theory/StudioArt'
import type { Bar, Draft } from './score'
import { editor, readRelay, surprise, type Meter } from './relay'
import { Teacher } from './RehearsalParts'
import { RelayBoard } from './RelayBoard'
import { RelayInvitation } from './RelayInvitation'
import './relay.css'

type Scene =
  | { kind: 'compose' }
  | { kind: 'input' }
  | { kind: 'invite'; task: Bar }
  | { kind: 'solve'; task: Bar; from: 'phone' | 'code' | 'solo' }

function EnterCode({ join }: { join: (task: Bar) => void }) {
  const [raw, setRaw] = useState('')
  const [invalid, setInvalid] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="rhythm-stage relay-join">
      <Teacher series="听鼓接力 · 收题" title="输入题码" instructions="向出题的同学要五位数字。输完就能听，不用联网。" />
      <form className="rhythm-desk" onSubmit={event => {
        event.preventDefault()
        const task = readRelay(raw)
        if (task) join(task)
        else {
          setInvalid(true)
          input.current?.focus()
          input.current?.select()
        }
      }}>
        <div className="rhythm-page relay-code">
          <Mark name="ticket" size={34} />
          <label htmlFor="relay-code">五位题码</label>
          <input ref={input} id="relay-code" value={raw} onChange={e => {
            setRaw(e.target.value)
            setInvalid(false)
          }} type="text" inputMode="numeric" autoComplete="off" spellCheck={false}
            aria-invalid={invalid} aria-describedby="relay-format" placeholder="· · · · ·" />
          <p id="relay-format">只输数字就行，遇到 0 也要输入。</p>
        </div>
        {invalid && <p className="rhythm-alert" role="alert">题码不对，请核对这五位数字。</p>}
        <button type="submit" className="rhythm-submit">打开题目 <Glyph name="next" size={18} /></button>
      </form>
    </div>
  )
}

export function RhythmRelay({ onExit }: { onExit: () => void }) {
  const [scene, setScene] = useState<Scene>({ kind: 'compose' })
  const [meter, setMeter] = useState<Meter>('2/4')
  const [drafts, setDrafts] = useState<Partial<Record<Meter, Draft>>>({})
  const root = useRef<HTMLDivElement>(null)
  const composing = scene.kind === 'compose'
  const solving = scene.kind === 'solve'

  useLayoutEffect(() => {
    root.current?.querySelector('h1')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [scene])

  function back() {
    if (composing || (solving && scene.from === 'phone')) onExit()
    else setScene({ kind: 'compose' })
  }

  function playAgain(task: Bar) {
    setScene({ kind: 'solve', task: surprise(task.meter, task), from: 'solo' })
  }

  function handover(task: Bar) {
    // 传给同学时收起所有出题稿。收题或请小满出题则保留自己的原稿。
    setDrafts({})
    setScene({ kind: 'solve', from: 'phone', task })
  }

  return (
    <div className="rhythm-relay" ref={root}>
      <nav aria-label="听鼓接力导航">
        <button type="button" onClick={back}>
          <Mark name="back" size={18} />
          {composing || (solving && scene.from === 'phone') ? '回到排练' : '回到出题'}
        </button>
        {composing ? (
          <button type="button" className="relay-entry" onClick={() => setScene({ kind: 'input' })}>
            <Mark name="ticket" size={17} />输入题码
          </button>
        ) : <span><Mark name="drum" size={17} />听鼓接力</span>}
      </nav>
      {scene.kind === 'input' && <EnterCode join={task => setScene({ kind: 'solve', from: 'code', task })} />}
      {scene.kind === 'invite' && <RelayInvitation task={scene.task} />}
      {scene.kind === 'compose' && (
        <RelayBoard task={editor(meter)} author={{
          draft: drafts[meter], change: draft => setDrafts({ ...drafts, [meter]: draft }), setMeter,
          handover,
          invite: task => setScene({ kind: 'invite', task }),
          solo: () => setScene({ kind: 'solve', from: 'solo', task: surprise(meter) }),
        }} />
      )}
      {scene.kind === 'solve' && (
        <RelayBoard key={scene.from + scene.task.score.join('-')} task={scene.task}
          solver={{ from: scene.from, again: () => playAgain(scene.task), swap: () => setScene({ kind: 'compose' }) }} />
      )}
    </div>
  )
}
