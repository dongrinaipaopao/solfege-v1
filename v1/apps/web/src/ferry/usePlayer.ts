import { useEffect, useRef, useState } from 'react'
import { PlaybackOutput } from '../playbackOutput'
import SoundWorker from './sound.worker?worker&inline'
import { createScene } from './scene'
import { DUR, SR, N, wavefile, type Stereo } from './wave'

export const major = [60, 64, 67],
  minor = [60, 63, 67]
export type Take = { name: string; notes: number[]; ending?: boolean }

// 合成任务按提交顺序返回。缓存仅在本页内有效，最多七种结尾。
function renderer() {
  let worker: Worker | undefined
  let timer: number | undefined
  const jobs = new Map<string, Promise<Stereo>>()
  const waiting: { notes: number[]; resolve: (data: Stereo) => void; reject: (err: unknown) => void }[] = []
  function terminate() {
    window.clearTimeout(timer)
    worker?.terminate()
    worker = undefined
  }
  function renderHere() {
    terminate()
    for (const job of waiting.splice(0))
      import('./score').then(({ render }) => render(job.notes)).then(job.resolve, job.reject)
  }
  // 部分内置浏览器允许创建线程，却会丢弃消息。仅为队首计时，按序切回页面内合成。
  function watch() {
    window.clearTimeout(timer)
    if (waiting.length) timer = window.setTimeout(renderHere, 6000)
  }
  try {
    worker = new SoundWorker()
    worker.onmessage = (event) => {
      if (!worker) return
      waiting.shift()?.resolve(event.data)
      watch()
    }
    worker.onmessageerror = renderHere
    worker.onerror = event => { event.preventDefault(); renderHere() }
  } catch {
    /* 部分内置浏览器禁用 Worker，按需在主线程合成。 */
  }
  return {
    get(notes: number[]) {
      const key = notes.join()
      const cached = jobs.get(key)
      if (cached) return cached
      const job = new Promise<Stereo>((resolve, reject) => {
        waiting.push({ notes, resolve, reject })
        if (!worker) return renderHere()
        if (waiting.length === 1) watch()
        try { worker.postMessage(notes) } catch { renderHere() }
      })
      jobs.set(key, job)
      void job.catch(() => jobs.delete(key))
      return job
    },
    close() {
      terminate()
      for (const job of waiting.splice(0)) job.reject(new Error('已离开配乐委托'))
      jobs.clear()
    },
  }
}

export function usePlayer() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const output = useRef<PlaybackOutput | null>(null)
  const render = useRef<ReturnType<typeof renderer> | null>(null)
  const frame = useRef<(t: number) => void>(() => {})
  const source = useRef<{ node: AudioBufferSourceNode; finish: () => void } | null>(null)
  const generation = useRef(0),
    animation = useRef(0)
  const [active, setActive] = useState('')
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [busy, setBusy] = useState(false)

  function getAudio(notes: number[]) {
    return (render.current ??= renderer()).get(notes)
  }

  function draw(t: number) {
    if (bar.current) bar.current.style.transform = 'scaleX(' + t / DUR + ')'
    setSeconds(Math.floor(t))
    frame.current(t)
  }
  function cancel() {
    generation.current++
    cancelAnimationFrame(animation.current)
    if (source.current) {
      // 关闭设备后浏览器可能不再发 ended，主动结束等待。旧队列不计作听完。
      const { node, finish } = source.current
      source.current = null
      node.onended = null
      node.disconnect()
      if (output.current?.ctx.state !== 'closed') node.stop()
      finish()
    }
  }
  function stop() {
    cancel()
    if (output.current && !output.current.idle()) output.current = null
    setActive('')
    setBusy(false)
  }
  function close() {
    stop()
    output.current?.close()
    output.current = null
  }
  function reset() {
    stop()
    setError('')
    draw(0)
  }
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const paint = createScene(canvas.current!)
    paint(0)
    frame.current = (t) => {
      if (!reduced.matches) paint(t)
    }
    const hide = () => {
      if (document.hidden) close()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', close)
    return () => {
      close()
      render.current?.close()
      render.current = null
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', close)
    }
  }, [])

  async function play(queue: Take[], heard?: (name: string) => void) {
    cancel()
    const id = generation.current
    setError('')
    try {
      if (output.current?.ctx.state === 'closed') output.current = null
      const device = output.current ??= new PlaybackOutput(() => {
        close()
        if (!document.hidden) setError('声音中断了，请重新试听刚才这一版。')
      })
      const audio = device.ctx
      const ready = device.start()
      for (const take of queue) {
        setActive(take.name)
        setBusy(true)
        draw(0)
        const [, pair] = await Promise.all([ready, getAudio(take.notes)])
        if (id !== generation.current || !device.check()) return
        if (document.hidden) return close()
        const buffer = audio.createBuffer(2, N, SR)
        pair.forEach((samples, i) => buffer.getChannelData(i).set(samples))
        const node = audio.createBufferSource()
        node.buffer = buffer
        node.connect(audio.destination)
        const offset = take.ending ? 9 : 0
        const start = audio.currentTime
        setBusy(false)
        let last = -1
        const tick = () => {
          if (id !== generation.current || !device.check()) return
          if (document.hidden) return close()
          const t = Math.min(DUR, offset + audio.currentTime - start)
          if (t - last >= 1 / 30) {
            draw(t)
            last = t
          }
          animation.current = requestAnimationFrame(tick)
        }
        await new Promise<void>((resolve) => {
          node.onended = () => resolve()
          node.start(0, offset)
          source.current = { node, finish: resolve }
          tick()
        })
        if (id !== generation.current || !device.check()) return
        if (document.hidden) return close()
        cancelAnimationFrame(animation.current)
        node.onended = null
        node.disconnect()
        source.current = null
        draw(DUR)
        heard?.(take.name)
      }
      device.idle()
      setActive('')
    } catch {
      if (id !== generation.current) return
      close()
      setError('声音没有启动，请再试一次。')
    }
  }
  async function download(notes: number[]) {
    stop()
    const id = generation.current
    const data = await getAudio(notes).catch(() => null)
    if (id !== generation.current) return
    if (!data) {
      setError('配乐生成失败，请重新打开委托再试。')
      return
    }
    const a = document.createElement('a')
    const url = URL.createObjectURL(new Blob([wavefile(data)], { type: 'audio/wav' }))
    a.href = url
    a.download = '末班渡轮-我的配乐.wav'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  return { canvas, bar, seconds, active, error, busy, play, stop, reset, download }
}
