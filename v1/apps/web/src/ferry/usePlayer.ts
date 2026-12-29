import { useEffect, useRef, useState } from 'react'
import SoundWorker from './sound.worker?worker&inline'
import { createScene } from './scene'
import { DUR, SR, N, wavefile, type Stereo } from './wave'

export const major = [60, 64, 67],
  minor = [60, 63, 67]
export type Take = { name: string; notes: number[]; ending?: boolean }

// 合成任务按提交顺序返回。缓存仅在本页内有效，最多七种结尾。
function renderer() {
  let worker: Worker | undefined
  const jobs = new Map<string, Promise<Stereo>>()
  const waiting: { notes: number[]; resolve: (data: Stereo) => void; reject: (err: unknown) => void }[] = []
  function renderHere() {
    worker?.terminate()
    worker = undefined
    for (const job of waiting.splice(0))
      import('./score').then(({ render }) => render(job.notes)).then(job.resolve, job.reject)
  }
  try {
    worker = new SoundWorker()
    worker.onmessage = (event) => waiting.shift()?.resolve(event.data)
    worker.onerror = renderHere
  } catch {
    /* 部分内置浏览器禁用 Worker，按需在主线程合成。 */
  }
  return {
    get(notes: number[]) {
      const key = notes.join()
      if (!jobs.has(key))
        jobs.set(
          key,
          new Promise<Stereo>((resolve, reject) => {
            waiting.push({ notes, resolve, reject })
            if (worker) worker.postMessage(notes)
            else renderHere()
          }),
        )
      return jobs.get(key)!
    },
    close() {
      worker?.terminate()
      for (const job of waiting.splice(0)) job.reject(new Error('已离开配乐委托'))
      jobs.clear()
    },
  }
}

export function usePlayer() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const context = useRef<AudioContext | null>(null)
  const render = useRef<ReturnType<typeof renderer> | null>(null)
  const frame = useRef<(t: number) => void>(() => {})
  const source = useRef<AudioBufferSourceNode | null>(null)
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
      // stop 也会触发 ended，由 generation 阻止旧队列继续播放或记作听完。
      source.current.stop()
      source.current.disconnect()
      source.current = null
    }
  }
  function stop() {
    cancel()
    setActive('')
    setBusy(false)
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
      if (document.hidden) stop()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', stop)
    return () => {
      cancel()
      render.current?.close()
      render.current = null
      if (context.current) void context.current.close()
      context.current = null
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', stop)
    }
  }, [])

  async function play(queue: Take[], heard?: (name: string) => void) {
    stop()
    const id = generation.current
    setError('')
    try {
      const audio = (context.current ??= new AudioContext())
      const ready = audio.resume()
      for (const take of queue) {
        setActive(take.name)
        setBusy(true)
        const [, pair] = await Promise.all([ready, getAudio(take.notes)])
        if (id !== generation.current) return
        const buffer = audio.createBuffer(2, N, SR)
        pair.forEach((samples, i) => buffer.getChannelData(i).set(samples))
        const node = audio.createBufferSource()
        source.current = node
        node.buffer = buffer
        node.connect(audio.destination)
        const offset = take.ending ? 9 : 0
        const start = audio.currentTime
        setBusy(false)
        let last = -1
        const tick = () => {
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
          tick()
        })
        if (id !== generation.current) return
        cancelAnimationFrame(animation.current)
        node.disconnect()
        source.current = null
        draw(DUR)
        heard?.(take.name)
      }
      setActive('')
    } catch {
      if (id !== generation.current) return
      stop()
      setError('声音没有启动，请换用 Safari 或 Chrome 再试。')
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
