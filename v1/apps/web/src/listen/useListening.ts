import { useCallback, useEffect, useRef, useState } from 'react'
import type { Clip } from './examples'
import { clipsToPlan, frameAt, type Frame } from './timeline'
import { schedule } from './voice'

export type PlayMode = 'a' | 'b' | 'both' | 'test' | 'step'
type Playback = { mode: PlayMode; frame?: Frame; waiting?: boolean }

export function useListening() {
  const ctx = useRef<AudioContext | null>(null)
  const generation = useRef(0)
  const cancel = useRef<(() => void) | null>(null)
  const animation = useRef(0)
  const [playing, setPlaying] = useState<Playback | null>(null)
  const [error, setError] = useState('')

  const stop = useCallback(() => {
    generation.current++
    cancelAnimationFrame(animation.current)
    cancel.current?.()
    cancel.current = null
    setPlaying(null)
  }, [])

  const close = useCallback(() => {
    stop()
    const engine = ctx.current
    ctx.current = null
    if (engine && engine.state !== 'closed') void engine.close().catch(() => {})
  }, [stop])

  useEffect(() => {
    const hide = () => { if (document.hidden) close() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', close)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', close)
      close()
    }
  }, [close])

  async function play(mode: PlayMode, clips: readonly Clip[], slow: boolean, onEnd?: () => void) {
    stop()
    const id = generation.current
    setError('')
    setPlaying({ mode, waiting: true })
    let timer: number | undefined
    try {
      const audio = ctx.current ??= new AudioContext()
      if (audio.state !== 'running') {
        const timeout = new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error('音频启动超时')), 4500)
        })
        await Promise.race([audio.resume(), timeout])
      }
      if (id !== generation.current) return
      if (audio.state !== 'running') throw new Error('未能启动音频')
      const plan = clipsToPlan(clips, slow)
      const start = audio.currentTime + 0.035
      cancel.current = schedule(audio, plan, start)
      let current: Frame | undefined
      setPlaying({ mode })
      function tick() {
        if (id !== generation.current) return
        if (audio.state !== 'running' || document.hidden) {
          close()
          return
        }
        const position = audio.currentTime - start
        if (position >= plan.length) {
          cancel.current = null
          setPlaying(null)
          onEnd?.()
          return
        }
        const frame = frameAt(plan, position)
        if (frame !== current) {
          current = frame
          setPlaying({ mode, frame })
        }
        animation.current = requestAnimationFrame(tick)
      }
      tick()
    } catch {
      if (id !== generation.current) return
      close()
      setError('暂时无法播放。可以重试，或先看图解。')
    } finally {
      window.clearTimeout(timer)
    }
  }

  return { play, stop, playing, error, clearError: () => setError('') }
}
