import { useCallback, useEffect, useRef, useState } from 'react'
import { PlaybackOutput } from '../playbackOutput'
import type { Clip } from './examples'
import { clipsToPlan, frameAt, type Frame } from './timeline'
import { schedule } from './voice'

export type PlayMode = 'a' | 'b' | 'both' | 'test' | 'step'
type Playback = { mode: PlayMode; frame?: Frame; waiting?: boolean }

export function useListening() {
  const output = useRef<PlaybackOutput | null>(null)
  const generation = useRef(0)
  const cancel = useRef<(() => void) | null>(null)
  const animation = useRef(0)
  const [playing, setPlaying] = useState<Playback | null>(null)
  const [error, setError] = useState('')

  const cancelClip = useCallback(() => {
    generation.current++
    cancelAnimationFrame(animation.current)
    if (output.current?.ctx.state !== 'closed') cancel.current?.()
    cancel.current = null
  }, [])

  const stop = useCallback(() => {
    cancelClip()
    if (output.current && !output.current.idle()) output.current = null
    setPlaying(null)
  }, [cancelClip])

  const close = useCallback(() => {
    stop()
    output.current?.close()
    output.current = null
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
    // 连点只切换片段，在 WebKit 中仍可共用尚未返回的第一次唤醒。
    cancelClip()
    const id = generation.current
    setError('')
    setPlaying({ mode, waiting: true })
    try {
      if (output.current?.ctx.state === 'closed') output.current = null
      const device = output.current ??= new PlaybackOutput(() => {
        close()
        if (!document.hidden) setError('声音中断了，请重新播放这一段。')
      })
      await device.start()
      if (id !== generation.current || !device.check()) return
      const audio = device.ctx
      const plan = clipsToPlan(clips, slow)
      const start = audio.currentTime + 0.035
      cancel.current = schedule(audio, plan, start)
      let current: Frame | undefined
      setPlaying({ mode })
      function tick() {
        if (id !== generation.current || !device.check()) return
        if (document.hidden) {
          close()
          return
        }
        const position = audio.currentTime - start
        if (position >= plan.length) {
          cancel.current = null
          device.idle()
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
    }
  }

  return { play, stop, playing, error, clearError: () => setError('') }
}
