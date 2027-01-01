import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ListenPanel } from '../../apps/web/src/listen/ListenPanel'
import { CompareNotes } from './CompareNotes'
import { CHAPTERS } from '../../apps/web/src/theory/chapters'
import { all, blank, byKey, choices, csvFile, download, groups, maxText, progressFile, readProgress, revision, priorityKeys } from './records'
import type { Item, Notes, Note } from './records'
import '../../apps/web/src/listen/listen.css'
import './review.css'

declare const __SCORES__: Record<string, string>
declare const __BRAND__: string

function Score({ name }: { name?: string }) {
  return name ? <figure><img src={__SCORES__[name]} alt="本项谱例" /></figure> : null
}

function Content({ item, part }: { item: Item; part: number }) {
  if (part === 0) return <ListenPanel key={item.key} pair={item.pair} />
  const concept = item.level.concept
  if (part === 1) return (
    <article className="manuscript">
      <h3>概念卡</h3>
      <p className="lead">{concept.definition}</p>
      <Score name={concept.image} />
      <ol>{concept.points.map(line => <li key={line}>{line}</li>)}</ol>
      {concept.example && <><h4>例子</h4><p>{concept.example}</p></>}
      {concept.pitfalls.length > 0 && <><h4>容易错</h4>
        <ul>{concept.pitfalls.map(line => <li key={line}>{line}</li>)}</ul></>}
    </article>
  )
  const q = item.level.questions[part - 2]
  return (
    <article className="manuscript">
      <h3>{item.category}　·　原始顺序</h3>
      <p className="lead">{q.prompt}</p>
      <Score name={q.image} />
      <ol className="options">{q.options.map((label, i) => (
        <li key={i} data-answer={i === q.answer}><b>{'ABCD'[i]}</b>{label}
          {i === q.answer && <strong>登记答案</strong>}</li>
      ))}</ol>
      <h4>解析</h4>
      <p>{q.explanation}</p>
    </article>
  )
}

const pending = (notes: Notes, item: Item) => !notes[item.key] || notes[item.key].status === '待核'
const flagged = (notes: Notes, item: Item) => ['建议修改', '存疑'].includes(notes[item.key]?.status)
function hint(part: number) {
  if (part === 0) return '对照听 A 和 B，核对音高、节奏和图示。慢放与分步听也可以单独检查。'
  if (part === 1) return '请核对定义、适用条件和例子，留意术语与谱例是否一致。'
  return '请核对题意、选项、登记答案与解析，留意是否存在多个合理答案。'
}

