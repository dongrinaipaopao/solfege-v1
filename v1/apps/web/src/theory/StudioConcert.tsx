import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { PlaybackOutput } from '../playbackOutput'
import { MEMBERS, type TheoryProgress } from './room'
import { displayedFacilities, roomIndex, studioOf } from './studio'
import { StudioAudio } from './studioAudio'
import { DURATION, HALF_BEAT, KEYS, noteAt, type Part } from './studioScore'
import { BAND, Mark, Musician } from './StudioArt'
import { DeskDialog } from './StudioDesk'
import { StudioScene } from './StudioScene'
import { Glyph } from './TheoryLayout'

type State = 'idle' | 'starting' | 'playing' | 'pausing' | 'paused' | 'done'
const action = { idle: '开始演奏', starting: '取消启动', playing: '暂停', pausing: '正在暂停', paused: '继续演奏', done: '再演一次' }
const failed = '暂时无法播放声音，请再试一次。'
const interrupted = '演奏中断了，点“开始演奏”可以重来。'

function timestamp(t: number) {
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
}

export function StudioConcert({ progress, tier, onDismiss }: {
  progress: TheoryProgress
  tier: number
  onDismiss: () => void
}) {
  const studio = studioOf(progress)
  const room = roomIndex(studio, tier)
  const [state, setState] = useState<State>('idle')
  const [time, setTime] = useState(0)
  const [keys, setKeys] = useState<number[]>([])
  const [muted, setMuted] = useState<Part[]>([])
  const [error, setError] = useState('')
  const engine = useRef<{ output: PlaybackOutput; synth: StudioAudio } | null>(null)
  const fingers = useRef(new Map<number, number>())
  const down = useRef(new Set<number>())
  const playing = state === 'playing'
  const locked = state === 'paused' || state === 'pausing'
  const lead = playing ? noteAt(time / HALF_BEAT) : null

  const silence = useCallback(() => {
    const audio = engine.current
    engine.current = null
    if (audio) {
      if (audio.output.ctx.state !== 'closed') audio.synth.stop()
      audio.output.close()
    }
    fingers.current.clear()
    down.current.clear()
  }, [])

  const reset = useCallback((message = '') => {
    silence()
    setTime(0)
    setState('idle')
    setKeys([])
    setError(message)
  }, [silence])

  useEffect(() => {
    const leave = () => reset()
    const hide = () => { if (document.hidden) leave() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
      silence()
    }
  }, [reset, silence])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      const audio = engine.current
      if (!audio?.output.check()) return
      const position = audio.synth.position
      setTime(Math.min(DURATION, Math.max(0, position)))
      if (position >= DURATION + 0.6) {
        audio.output.idle()
        setState('done')
      }
    }, 35)
    return () => window.clearInterval(timer)
  }, [playing])

  // 第一次触键或点击演奏才创建设备。等待期间不排音，也不会在离页后补弹。
  const prepare = useCallback(async () => {
    let audio = engine.current
    try {
      if (!audio) {
        const output = new PlaybackOutput(() => reset(document.hidden ? '' : interrupted))
        try {
          const synth = new StudioAudio(output.ctx, progress.members)
          for (const part of muted) synth.mix(part, false)
          engine.current = audio = { output, synth }
        } catch (err) {
          output.close()
          throw err
        }
      }
      setError('')
      await audio.output.start()
      return engine.current === audio && audio.output.check() ? audio : null
    } catch {
      if (engine.current === audio) reset(failed)
      return null
    }
  }, [reset, muted, progress.members])

  async function play() {
    if (state === 'starting') return reset()
    if (state === 'pausing') return
    if (playing && engine.current) {
      const audio = engine.current
      setState('pausing')
      fingers.current.clear()
      down.current.clear()
      setKeys([])
      try {
        await audio.output.pause()
        if (engine.current !== audio) return
        setTime(Math.max(0, Math.min(DURATION, audio.synth.position)))
        setState('paused')
      } catch {
        if (engine.current === audio) reset(interrupted)
      }
      return
    }
    setState('starting')
    if (state !== 'paused') setTime(0)
    const audio = await prepare()
    if (!audio) return
    try {
      if (state !== 'paused') audio.synth.start()
      setState('playing')
    } catch {
      reset(failed)
    }
  }

  function toggle(part: Part) {
    const active = muted.includes(part)
    engine.current?.synth.mix(part, active)
    setMuted(active ? muted.filter(p => p !== part) : [...muted, part])
  }

  const strike = useCallback(async (midi: number, id: number) => {
    if (locked || fingers.current.get(id) === midi) return
    fingers.current.set(id, midi)
    setKeys([...fingers.current.values()])
    const audio = await prepare()
    if (audio && fingers.current.get(id) === midi) {
      try { audio.synth.key(midi) } catch { reset(failed) }
    }
  }, [prepare, locked, reset])

  const release = useCallback((id: number) => {
    if (fingers.current.delete(id)) setKeys([...fingers.current.values()])
  }, [])

  useEffect(() => {
    function press(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.shiftKey || event.ctrlKey || event.altKey) return
      const key = KEYS.find(k => k.key === event.key.toUpperCase())
      if (key) strike(key.midi, -key.midi)
    }
    function lift(event: KeyboardEvent) {
      const key = KEYS.find(k => k.key === event.key.toUpperCase())
      if (key) release(-key.midi)
    }
    function clear() {
      down.current.clear()
      fingers.current.clear()
      setKeys([])
    }
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', lift)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', lift)
      window.removeEventListener('blur', clear)
    }
  }, [strike, release])

  function slide(event: PointerEvent<HTMLDivElement>) {
    if (!down.current.has(event.pointerId)) return
    const box = event.currentTarget.getBoundingClientRect()
    const key = KEYS[Math.floor((event.clientX - box.left) / box.width * KEYS.length)]
    if (key && event.clientY >= box.top && event.clientY <= box.bottom) strike(key.midi, event.pointerId)
    else release(event.pointerId)
  }

  return (
    <DeskDialog title="窗边合奏" onDismiss={onDismiss} variant="desk-concert">
      <div className="concert-scene">
        <StudioScene tier={room} facilities={displayedFacilities(progress)} delivered={studio.delivered} playing={playing} />
        <div className="concert-title">
          <small>原创小品 · 3/4 拍</small>
          <h3>风寄来的信</h3>
          <p>{state === 'done' ? '曲终，谢谢你的演奏！' : '轻触琴键自由演奏，或跟着亮起的琴键弹。'}</p>
        </div>
        <div className="concert-pulse" aria-hidden="true">
          {[0, 1, 2].map(i => <i key={i} data-beat={playing && Math.floor(time / (HALF_BEAT * 2)) % 3 === i} />)}
        </div>
      </div>
      <div className="concert-control">
        <button type="button" className="room-action" onClick={play} aria-disabled={state === 'pausing'}>
          {playing ? <Mark name="pause" size={17} /> : <Glyph name={state === 'starting' ? 'cross' : 'play'} size={15} />}
          {action[state]}
        </button>
        <progress value={time} max={DURATION} aria-label="演奏进度" />
        <time>{timestamp(time)} / {timestamp(DURATION)}</time>
      </div>
      <span className="sr-only" role="status">{state === 'starting' ? '正在准备声音，可取消启动。' : ''}</span>
      {error && <p className="concert-alert" role="alert">{error}</p>}
      <div className="concert-keys" role="group" aria-label="演奏琴键" onPointerMove={slide}
        onLostPointerCapture={e => { down.current.delete(e.pointerId); release(e.pointerId) }}>
        {KEYS.map(k => (
          <button key={k.midi} type="button" title={k.name + '，快捷键 ' + k.key} aria-keyshortcuts={k.key}
            disabled={locked} data-active={keys.includes(k.midi)} data-guide={lead === k.midi}
            onPointerDown={e => {
              e.currentTarget.setPointerCapture(e.pointerId)
              down.current.add(e.pointerId)
              strike(k.midi, e.pointerId)
            }}
            onClick={e => {
              if (e.detail === 0) void strike(k.midi, 0).then(() => release(0))
            }}>
            {k.midi === 72 && <span className="sr-only">高音</span>}
            {k.name.replace('高音 ', '')}{k.midi === 72 && '′'} <small>{k.key}</small>
          </button>
        ))}
      </div>
      <div className="concert-mix" role="group" aria-label="选择声部">
        <button type="button" onClick={() => toggle('lead')} aria-pressed={!muted.includes('lead')}>
          <Mark name="piano" size={28} /><span>主旋律<small>{muted.includes('lead') ? '我来弹' : '自动演奏'}</small></span>
        </button>
        {BAND.map((player, i) => {
          const joined = progress.members.includes(player.id)
          return (
            <button key={player.id} type="button" disabled={!joined} aria-pressed={joined && !muted.includes(player.id)}
              onClick={() => toggle(player.id)}>
              <Musician index={i} />
              <span>{player.part}<small>{joined ? player.name : MEMBERS[i].unlockStars + ' 星解锁'}</small></span>
            </button>
          )
        })}
      </div>
      <p className="desk-note">{state === 'paused' ? '演奏已暂停，继续演奏后可以弹琴。' : '点声部切换伴奏。关掉主旋律，试着自己弹一遍。'}</p>
    </DeskDialog>
  )
}
