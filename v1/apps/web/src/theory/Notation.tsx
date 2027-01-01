import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { hasScore } from './scoreCatalog'
import { ScoreReader } from './ScoreReader'

type Stage = 'loading' | 'ready' | 'missing' | 'unsupported'
interface RequestState { name?: string; stage: Stage; attempt: number }

function opening(name: string | undefined, attempt: number): RequestState {
  const stage = !name ? 'ready' : hasScore(name) ? 'loading' : 'unsupported'
  return { name, stage, attempt }
}

/** 切题或重载时立即关闭答题入口，迟到的图片事件只属于原请求。 */
export function useNotation(name?: string) {
  const [load, setLoad] = useState(() => opening(name, 0))
  if (name !== load.name) setLoad(opening(name, load.attempt + 1))
  useEffect(() => {
    if (load.stage !== 'loading') return
    const timeout = window.setTimeout(() => {
      setLoad(current => current === load ? { ...load, stage: 'missing' } : current)
    }, 8000)
    return () => window.clearTimeout(timeout)
  }, [load])
  function finish(stage: 'missing' | 'ready') {
    setLoad(current => current === load && current.stage !== stage ? { ...load, stage } : current)
  }
  return {
    ...load, ready: load.stage === 'ready',
    retry: () => setLoad(opening(name, load.attempt + 1)), finish,
  }
}

type View = { className?: string; alt?: string }
export function Notation({ load, className, alt = '谱例' }: View & { load: ReturnType<typeof useNotation> }) {
  const [expanded, setExpanded] = useState<number | null>(null)
  if (!load.name) return null
  if (load.stage === 'unsupported') {
    return <div className="score-issue" role="alert">
      这张图不在内置谱例中。请核对 CSV 的 image 列，修正后重新导入。
      <Link to="/theory/import">去修订谱例</Link>
    </div>
  }
  if (load.stage === 'missing') {
    return <div className="score-issue">
      <p role="alert">没能加载谱例，请重试。</p>
      <button type="button" onClick={load.retry}>重载谱例</button>
    </div>
  }
  const src = '/theory/' + load.name
  return (
    <div className="score-thumb">
      {!load.ready && <span className="score-wait">正在加载谱例…</span>}
      <img key={load.attempt} alt={alt} src={src} className={className}
        aria-busy={!load.ready} onLoad={event => load.finish(event.currentTarget.naturalWidth ? 'ready' : 'missing')}
        onError={() => load.finish('missing')} />
      {load.ready && <button className="score-expand" type="button" aria-haspopup="dialog" aria-label={'放大' + alt}
        onClick={e => { e.currentTarget.focus({ preventScroll: true }); setExpanded(load.attempt) }}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" aria-hidden="true">
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6 M7 10h6 M10 7v6" />
        </svg>
      </button>}
      {load.ready && expanded === load.attempt && <ScoreReader src={src} close={() => setExpanded(null)} />}
    </div>
  )
}

export function ReadOnlyNotation({ image, ...view }: View & { image: string }) {
  const load = useNotation(image)
  return <Notation load={load} {...view} />
}
