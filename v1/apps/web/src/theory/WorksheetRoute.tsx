import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { lastMockReview } from './backup'
import { mockMistakes, mockPaperItems, type StudyItem } from './mockStudy'
import { CHAPTERS, CUSTOM_CHAPTER } from './chapters'
import { allLevels } from './levels'
import { MissingFigure, prepareFigures } from './paperFigures'
import { loadProgress } from './storage'
import { Glyph } from './TheoryLayout'
import { useStudyRefresh } from './useStudyRefresh'
import { paperHTML, selectedForPaper, worksheetItems, type SheetItem } from './worksheet'
import { WorksheetPaper } from './WorksheetPaper'
import paperStyle from './work-paper.css?inline'
import './worksheet.css'

const chapters = [...CHAPTERS, CUSTOM_CHAPTER]
const sourceLabels = { due: '到期回顾', wrong: '待订正', mock: '模考错题' }
const allSelected = new Set<string>()
const currentItems = () => worksheetItems(loadProgress(), new Date(), allLevels())

function useFigures(items: SheetItem[]) {
  const names = JSON.stringify([...new Set(items.flatMap(i => i.question.image ? [i.question.image] : []))].sort())
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<{ names: string; figures?: Map<string, string>; missing?: string }>()
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const timer = window.setTimeout(() => controller.abort(), 12_000)
    const sources = (JSON.parse(names) as string[]).map(image => ({ image }))
    prepareFigures(sources, controller.signal).then(async figures => {
      await Promise.all(Array.from(figures, async ([name, src]) => {
        const image = new Image()
        image.src = src
        try { await image.decode() }
        catch { throw new MissingFigure(name) }
      }))
      if (active) setResult({ names, figures })
    }).catch(error => {
      if (active) setResult({ names, missing: error instanceof MissingFigure ? error.image : undefined })
    }).finally(() => window.clearTimeout(timer))
    return () => {
      active = false
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [names, attempt])
  const current = result?.names === names ? result : undefined
  return {
    figures: current?.figures, error: Boolean(current && !current.figures), missing: current?.missing,
    reload: () => { setResult(undefined); retry(count => count + 1) },
  }
}

function PickList({ items, excluded, setExcluded }: {
  items: SheetItem[]
  excluded: ReadonlySet<string>
  setExcluded: (value: Set<string>) => void
}) {
  const [open, setOpen] = useState(() => window.matchMedia('(min-width: 880px)').matches)
  const [limit, setLimit] = useState(30)
  function keepFirst(amount: number) {
    const next = new Set(excluded)
    items.forEach(({ key }, i) => { if (i < amount) next.delete(key); else next.add(key) })
    setExcluded(next)
  }
  return (
    <div className="sheet-choices">
      <button type="button" className="sheet-expand" aria-expanded={open} aria-controls="sheet-list" onClick={() => setOpen(!open)}>
        逐题勾选 <Glyph name="up" size={16} />
      </button>
      <div hidden={!open} id="sheet-list">
        <div className="sheet-check-actions">
          <button type="button" onClick={() => keepFirst(items.length)}>全选</button>
          {items.length > 10 && <button type="button" onClick={() => keepFirst(10)}>选前 10 题</button>}
          <button type="button" onClick={() => keepFirst(0)}>清空</button>
        </div>
        <div className="sheet-checks">
          {items.slice(0, limit).map(({ key, question, kind, reference }) => (
            <label key={key}>
              <input type="checkbox" checked={!excluded.has(key)} onChange={event => {
                const next = new Set(excluded)
                if (event.target.checked) next.delete(key)
                else next.add(key)
                setExcluded(next)
              }} />
              <span><small>{reference} · {sourceLabels[kind]}{question.image && ' · 有谱例'}</small>{question.prompt}</span>
            </label>
          ))}
          {items.length > limit && <button type="button" onClick={() => setLimit(limit + 30)}>继续展开 · 还有 {items.length - limit} 题</button>}
        </div>
      </div>
    </div>
  )
}

