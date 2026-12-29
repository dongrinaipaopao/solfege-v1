import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useListening } from '../listen/useListening'
import { CHORD_LEVEL } from '../theory/levels'
import { Glyph } from '../theory/TheoryLayout'
import {
  chordName, chordNotes, exercise, guidance, INITIAL, keyClip, otherRoot, outcome, ROOTS, selectPitch, submitThird,
  type Attempt, type Root, type Task,
} from './chords'
import { KeysScore } from './KeysScore'
import { ToneKeyboard } from './ToneKeyboard'
import './keys.css'

function SoundMark({ active }: { active: boolean }) {
  return active ? <span className="keys-stop" aria-hidden="true" /> : <Glyph name="play" size={13} />
}

function focusTitle() {
  const title = document.querySelector<HTMLElement>('.keys-room h1')
  title?.focus({ preventScroll: true })
  window.scrollTo(0, 0)
}

function KeyboardRound({ task, index, last, onNext }: {
  task: Task
  index: number
  last: boolean
  onNext: (result: Attempt) => void
}) {
  const [state, setState] = useState(INITIAL)
  const [lastPitch, setLastPitch] = useState('')
  const { play, stop, playing, error } = useListening()
  const notes = chordNotes(task)
  const selected = state.selected
  const done = state.checked === 'done'
  const attempt = [notes[0], selected ?? notes[1], notes[2]]
  const sounding = playing?.waiting ? [] : playing?.mode === 'step' ? [lastPitch]
    : playing?.mode === 'a' ? done ? notes : [notes[0], notes[2]]
    : playing?.mode === 'b' ? done ? [notes[playing.frame?.step ?? 0]] : attempt : []
  const expression = done ? 'happy' : state.checked === 'miss' ? 'puzzled' : selected || state.hinted ? 'focus' : 'smile'

  function listen(which: 'a' | 'b') {
    if (playing?.mode === which) { stop(); return }
    void play(which, [keyClip(which === 'a' ? notes : attempt, done && which === 'b')], false)
  }

  function playKey(pitch: string) {
    setLastPitch(pitch)
    setState(previous => selectPitch(task, previous, pitch))
    void play('step', [keyClip([pitch])], false)
  }

  return (
    <div className="keys-stage" data-state={state.checked}>
      <div className="keys-lead">
        <img className="keys-coach" src={`/studio/xiaoxi-${expression}.webp`} width="600" height="600" alt="" />
        <div>
          <p className="keys-kicker">小汐的琴键小课 <i /> {['补上三音', '同根对比', '换个根音'][index]}</p>
          <h1 tabIndex={-1}>{chordName(task)}</h1>
          <div className="keys-guidance" role="status" aria-atomic="true">
            {done && <b>补对了！</b>}{guidance(task, state)}
          </div>
        </div>
      </div>
      <div className="keys-instrument">
        <KeysScore notes={notes} selected={selected} sounding={sounding} correct={done} />
        <div className="keys-console">
          <button type="button" aria-pressed={playing?.mode === 'a'} onClick={() => listen('a')}>
            <SoundMark active={playing?.mode === 'a'} />听目标
          </button>
          <button type="button" aria-pressed={playing?.mode === 'b'} disabled={!selected} onClick={() => listen('b')}>
            <SoundMark active={playing?.mode === 'b'} />{done ? '分解听' : '听我的'}
          </button>
          {done ? <span className="keys-done"><Glyph name="check" size={16} />已完成</span> : (
            <button type="button" className="keys-hint" disabled={state.hinted || state.misses >= 2}
              onClick={() => setState(previous => ({ ...previous, hinted: true }))}>
              <Glyph name="idea" size={16} />{state.hinted || state.misses >= 2 ? '已提示' : '看提示'}
            </button>
          )}
        </div>
        <ToneKeyboard task={task} state={state} sounding={sounding} onPlay={playKey} />
      </div>
      <button type="button" className="keys-confirm" disabled={!selected || state.checked === 'miss'}
        onClick={() => {
          stop()
          if (!done) setState(previous => submitThird(task, previous))
          else onNext(state)
        }}>
        {done ? last ? '本组回顾' : '下一轮' : '确认三音'} <Glyph name={done ? 'next' : 'check'} size={18} />
      </button>
      {error && <p className="keys-alert" role="alert">{error}</p>}
    </div>
  )
}

