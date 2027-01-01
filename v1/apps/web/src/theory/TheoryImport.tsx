import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LevelArt, Treasure } from './AtlasArt'
import { ReadOnlyNotation } from './Notation'
import { ScoreShelf } from './ScoreShelf'
import { ScoreRepair } from './ScoreRepair'
import { Glyph } from './TheoryLayout'
import { CSV_TEMPLATE, previewImport, type ImportPreview } from './import'
import { CUSTOM_LEVELS_KEY, loadCustomLevels, removeCustomLevel, restoreCustomLevel } from './customLevels'
import { commitImport, prepareImport, type ImportPlan } from './importPlan'
import { readProgressSource } from './storage'
import type { TheoryLevel } from './types'

function progressForImport() {
  const { progress, issue } = readProgressSource()
  if (issue) throw new Error('暂时无法核对已有成绩。请在学习报告检查本机记录后再导入。')
  return progress
}

const TEMPLATE_HREF = `data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFF' + CSV_TEMPLATE)}`
const ACTION = { add: '新关卡', update: '更新', copy: '另存新关', same: '已存在' }
const primary = 'mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-control bg-primary px-4 text-body font-semibold text-white'
const secondary = 'inline-flex min-h-11 items-center justify-center rounded-control border border-line bg-card px-4 text-body text-blue'

function PreviewLevel({ item }: { item: ImportPlan['items'][number] }) {
  const [expanded, setExpanded] = useState(false)
  const { level, action, source } = item
  return (
    <li className="import-item">
      <details onToggle={event => setExpanded(event.currentTarget.open)}>
        <summary>
          <span><b>{level.title}</b> · {level.questions.length} 题
            <small>{source.id !== level.id && source.id.slice(7) + ' → '}{level.id.slice(7)}</small>
          </span>
          <em>{ACTION[action]}</em><Glyph name="next" size={15} />
        </summary>
        {expanded && <ol>
          {level.questions.map(q => (
            <li key={q.id}>
              <b>{q.prompt}</b>
              {q.image && <div className="import-figure"><ReadOnlyNotation image={q.image} /></div>}
              <p>答案　{q.options[q.answer]}</p>
              {q.explanation && <p>{q.explanation}</p>}
            </li>
          ))}
        </ol>}
      </details>
    </li>
  )
}

function Contents({ plan }: { plan: ImportPlan }) {
  const copies = plan.items.some(item => item.action === 'copy')
  return (
    <>
      {copies && <p className="import-conflict">
        同编号关卡已有练习或课表记录，原题不一致。另存新关会保留原来的进度。
      </p>}
      <ul>
        {plan.items.map(item => <PreviewLevel item={item} key={item.level.id} />)}
      </ul>
    </>
  )
}