function Worksheet({ items, refresh, read = currentItems }: {
  items: SheetItem[]; refresh: () => void; read?: () => SheetItem[]
}) {
  const [chapter, setChapter] = useState('')
  const [kind, setKind] = useState<SheetItem['kind'] | ''>('')
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(allSelected)
  const [solutions, setSolutions] = useState(false)
  const [feedback, setFeedback] = useState('')
  const preview = useRef<HTMLDivElement>(null)
  const byChapter = items.filter(item => !chapter || item.chapter === chapter)
  const available = selectedForPaper(byChapter, '', kind, allSelected)
  const chosen = selectedForPaper(available, '', '', excluded)
  const { figures, error, missing, reload } = useFigures(chosen)
  const unavailable = missing ? chosen.filter(item => item.question.image === missing) : []
  const canOutput = chosen.length > 0 && Boolean(figures)
  const choices = chapters.filter(ch => items.some(item => item.chapter === ch.id))
  const due = byChapter.filter(i => i.kind === 'due').length

  function output(action: 'print' | 'save') {
    if (JSON.stringify(items) !== JSON.stringify(read())) { refresh(); return }
    const paper = preview.current?.querySelector<HTMLElement>('.work-paper')
    if (!canOutput || !paper) return
    if (Array.from(paper.querySelectorAll('img')).some(img => !img.complete || !img.naturalWidth)) {
      setFeedback('谱例还没显示完整，请稍后再试。')
      return
    }
    try {
      if (action === 'print') {
        window.print()
        return
      }
      const file = new Blob([paperHTML(paper, paperStyle, solutions)], { type: 'text/html;charset=utf-8' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = `乐理练习单-${chosen.length}题${solutions ? '-含答案' : ''}.html`
      window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
      link.click()
      setFeedback('已生成网页文件，可用浏览器离线打开。')
    } catch {
      setFeedback(action === 'print' ? '当前浏览器未能打开打印，请先下载。' : '未能生成文件，可用浏览器的打印功能保存。')
    }
  }

  return (
    <div className="sheet-desk">
      <aside className="sheet-tools" aria-label="选题和输出" onChange={() => setFeedback('')}>
        <h2>选题范围 <span aria-live="polite">已选 {chosen.length} / {available.length} 题</span></h2>
        {choices.length > 1 && (
          <select aria-label="章节范围" value={chapter} onChange={event => { setChapter(event.target.value); setKind('') }}>
            <option value="">全部章节</option>
            {choices.map(ch => <option value={ch.id} key={ch.id}>{ch.name} · {items.filter(i => i.chapter === ch.id).length} 题</option>)}
          </select>
        )}
        {due > 0 && due < byChapter.length && (
          <div className="sheet-sources" role="group" aria-label="题目来源">
            {(['', 'due', 'wrong'] as const).map(key => (
              <button type="button" key={key} aria-pressed={key === kind}
                onClick={() => { setKind(key); setFeedback('') }}>{key ? sourceLabels[key] : '全部'}</button>
            ))}
          </div>
        )}
        <PickList items={available} excluded={excluded} setExcluded={next => { setExcluded(next); setFeedback('') }} />
        <label className="sheet-solutions">
          <input type="checkbox" checked={solutions} onChange={event => setSolutions(event.target.checked)} />
          文末附答案与解析
        </label>
        <p className="sheet-note" data-warning={solutions}>
          {solutions ? '打印和下载都会附答案，分享前请确认。' : '只输出当前范围内勾选的题，不带作答记录。'}
        </p>
        <div className="sheet-actions">
          <button type="button" disabled={!canOutput} onClick={() => output('save')}><Glyph name="upload" size={16} />下载练习单</button>
          <button type="button" disabled={!canOutput} onClick={() => output('print')}>打印</button>
        </div>
        <p className="sheet-result" role="status">{feedback}</p>
      </aside>
      <div className="sheet-preview" ref={preview}>
        {!chosen.length ? <p className="sheet-notice" role="status">还没选题。请勾选要练的题目。</p>
          : error ? <div className="sheet-notice" role="alert">
            <p>{unavailable.length ? unavailable.map(i => i.reference).join('、') + ' 的谱例未能载入。' : '有谱例未能载入。'}</p>
            <button type="button" onClick={reload}>重试加载谱例</button>
            {unavailable.length > 0 && (
              <button type="button" onClick={() => {
                setExcluded(new Set([...excluded, ...unavailable.map(i => i.key)]))
                setFeedback('')
              }}>暂不选缺图题</button>
            )}
          </div>
          : figures ? <WorksheetPaper questions={chosen.map(i => i.question)} figures={figures} solutions={solutions} />
          : <p className="sheet-notice" role="status">正在准备谱例…</p>}
      </div>
    </div>
  )
}

/** 与错题本共用选题、打印和下载。模考未经保存时，纸面只取本次交卷的题。 */
export function MockWorksheet({ questions, chapter, saved, onBack }: {
  questions: StudyItem[]; chapter?: string; saved: boolean; onBack: () => void
}) {
  const refresh = useStudyRefresh()
  const heading = useRef<HTMLHeadingElement>(null)
  const items = mockPaperItems(questions)
  const read = () => {
    if (!saved) return items
    const latest = lastMockReview()
    return latest ? mockPaperItems(mockMistakes(latest, chapter)) : []
  }
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [])
  return (
    <div className="worksheet-page exam-sheet">
      <style>{paperStyle}</style>
      <div className="sheet-heading">
        <button type="button" onClick={onBack}><Glyph name="next" size={15} />返回模考成绩</button>
        <h1 ref={heading} tabIndex={-1}>模考错题练习单</h1>
        <p>只选本卷错题，不带原卷成绩和你的选择。{!saved && '成绩尚未保存，完成后请返回重试。'}</p>
      </div>
      {JSON.stringify(items) === JSON.stringify(read())
        ? <Worksheet items={items} read={read} refresh={refresh} />
        : <div className="sheet-notice" role="alert">本机模考记录已更改，请从模拟卷重新进入。</div>}
    </div>
  )
}

export default function WorksheetRoute() {
  const refresh = useStudyRefresh()
  const latest = currentItems()
  const [items, setItems] = useState(latest)
  const heading = useRef<HTMLHeadingElement>(null)
  return (
    <main className="worksheet-page">
      <style>{paperStyle}</style>
      <header className="sheet-heading">
        <Link to="/theory/review"><Glyph name="next" size={15} />返回错题本</Link>
        <h1 ref={heading} tabIndex={-1}>制作练习单</h1>
        <p>选几道题，留到纸上练。纸上作答不计分，也不会移出错题。</p>
      </header>
      {JSON.stringify(items) !== JSON.stringify(latest) ? (
        <div className="sheet-notice" role="alert">
          <p>题目已更新，请重新核对要练的题目。</p>
          <button type="button" onClick={() => { setItems(currentItems()); heading.current?.focus() }}>重新选题</button>
        </div>
      ) : items.length > 0 ? <Worksheet items={items} refresh={refresh} /> : (
        <div className="sheet-notice">
          <p>现在没有待订正或到期回顾的题。</p>
          <Link to="/theory">去练一关 <Glyph name="next" /></Link>
        </div>
      )}
    </main>
  )
}
