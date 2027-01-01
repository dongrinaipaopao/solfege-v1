import { useLayoutEffect, useRef, useState } from 'react'
import { Glyph } from './TheoryLayout'
import { Notation, useNotation } from './Notation'
import { scoreFiles } from './scoreCatalog'

type Pick = (name: string) => void

function ShelfItem({ index, manualCopy, copied, choose }: {
  index: number
  manualCopy: (name: string, field: HTMLInputElement) => void
  copied: string
  choose?: Pick
}) {
  const { name, title } = scoreFiles[index]
  const load = useNotation(name)
  const field = useRef<HTMLInputElement>(null)
  return (
    <li>
      <div className="score-index"><span>{String(index + 1).padStart(2, '0')}</span>{title}</div>
      <div className="import-figure"><Notation load={load} alt={title + '谱例'} /></div>
      <div className="score-copy">
        {choose ? <>
          <code>{name}</code>
          <button type="button" aria-label={'选用 ' + name} disabled={!load.ready} onClick={() => choose(name)}>选用</button>
        </> : <>
          <input aria-label={title + '文件名 ' + (index + 1)} type="text" readOnly value={name} ref={field}
            onFocus={e => e.currentTarget.select()} onClick={e => e.currentTarget.select()} />
          <button type="button" aria-label={'复制 ' + name} onClick={() => manualCopy(name, field.current!)}>
            {copied === name ? <Glyph name="check" size={18} /> : '复制'}
          </button>
        </>}
      </div>
    </li>
  )
}

export function ScoreList({ dismiss, choose }: { dismiss: () => void; choose?: Pick }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [copied, setCopied] = useState('')
  const [manual, setManual] = useState('')
  const request = useRef(0)

  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => { request.current++; el.close() }
  }, [])

  async function copy(name: string, field: HTMLInputElement) {
    const ticket = ++request.current
    setManual('')
    setCopied('')
    try {
      await navigator.clipboard.writeText(name)
      if (ticket === request.current) setCopied(name)
    } catch {
      if (ticket !== request.current) return
      field.focus()
      field.select()
      setManual(name)
    }
  }

  return (
    <dialog className="score-shelf" aria-labelledby="score-shelf-title" ref={dialog}
      onCancel={e => { e.preventDefault(); dismiss() }}
      onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
      <div className="score-shelf-content">
        <header>
          <div>
            <h2 id="score-shelf-title">内置谱例</h2>
            <span>{scoreFiles.length} 张</span>
          </div>
          <button type="button" aria-label="关闭谱例" onClick={dismiss}><Glyph name="cross" /></button>
          <p role="status">
            {choose ? '点击谱例可放大核对。选用前，请确认图与题目、答案相符。'
              : manual ? '已选中文件名。请手动复制，粘贴到 image 列。'
              : copied ? '已复制 ' + copied + '，请粘贴到 image 列。'
                : '复制文件名填入 CSV 的 image 列。纯文字题留空。'}
          </p>
        </header>
        <ul aria-label="谱例文件">
          {scoreFiles.map(({ name }, index) => (
            <ShelfItem key={name} index={index} manualCopy={copy} copied={copied} choose={choose} />
          ))}
        </ul>
      </div>
    </dialog>
  )
}

export function ScoreShelf() {
  const [open, setOpen] = useState(false)
  const entry = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button className="score-entry" type="button" aria-haspopup="dialog" ref={entry}
        onClick={() => { entry.current?.focus({ preventScroll: true }); setOpen(true) }}>
        <Glyph name="book" size={18} />
        <b>内置谱例</b>
        <span>选图填写 image 列</span>
        <Glyph name="next" size={16} />
      </button>
      {open && <ScoreList dismiss={() => setOpen(false)} />}
    </>
  )
}
