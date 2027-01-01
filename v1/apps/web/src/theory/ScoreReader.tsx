import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Glyph } from './TheoryLayout'

const steps = [1, 1.5, 2, 3, 4]
type Size = { w: number; h: number }

/** 始终读取同一张矢量图。放大时保留正在看的小节，横竖屏切换后重新适配。 */
export function ScoreReader({ src, close }: { src: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLSpanElement>(null)
  const center = useRef({ x: .5, y: .5 })
  const [ratio, setRatio] = useState(0)
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  const [index, setIndex] = useState(0)
  const scale = steps[index]
  const width = Math.floor(Math.min(size.w, size.h * ratio) * scale)

  useLayoutEffect(() => {
    const root = dialog.current!
    const sheet = paper.current!
    root.showModal()
    const measure = () => setSize({ w: sheet.clientWidth, h: sheet.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(sheet)
    return () => { observer.disconnect(); root.close() }
  }, [])

  useLayoutEffect(() => {
    const sheet = paper.current!
    sheet.scrollLeft = sheet.scrollWidth * center.current.x - sheet.clientWidth / 2
    sheet.scrollTop = sheet.scrollHeight * center.current.y - sheet.clientHeight / 2
    track()
  }, [width, size, scale])

  function track() {
    const sheet = paper.current!
    if (!sheet.scrollWidth || !sheet.scrollHeight) return
    center.current = {
      x: (sheet.scrollLeft + sheet.clientWidth / 2) / sheet.scrollWidth,
      y: (sheet.scrollTop + sheet.clientHeight / 2) / sheet.scrollHeight,
    }
    if (marker.current) Object.assign(marker.current.style, {
      left: 100 * sheet.scrollLeft / sheet.scrollWidth + '%',
      top: 100 * sheet.scrollTop / sheet.scrollHeight + '%',
      width: 100 * sheet.clientWidth / sheet.scrollWidth + '%',
      height: 100 * sheet.clientHeight / sheet.scrollHeight + '%',
    })
  }

  function zoom(next: number) {
    track()
    // 按钮到达边界会被禁用，先把键盘焦点交给画面。
    if (next <= 0 || next >= steps.length - 1) paper.current?.focus({ preventScroll: true })
    setIndex(Math.max(0, Math.min(steps.length - 1, next)))
  }

  function key(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.nativeEvent.isComposing) return
    const sheet = paper.current!
    switch (event.key) {
      case '+': case '=': zoom(index + 1); break
      case '-': zoom(index - 1); break
      case '0': zoom(0); break
      case 'ArrowRight': sheet.scrollLeft += 64; break
      case 'ArrowLeft': sheet.scrollLeft -= 64; break
      case 'ArrowDown': sheet.scrollTop += 64; break
      case 'ArrowUp': sheet.scrollTop -= 64; break
      case 'Home': sheet.scrollTo(0, 0); break
      case 'End': sheet.scrollTo(sheet.scrollWidth, sheet.scrollHeight); break
      default: return
    }
    event.preventDefault()
  }

  return createPortal(
    <dialog className="score-reader" ref={dialog} aria-label="查看谱例" onKeyDown={key}
      style={{ '--score-ratio': ratio > 0 ? ratio : 1 } as CSSProperties}
      onCancel={e => { e.preventDefault(); e.stopPropagation(); close() }}
      onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div className="score-reader-body">
        <header>
          <h2>查看谱例</h2>
          <button type="button" aria-label="关闭大图" onClick={close}><Glyph name="cross" /></button>
        </header>
        <div ref={paper} className="score-paper" role="region" tabIndex={0} aria-label="谱例画面，放大后可拖动或按方向键查看"
          data-zoomed={scale > 1} onScroll={track}
          onPointerDown={e => {
            if (e.pointerType === 'mouse' && e.button === 0 && scale > 1) e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={e => {
            if (e.pointerType !== 'mouse' || !e.currentTarget.hasPointerCapture(e.pointerId)) return
            e.currentTarget.scrollBy(-e.movementX, -e.movementY)
          }}>
          {ratio < 0 ? <p role="alert">暂时无法放大，请关闭后重试。</p> :
            <img src={src} draggable={false} alt="谱例" style={{ width: width || undefined }}
              onLoad={e => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
              onError={() => setRatio(-1)} />}
        </div>
        {scale > 1 && ratio > 0 && <div className="score-guide">
          <button type="button" aria-label="在全图中定位，可用方向键移动" style={{ width: 64 * ratio, aspectRatio: String(ratio) }}
            onClick={e => {
              const sheet = paper.current!
              const rect = e.currentTarget.getBoundingClientRect()
              const x = e.detail ? (e.clientX - rect.left) / rect.width : .5
              const y = e.detail ? (e.clientY - rect.top) / rect.height : .5
              sheet.scrollTo(x * sheet.scrollWidth - sheet.clientWidth / 2, y * sheet.scrollHeight - sheet.clientHeight / 2)
            }}>
            <img src={src} alt="" draggable={false} />
            <span ref={marker} aria-hidden="true" />
          </button>
        </div>}
        <footer>
          <button type="button" aria-label="缩小" disabled={!index} onClick={() => zoom(index - 1)}>−</button>
          <button type="button" aria-label={scale * 100 + '%，还原大小'} onClick={() => zoom(0)}>
            <span aria-live="polite">{scale * 100}%</span>
          </button>
          <button type="button" aria-label="放大" disabled={index === steps.length - 1} onClick={() => zoom(index + 1)}>+</button>
          <p>{scale > 1 ? '拖动查看细节' : '点 ＋ 放大'}</p>
        </footer>
      </div>
    </dialog>, document.body,
  )
}