function Review() {
  const [index, setIndex] = useState(0)
  const [notes, setNotes] = useState<Notes>({})
  const [message, setMessage] = useState('')
  const [changed, setChanged] = useState(false)
  const [awaitingDownload, setAwaitingDownload] = useState(false)
  const [loading, setLoading] = useState(false)
  const [incoming, setIncoming] = useState<Awaited<ReturnType<typeof readProgress>>>()
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const item = all[index]
  const groupIndex = groups.findIndex(g => g[0].prefix === item.prefix)
  const group = groups[groupIndex]
  const part = group.indexOf(item)
  const chapter = item.prefix[0]
  const note = notes[item.key] ?? blank
  const remaining = all.filter(q => pending(notes, q)).length
  const problems = all.filter(q => flagged(notes, q)).length
  const priorityRemaining = all.filter(q => priorityKeys.has(q.key) && pending(notes, q)).length
  const reviewed = all.length - remaining
  const groupsInChapter = groups.filter(g => g[0].prefix.startsWith(chapter))

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  useEffect(() => {
    if (incoming) dialog.current?.showModal()
  }, [incoming])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 6500)
    return () => window.clearTimeout(timer)
  }, [message])

  function go(target: number) {
    setIndex(target)
    setMessage('')
    requestAnimationFrame(() => {
      title.current?.focus({ preventScroll: true })
      title.current?.scrollIntoView({ block: 'nearest' })
    })
  }
  function samePart(level: number) {
    const target = groups[level][part] ?? groups[level][0]
    go(byKey.get(target.key)!)
  }
  function move(test: (notes: Notes, item: Item) => boolean) {
    for (let offset = 1; offset <= all.length; offset++) {
      const next = (index + offset) % all.length
      if (test(notes, all[next])) return go(next)
    }
  }
  function edit(patch: Partial<Note>) {
    const updated = { ...note, ...patch }
    const next = { ...notes }
    if (!updated.text && updated.status === '待核') delete next[item.key]
    else next[item.key] = updated
    setNotes(next)
    setMessage('')
    setChanged(true)
    setAwaitingDownload(false)
  }
  function save(csv: boolean) {
    try {
      if (csv) {
        download('乐理闯关-复核意见.csv', csvFile(notes), 'text/csv')
        setMessage('已生成 CSV 汇总。下次要接着复核，请另存 JSON。')
      } else {
        download('乐理闯关-复核进度.json', progressFile(notes, item), 'application/json')
        // 浏览器的 click 只发起下载，不能证明文件已经保存到设备。
        setAwaitingDownload(changed)
        setMessage(changed ? '已发起 JSON 下载。文件到手后请确认。' : '已发起 JSON 下载，请检查下载文件。')
      }
    } catch { setMessage('无法生成文件，请检查浏览器下载权限。') }
  }
  function confirmDownload() {
    if (!awaitingDownload) return
    setAwaitingDownload(false)
    setChanged(false)
    setMessage('已确认当前批注的 JSON 文件保存完成。')
  }
  async function open(source: File) {
    setLoading(true)
    setMessage('')
    try {
      const incoming = await readProgress(source)
      setIncoming(incoming)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '读取失败，请重新选择文件。')
    } finally { setLoading(false) }
  }
  function load() {
    if (!incoming) return
    setNotes(incoming.notes)
    setChanged(false)
    setAwaitingDownload(false)
    dialog.current?.close()
    go(incoming.index)
    setMessage('已载入复核进度。')
  }

  return (
    <>
      <header className="mast">
        <div>
          <div className="identity">
            <img src={__BRAND__} alt="" width="42" height="42" />
            <h1>乐理闯关 <span>内容复核</span></h1>
          </div>
          <div className="tools" ref={tools} tabIndex={-1}>
            <input type="file" hidden aria-label="选择个人进度" accept=".json,application/json" ref={file} onChange={event => {
              const source = event.target.files?.[0]
              event.target.value = ''
              if (source) void open(source)
            }} />
            <button disabled={loading} type="button" onClick={() => file.current?.click()}>{loading ? '正在读取' : '载入进度'}</button>
            <button type="button" onClick={() => save(true)}>导出 CSV</button>
            <button className="gold" type="button" onClick={() => save(false)}>保存 JSON</button>
          </div>
        </div>
        {awaitingDownload && <div className="save-confirmation">
          <p>请检查刚下载的复核进度 JSON。若下载被拦截或取消，本页仍保留待保存提醒。</p>
          <button type="button" onClick={confirmDownload}>确认下载完成</button>
        </div>}
      </header>
      <main className="proof">
        <aside className="library" aria-label="复核目录">
          <div className="overview">
            <h2>复核进度</h2>
            <p><b>{reviewed}</b> / {all.length} 项</p>
            <progress max={all.length} value={reviewed} aria-label="已标记进度" />
          </div>
          <div className="filters">
            <button type="button" disabled={!remaining} onClick={() => move(pending)}>待核 {remaining}</button>
            <button type="button" disabled={!problems} onClick={() => move(flagged)}>需讨论 {problems}</button>
          </div>
          <div className="priority-review">
            <button type="button" disabled={!priorityRemaining} onClick={() => move((n, q) => priorityKeys.has(q.key) && pending(n, q))}>
              重点待核 {priorityRemaining} / {priorityKeys.size}
            </button>
            <p>先复核历史审计项，未核条目仍保留待核。</p>
          </div>
          <label className="picker">章节
            <select value={chapter} onChange={event => samePart(groups.findIndex(g => g[0].prefix[0] === event.target.value))}>
              {CHAPTERS.map(c => <option key={c.id} value={c.prefix}>{c.prefix}　{c.name}</option>)}
            </select>
          </label>
          <label className="picker small-choose">关卡
            <select value={groupIndex} onChange={event => samePart(Number(event.target.value))}>
              {groupsInChapter.map(g => <option key={g[0].prefix} value={groups.indexOf(g)}>{g[0].prefix}　{g[0].level.title}</option>)}
            </select>
          </label>
          <nav aria-label="本章关卡">
            {groupsInChapter.map(g => {
              const q = g[0]
              const count = g.filter(entry => !pending(notes, entry)).length
              return <button type="button" key={q.prefix} onClick={() => samePart(groups.indexOf(g))}
                aria-current={q.prefix === item.prefix ? 'page' : undefined}>
                <span>{q.prefix}</span><b>{q.level.title}</b>
                <small aria-label={'已标记 ' + count + ' 项'}>{count}/{g.length}</small>
              </button>
            })}
          </nav>
          <CompareNotes go={go} />
        </aside>
        <section className="workspace" aria-labelledby="entry-title">
          <p className="point">{item.prefix}　·　{item.level.knowledgePoint.slice(5)}</p>
          <h2 id="entry-title" tabIndex={-1} ref={title}>{item.level.title}</h2>
          <nav className="parts" aria-label="本关复核项">{group.map((q, i) =>
            <button key={q.key} type="button" onClick={() => go(byKey.get(q.key)!)} aria-pressed={i === part}
              aria-label={q.category + '，' + (notes[q.key]?.status ?? '待核')}
              data-status={pending(notes, q) ? 'pending' : flagged(notes, q) ? 'flag' : 'clear'}>
              {q.label}
            </button>)}</nav>
          <Content key={item.key} item={item} part={part} />
        </section>
        <section className="memo" aria-labelledby="memo-title">
          <h2 id="memo-title">本项意见</h2>
          <p className="line-id" data-item-key={item.key}>{item.prefix}　/　{item.category}</p>
          {priorityKeys.has(item.key) && <p className="priority-badge">历史审计优先项 · 不是预设结论</p>}
          <p>{hint(part)}</p>
          <div className="status-grid" role="group" aria-label="复核结论">
            {choices.map(status => <button key={status} type="button" aria-pressed={status === note.status}
              onClick={() => edit({ status })}>{status}</button>)}
          </div>
          <label>批注 <span>{note.text.length} / {maxText}</span>
            <textarea maxLength={maxText} value={note.text} aria-label="批注" placeholder="写下具体位置、疑问或修改建议"
              onChange={event => edit({ text: event.target.value })} />
          </label>
          <div className="next-actions">
            <button type="button" className="go" disabled={index === all.length - 1} onClick={() => go(index + 1)}>下一项</button>
            <button type="button" disabled={groupIndex === groups.length - 1} onClick={() => samePart(groupIndex + 1)}>下一关同类</button>
          </div>
          <p className="memory">{changed ? awaitingDownload ? '待确认下载完成；本页仍受未保存保护。' : '有改动待保存。请先下载 JSON 再离开。' : '批注仅在本页。刷新后请载入已保存的 JSON。'}</p>
          <button type="button" className="back-to-tools" onClick={() => {
            tools.current?.focus({ preventScroll: true })
            window.scrollTo(0, 0)
          }}>回到目录与保存</button>
        </section>
      </main>
      <footer className="credit">
        <span>内部校对稿　·　40 组声音对照，40 张概念卡，200 道题</span>
        <span>不记录学生信息　·　版本 {revision}</span>
      </footer>
      <p className="feedback" role="status">{message}</p>
      <dialog ref={dialog} className="import-notes" onClose={() => setIncoming(undefined)} aria-labelledby="load-notes">
        <h2 id="load-notes">载入复核进度？</h2>
        <p>文件里有 {Object.keys(incoming?.notes ?? {}).length} 条标记或批注。载入后会替换本页记录。</p>
        {changed && <p>当前改动尚未确认保存。可取消，先下载并确认 JSON。</p>}
        <div>
          <button type="button" onClick={() => dialog.current?.close()}>取消</button>
          <button type="button" className="gold" onClick={load}>确认载入</button>
        </div>
      </dialog>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Review />)
