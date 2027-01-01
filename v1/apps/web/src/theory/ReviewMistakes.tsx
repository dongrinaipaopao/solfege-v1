import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LevelArt } from './AtlasArt'
import { chapterFor, CHAPTERS, CUSTOM_CHAPTER } from './chapters'
import { ReadOnlyNotation } from './Notation'
import { Glyph } from './TheoryLayout'
import type { WrongEntry } from './review'
import type { TheoryLevel } from './types'

const PAGE_SIZE = 8

function Correction({ entry, level, hidden, practice }: {
  entry: WrongEntry
  level: TheoryLevel
  hidden: boolean
  practice: () => void
}) {
  const [open, setOpen] = useState(false)
  const { question } = entry
  return (
    <article className="correction" data-chapter={chapterFor(level).id}>
      <p className="mistake-topic"><LevelArt level={level} />{entry.levelTitle}</p>
      <h3>{question.prompt}</h3>
      {question.image && (
        <div className="mt-3 overflow-hidden rounded-control border border-line bg-white p-2">
          <ReadOnlyNotation image={question.image} className="mx-auto block h-auto w-auto max-w-full" />
        </div>
      )}
      {hidden && (
        <button type="button" className="reveal-mistake" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '收起答案与解析' : '看答案与解析'} <Glyph name={open ? 'up' : 'next'} size={15} />
        </button>
      )}
      {(!hidden || open) && (
        <>
          <p className="mt-3 text-body text-blue">正确答案：{question.options[question.answer]}</p>
          <p className="mt-1 text-body leading-relaxed text-muted">{question.explanation}</p>
        </>
      )}
      <footer>
        <button type="button" onClick={practice}><Glyph name="play" size={14} />只练这题</button>
        <Link to={`/theory/${encodeURIComponent(entry.levelId)}`}>回这一关重练 <Glyph name="next" size={14} /></Link>
      </footer>
    </article>
  )
}

export function useMistakeFilters() {
  const [chapter, setChapter] = useState('')
  const [hidden, setHidden] = useState(false)
  const [limit, setLimit] = useState(PAGE_SIZE)
  return { chapter, setChapter, hidden, setHidden, limit, setLimit }
}

export function ReviewMistakes({ entries, levels, needsAction, practice, filters }: {
  entries: WrongEntry[]
  levels: readonly TheoryLevel[]
  needsAction: boolean
  practice: (items: WrongEntry[]) => void
  filters: ReturnType<typeof useMistakeFilters>
}) {
  const { chapter, setChapter, hidden, setHidden, limit, setLimit } = filters
  const byId = new Map(levels.map(level => [level.id, level]))
  const chapterId = (entry: WrongEntry) => chapterFor(byId.get(entry.levelId)!).id
  const counts = new Map<string, number>()
  for (const item of entries) {
    const key = chapterId(item)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const active = counts.has(chapter) ? chapter : ''
  const selected = active ? entries.filter(item => chapterId(item) === active) : entries
  return (
    <section className="mistake-list" aria-labelledby="mistake-list-title">
      <div className="mistake-toolbar">
        <h2 id="mistake-list-title">待订正 <span aria-live="polite">{selected.length} 题</span></h2>
        <div className="mistake-options">
          {counts.size > 1 && (
            <select aria-label="按章节筛选" value={active} onChange={event => {
              setChapter(event.target.value)
              setLimit(PAGE_SIZE)
            }}>
              <option value="">全部章节</option>
              {[...CHAPTERS, CUSTOM_CHAPTER].map(ch => counts.has(ch.id) && (
                <option key={ch.id} value={ch.id}>{ch.name} · {counts.get(ch.id)} 题</option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => setHidden(!hidden)}>{hidden ? '显示答案' : '遮住答案'}</button>
        </div>
        {(needsAction || active) && (
          <button type="button" onClick={() => practice(selected)} className="practice-set">
            <Glyph name="play" size={14} />{active ? '只练本章' : '只练错题'}
          </button>
        )}
      </div>
      <div className="mistake-grid">
        {selected.slice(0, limit).map(item => (
          <Correction key={JSON.stringify([item.levelId, item.question.id, item.lastWrongAt, hidden])}
            entry={item} level={byId.get(item.levelId)!} hidden={hidden} practice={() => practice([item])} />
        ))}
      </div>
      {selected.length > limit && (
        <button type="button" className="more-mistakes" onClick={() => setLimit(limit + PAGE_SIZE)}>
          展开更多 · 还有 {selected.length - limit} 题
        </button>
      )}
    </section>
  )
}
