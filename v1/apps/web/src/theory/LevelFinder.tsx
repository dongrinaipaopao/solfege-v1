import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { LevelArt, Treasure } from './AtlasArt'
import type { ChapterGroup } from './chapters'
import { indexLessons, lessonFilters, lookup, type LessonFilter, type LookupState } from './levelIndex'
import type { LevelReport } from './report'
import { Glyph } from './TheoryLayout'
import './finder.css'

interface FinderProps {
  initial: LookupState
  restoreId?: string
  groups: ChapterGroup[]
  byLevel: ReadonlyMap<string, LevelReport>
  mistakes: readonly { levelId: string }[]
  due: readonly { levelId: string }[]
  onChoose: (event: MouseEvent, id: string, state: LookupState) => void
  onClose: () => void
}

const BATCH = 40
const filters = Object.keys(lessonFilters) as LessonFilter[]

export default function LevelFinder({ initial, restoreId, groups, byLevel, mistakes, due, onChoose, onClose }: FinderProps) {
  const modal = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState(initial.query)
  const [filter, setFilter] = useState(initial.filter)
  const { key } = useLocation()
  const index = useMemo(() => indexLessons(
    groups.flatMap(g => g.levels).map(level => byLevel.get(level.id)!), mistakes, due,
  ), [groups, byLevel, mistakes, due])
  const results = useMemo(() => lookup(index, query, filter), [index, query, filter])
  const [count, setCount] = useState(() =>
    Math.max(BATCH, results.findIndex(r => r.item.level.id === restoreId) + 1))

  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    const rows = list.current?.querySelectorAll('a') ?? []
    const previous = Array.from(rows).find(link => link.dataset.level === restoreId)
    if (previous) {
      previous.focus({ preventScroll: true })
      previous.scrollIntoView({ block: 'center' })
    } else input.current?.focus({ preventScroll: true })
    return () => dialog.close()
  }, [restoreId])

  function edit(next: string, group: LessonFilter) {
    setQuery(next)
    setFilter(group)
    setCount(BATCH)
    if (list.current) list.current.scrollTop = 0
  }
  function clear(all: boolean) {
    edit('', all ? 'all' : filter)
    input.current?.focus()
  }
  function move(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return
    const source = event.target
    if (!(source === input.current || source instanceof HTMLAnchorElement)) return
    const links = Array.from(list.current?.querySelectorAll('a') ?? [])
    if (!links.length) return
    if (source === input.current && event.key === 'Enter') {
      event.preventDefault()
      if (results.length === 1) links[0].click()
      else links[0].focus()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const current = source instanceof HTMLAnchorElement ? links.indexOf(source) : -1
      const target = current + (event.key === 'ArrowDown' ? 1 : -1)
      if (target < 0) input.current?.focus()
      else if (target === links.length && target < results.length) list.current?.querySelector('button')?.focus()
      else links[Math.min(target, links.length - 1)].focus()
    }
  }

  return (
    <dialog ref={modal} className="lesson-finder" aria-labelledby="find-heading" onKeyDown={move}
      onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="finder-paper">
        <header>
          <h2 id="find-heading"><Treasure name="compass" />查找知识点</h2>
          <button type="button" onClick={onClose} aria-label="关闭查找"><Glyph name="cross" size={22} /></button>
        </header>
        <div className="finder-tools">
          <div className="finder-field">
            <Glyph name="search" size={20} />
            <input ref={input} type="search" value={query} maxLength={80}
              aria-label="编号、关卡名或概念" placeholder="试试 C-01、附点" autoComplete="off" enterKeyHint="search"
              onChange={e => edit(e.currentTarget.value, filter)} />
            {query && <button type="button" aria-label="清除查找文字" onClick={e => { e.preventDefault(); clear(false) }}>
              <Glyph name="cross" size={16} />
            </button>}
          </div>
          <select aria-label="筛选关卡" value={filter} onChange={e => edit(query, e.currentTarget.value as LessonFilter)}>
            {filters.filter(f => f === filter || f !== 'custom' || index.some(row => row.filters.includes(f))).map(f =>
              <option key={f} value={f}>{lessonFilters[f]}</option>)}
          </select>
        </div>
        <div className="find-count">
          <span role="status">找到 {results.length} 关</span>
          <span>{filter === 'weak' ? '练过但还未掌握' : '匹配关卡与概念卡'}</span>
          <small>↑ ↓ 选择　回车进入　Esc 关闭</small>
        </div>
        <div className="finder-list" role="region" aria-label="匹配的关卡" ref={list}>
          {results.length === 0 ? (
            <div className="finder-empty">
              <Treasure name="sail" />
              <strong>没有找到匹配的关卡</strong>
              <p>试试更短的词，或换一个筛选条件。</p>
              <button type="button" onClick={() => clear(true)}>查看全部关卡</button>
            </div>
          ) : results.slice(0, count).map(({ item: { level, mastery }, chapter, filters: kinds, code, excerpt }) => (
            <Link key={level.id} data-level={level.id} data-chapter={chapter.id}
              to={'/theory/' + encodeURIComponent(level.id)} state={{ fromFinder: key }}
              onClick={event => onChoose(event, level.id, { query, filter })}>
              <LevelArt level={level} />
              <span className="finder-name">
                <em>{kinds.includes('custom') ? '自编题 · ' + level.knowledgePoint : code + ' · ' + chapter.name}</em>
                <strong>{level.title}</strong>
                {excerpt && <small>{excerpt}</small>}
              </span>
              <span className="finder-progress">
                {kinds.includes('wrong') ? <b>待订正</b> : kinds.includes('due') ? <b>到期回顾</b> : null}
                {mastery.answered ? `掌握度 ${mastery.percent}%` : '未练过'}
              </span>
              <Glyph name="next" size={15} />
            </Link>
          ))}
          {results.length > count && <button type="button" className="finder-more" onClick={() => {
            setCount(count + BATCH)
            requestAnimationFrame(() => list.current?.querySelectorAll('a')[count]?.focus())
          }}>显示更多关卡</button>}
        </div>
      </div>
    </dialog>
  )
}