type Result = { task: Task; answer: Attempt }

function Recap({ rounds, restart }: { rounds: Result[]; restart: (root: Root) => void }) {
  const [root, setRoot] = useState<Root>(() => otherRoot(rounds[0].task.root))
  const [active, setActive] = useState(-1)
  const { play, stop, playing, error } = useListening()
  return (
    <div className="keys-summary">
      <header>
        <img src="/studio/xiaoxi-happy.webp" width="600" height="600" alt="" />
        <div>
          <p className="keys-kicker">小汐的琴键小课</p>
          <h1 tabIndex={-1}>本组回顾</h1>
          <p>同一根音上，大三和弦的三音降低半音，就变成小三和弦。再听听前两轮。</p>
        </div>
      </header>
      <ol>
        {rounds.map(({ task, answer }, i) => {
          const audible = Boolean(playing && i === active)
          return (
            <li key={i}>
              <div>
                <h2>{chordName(task)}<small>{outcome(answer)}</small></h2>
                <p>{chordNotes(task).join(' · ')}</p>
              </div>
              <button type="button" aria-pressed={audible} aria-label={`再听 ${chordName(task)}`}
                onClick={() => {
                  if (audible) { stop(); return }
                  setActive(i)
                  void play('a', [keyClip(chordNotes(task))], false)
                }}>
                <SoundMark active={audible} />再听
              </button>
            </li>
          )
        })}
      </ol>
      {error && <p className="keys-alert" role="alert">{error}</p>}
      <h2 id="keys-next-root">下一组从哪个根音开始？</h2>
      <div role="group" aria-labelledby="keys-next-root" className="keys-roots">
        {ROOTS.map(name => <button key={name} type="button" aria-pressed={name === root} onClick={() => setRoot(name)}>{name}</button>)}
      </div>
      <button type="button" className="keys-confirm" onClick={() => restart(root)}>再练三轮 <Glyph name="next" size={18} /></button>
      <Link className="keys-concept" to={`/theory/${CHORD_LEVEL.id}`}>查看 D-01 三和弦概念卡 <Glyph name="next" size={15} /></Link>
    </div>
  )
}

export default function KeysRoom() {
  const { state } = useLocation()
  const fromListen = state?.from === 'listen'
  const [root, setRoot] = useState<Root>('C')
  const [rounds, setRounds] = useState<Result[]>([])
  const group = exercise(root)
  const index = rounds.length
  const first = useRef(true)
  useEffect(() => {
    if (!first.current) focusTitle()
    first.current = false
  }, [index])

  return (
    <main className="sea atlas keys-room">
      <div className="keys-shell">
        <nav aria-label="琴键小课导航">
          <Link to={fromListen ? '/theory/room/listen' : '/theory/room'}>
            <Glyph name="next" size={16} />{fromListen ? '返回听辨' : '返回琴房'}
          </Link>
          <div className="keys-progress">
            {group.map((task, i) => <i key={i} data-progress={i < index ? 'done' : i === index ? 'here' : ''} />)}
            {index < group.length ? `第 ${index + 1} / ${group.length} 轮` : '三轮完成'}
          </div>
        </nav>
        {index < group.length ? <KeyboardRound key={index} task={group[index]} index={index} last={index === group.length - 1}
          onNext={answer => setRounds([...rounds, { task: group[index], answer }])} /> :
          <Recap rounds={rounds} restart={name => { setRoot(name); setRounds([]) }} />}
        <p className="keys-disclaimer">不录音 · 不计入成绩或琴房交付</p>
      </div>
    </main>
  )
}
