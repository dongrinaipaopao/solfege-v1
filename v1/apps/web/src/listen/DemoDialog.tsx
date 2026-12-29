import { useId, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Glyph } from '../theory/TheoryLayout'
import { lessonPair } from './examples'
import { ListenPanel } from './ListenPanel'
import './listen.css'

interface Props {
  levelId: string
  title: string
  onClose: () => void
}

export default function DemoDialog({ levelId, title, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const pair = lessonPair(levelId)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return createPortal(
    <dialog className="listen-dialog" aria-labelledby={heading} ref={ref}
      onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div>
        <header>
          <div>
            <p><Glyph name="listen" size={16} />声音示范</p>
            <h2 id={heading}>{title}</h2>
          </div>
          <button type="button" aria-label="关闭声音示范" onClick={onClose}><Glyph name="cross" size={21} /></button>
        </header>
        {pair ? <ListenPanel pair={pair} /> : <p>此关还没有声音示范。</p>}
      </div>
    </dialog>, document.body,
  )
}