export function TheoryImport() {
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [custom, setCustom] = useState(() => loadCustomLevels())
  const [removed, setRemoved] = useState<{ level: TheoryLevel; index: number }>()
  const [reading, setReading] = useState(false)
  const request = useRef(0)

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === CUSTOM_LEVELS_KEY || !event.key) setCustom(loadCustomLevels())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function edit(value: string) {
    request.current++
    setReading(false)
    setText(value)
    setPreview(null)
    setPlan(null)
    setMessage('')
    setError('')
  }

  function fail(reason: unknown) {
    setMessage('')
    setError(reason instanceof Error ? reason.message : '题库未写入，请重新校验。')
    setCustom(loadCustomLevels())
  }

  function analyze() {
    setMessage('')
    setError('')
    setPlan(null)
    const next = previewImport(text)
    setPreview(next)
    if (next.errors.length) return
    try {
      setPlan(prepareImport(next.levels, progressForImport()))
    } catch (reason) { fail(reason) }
  }

  function doImport() {
    if (!preview || !plan || preview.errors.length || reading) return
    try {
      const next = commitImport(plan, progressForImport())
      const changed = plan.items.filter(item => item.action !== 'same')
      const count = changed.reduce((sum, item) => sum + item.level.questions.length, 0)
      setCustom(next)
      edit('')
      setMessage(changed.length
        ? `已导入 ${changed.length} 关、${count} 题` + (changed.length < plan.items.length ? '，未重复写入相同关卡。' : '')
        : '题库已包含这些题目，无需重复导入。')
    } catch (reason) { fail(reason) }
  }

  async function readFile(file: File) {
    const id = ++request.current
    setReading(true)
    setError('')
    setMessage('')
    try {
      const source = await file.text()
      if (id === request.current) edit(source)
    } catch {
      if (id === request.current) setError('文件未能读取，原文已保留。可以重选文件或直接粘贴。')
    } finally {
      if (id === request.current) setReading(false)
    }
  }

  function remove(level: TheoryLevel, index: number) {
    try {
      setCustom(removeCustomLevel(level.id, level))
      setRemoved({ level, index })
      setMessage(`已删除「${level.title}」，历史成绩已保留。`)
      setError('')
    } catch (reason) { fail(reason) }
  }

  function undo() {
    if (!removed) return
    try {
      setCustom(restoreCustomLevel(removed.level, removed.index))
      setMessage(`已恢复「${removed.level.title}」`)
      setRemoved(undefined)
      setError('')
    } catch (reason) { fail(reason) }
  }

  return (
    <main className="import-page mx-auto max-w-[900px] px-4 py-6">
      <header className="postcard import-cover">
        <p className="postcard-kicker"><Treasure name="bag" />我的题库</p>
        <h1>题库导入</h1>
        <p className="import-info">把自己的练习题做成关卡。按模板另存为 CSV，题目和进度都留在本机。</p>
      </header>
      <ScoreRepair levels={custom} onSaved={setCustom} getProgress={progressForImport} />
      <div className="import-tools">
        <a href={TEMPLATE_HREF} download="theory-questions-template.csv" className={secondary}>
          <Glyph name="paper" size={18} />下载 CSV 模板
        </a>
        <label className={secondary + ' cursor-pointer'}>
          <Glyph name="upload" size={18} />选择 CSV 文件
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void readFile(file)
          }} />
        </label>
      </div>
      <ScoreShelf />
      <div className="import-label">
        <label htmlFor="csv-text">或者直接粘贴</label>
        {!text.trim() && <button type="button" onClick={() => edit(CSV_TEMPLATE)}>填入示例</button>}
      </div>
      <textarea id="csv-text" value={text} onChange={event => edit(event.target.value)}
        rows={5} spellCheck={false} placeholder="第一行放表头，下面每行一道题。&#10;可以先点「填入示例」看看格式。"
        className="w-full rounded-control border border-line bg-card p-3 font-mono text-caption text-ink" />
      <button type="button" onClick={analyze} disabled={!text.trim() || reading} className={primary}>
        {reading ? '正在读取文件…' : '校验并预览'}
      </button>
      {error && <p role="alert" className="import-error">{error}</p>}
      {message && <p role="status" className="import-receipt"><Glyph name="check" size={17} />{message}</p>}
      {preview && (
        <section data-valid={!preview.errors.length} className="import-preview mt-4 rounded-card border border-line bg-card p-4"
          aria-label="题库预览" aria-live="polite">
          <p className="text-body font-semibold">{preview.levels.length} 关 · {preview.questionCount} 题</p>
          {preview.errors.length > 0 ? (
            <>
              <p className="mt-1 text-caption text-muted">{preview.errors.length} 个问题，请修正后重新校验。</p>
              <ul className="mt-2 space-y-1">
                {preview.errors.slice(0, 10).map((issue, i) => (
                  <li key={i} className="text-caption text-ink">
                    {issue.row > 0 && `第 ${issue.row} 行：`}{issue.message}
                  </li>
                ))}
              </ul>
              {preview.errors.length > 10 && <p className="mt-1 text-caption text-muted">还有 {preview.errors.length - 10} 条未显示</p>}
            </>
          ) : plan && (
            <>
              <p className="mt-1 text-caption text-muted">点开关卡，核对题目与答案。</p>
              <Contents plan={plan} />
              <button type="button" onClick={doImport} disabled={reading} className={primary}>
                {plan.items.some(item => item.action === 'copy') ? '另存冲突关卡并导入'
                  : plan.items.every(item => item.action === 'same') ? '确认已有题库'
                    : `导入这 ${preview.questionCount} 题`}
              </button>
            </>
          )}
        </section>
      )}
      {(custom.length > 0 || removed) && (
        <section className="import-shelf">
          <div>
            <h2>已导入 · {custom.length} 关</h2>
            {removed && <button type="button" onClick={undo}>撤销删除</button>}
          </div>
          {custom.map((level, index) => (
            <div key={level.id} className="shelf-row">
              <Link to={`/theory/${encodeURIComponent(level.id)}`}>
                <LevelArt level={level} />
                <span>{level.title}<small>{level.id.slice(7)} · {level.questions.length} 题</small></span>
                <Glyph name="next" size={16} />
              </Link>
              <button type="button" onClick={() => remove(level, index)} title={`删除${level.title}`}>删除</button>
            </div>
          ))}
        </section>
      )}
      <Link to="/theory" className="mt-4 inline-flex min-h-11 items-center text-body text-blue">
        去知识点列表 <Glyph name="next" size={14} />
      </Link>
    </main>
  )
}
