import { useMemo, useRef, useState } from 'react'
import { all, byKey, compare, download, readProgress } from './records'
import type { Draft } from './records'

/** 汇总只读取选中的文件。即使有未保存的个人意见，也不会混入或被替换。 */
export function CompareNotes({ go }: { go: (index: number) => void }) {
  const popup = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const report = useMemo(() => compare(drafts), [drafts])

  async function add(files: File[]) {
    if (!files.length) return
    setLoading(true)
    setMessage('')
    const incoming: Draft[] = []
    try {
      for (const file of files) {
        const { notes } = await readProgress(file)
        incoming.push({ name: file.name, notes })
      }
      setDrafts(previous => previous.concat(incoming))
    } catch (e) {
      const reason = e instanceof Error ? e.message : '无法读取文件。'
      setMessage('本批未添加。' + files[incoming.length].name + '　' + reason)
    } finally { setLoading(false) }
  }

  function exportFiles() {
    try {
      download('乐理闯关-多人意见对照.csv', report.csv(), 'text/csv')
      setMessage('已生成对照表。列号与下方稿件顺序一致，请确认下载完成。')
    } catch { setMessage('无法生成文件，请检查浏览器下载权限。') }
  }

  return (
    <>
      <button type="button" className="compare-open" aria-haspopup="dialog" onClick={() => popup.current?.showModal()}>
        多人意见汇总{drafts.length ? ' · ' + drafts.length + ' 份' : ''}
      </button>
      <dialog ref={popup} className="comparison" aria-labelledby="compare-title">
        <header>
          <h2 id="compare-title">多人意见汇总</h2>
          <button type="button" onClick={() => popup.current?.close()}>关闭汇总</button>
        </header>
        <p>添加同一版本的复核 JSON，每人选一份最新稿。汇总只读选中的文件，不会替换本页批注。</p>
        <input type="file" hidden multiple ref={input} accept=".json,application/json" onChange={e => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          void add(files)
        }} />
        <div className="compare-actions">
          <button type="button" disabled={loading} onClick={() => input.current?.click()}>
            {loading ? '正在读取' : '添加稿件'}
          </button>
          <button type="button" disabled={loading || drafts.length < 2} onClick={exportFiles}>下载对照表</button>
        </div>
        <p className="compare-notice" role="status">{message}</p>
        {drafts.length > 0 && <>
          <ol>{drafts.map(({ name, notes }, i) => (
            <li key={i}>
              <span>稿件 {i + 1}　{name} · {Object.keys(notes).length} 条记录</span>
              <button type="button" disabled={loading} aria-label={'移除稿件 ' + (i + 1)} onClick={() => {
                setDrafts(drafts.filter((_, index) => index !== i))
                setMessage('')
              }}>移除</button>
            </li>
          ))}</ol>
          <p>请核对稿件顺序。CSV 按序号分列，不含文件名。移除、刷新或关闭页面不会更改原文件。</p>
        </>}
        {drafts.length > 1 && <>
          <h3>已标记 {report.marked} / {all.length} 项　·　结论不同 {report.conflicts} 项</h3>
          <p>下方列出有异议或写过批注的条目。已标记表示至少一份稿件给出结论。</p>
          {report.discussion.map(({ item, notes, hint }) => (
            <details key={item.key}>
              <summary>{item.prefix}　{item.category} · {hint}</summary>
              <p>{item.intro}</p>
              {notes.map((n, i) => (
                <p key={i} className="compare-quote"><b>稿件 {i + 1} · {n.status}</b>{n.text && '　' + n.text}</p>
              ))}
              <button type="button" onClick={() => {
                popup.current?.close()
                go(byKey.get(item.key)!)
              }}>查看原项</button>
            </details>
          ))}
        </>}
      </dialog>
    </>
  )
}
