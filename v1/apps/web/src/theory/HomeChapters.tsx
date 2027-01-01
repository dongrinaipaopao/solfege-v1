import { lazy, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { ChapterGroup } from './chapters'
import { ChapterMemory } from './ChapterSession'
import type { LookupState } from './levelIndex'
import { displayPercent, hasMastered } from './review'
import type { LevelReport } from './report'
import { LevelArt } from './AtlasArt'
import { Glyph } from './TheoryLayout'

const LevelFinder = lazy(() => import('./LevelFinder'))

interface HomeChaptersProps {
  groups: ChapterGroup[]
  byLevel: ReadonlyMap<string, LevelReport>
  mistakes: readonly { levelId: string }[]
  due: readonly { levelId: string }[]
}

const signs: Record<string, string> = {
  notation: 'M14 23c-6-2-2-10 3-7 4 3 0 10-5 9-7-1-8-8-3-13 4-4 12-9 6-11-6 5 3 21 0 27-1 3-7 1-5-1',
  rhythm: 'M3 13v6m5-11v16M13 4v24m5-20v16m5-11v6',
  interval: 'M9 22V10m13 7V5M9 22a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Zm13-5a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Z',
  chord: 'M2 7h22v18H2z M9 7v18m8-18v18 M7 7v10h4V7m4 0v10h4V7',
  mode: 'M2 23h6v-5h6v-6h6V7h4',
  custom: 'M3 8h20v17H3zM8 4h11m-6 8v9m-4-4.5h8',
}

function ChapterSign({ id }: { id: string }) {
  return (
    <svg aria-hidden="true" width="22" height="25" viewBox="0 0 26 32" fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={signs[id]} />
    </svg>
  )
}

/** Keep all levels addressable. The chapter rail jumps to the heading and opens it if needed. */
export function HomeChapters({ groups, byLevel, mistakes, due }: HomeChaptersProps) {
  const memory = useContext(ChapterMemory)
  const { key, pathname, state } = useLocation()
  const [previous] = useState(() => {
    const place = memory?.current
    return place && (place.key === key || place.key === state?.returnToFinder) ? place : null
  })
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(previous?.collapsed ?? {})
  const [active, setActive] = useState(groups[0]?.chapter.id)
  const [finder, setFinder] = useState<LookupState | undefined>(previous?.finder)
  const trigger = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  const backTo = useRef(previous?.levelId)

  function remember(event: MouseEvent, levelId: string, search?: LookupState) {
    if (!memory || event.button !== 0 || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return
    memory.current = { key, path: pathname, levelId, collapsed, finder: search }
  }
  function openFinder() {
    backTo.current = undefined
    setFinder({ query: '', filter: 'all' })
  }
  function closeFinder() {
    returnFocus.current = true
    setFinder(undefined)
    if (memory) memory.current = null
  }
  useLayoutEffect(() => {
    // 原生 dialog 卸载前，页面其余元素仍不可聚焦。
    if (finder || !returnFocus.current) return
    returnFocus.current = false
    trigger.current?.focus({ preventScroll: true })
    trigger.current?.scrollIntoView?.({ block: 'nearest' })
  }, [finder])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.metaKey ||
          event.shiftKey || event.ctrlKey || event.altKey || event.key !== '/') return
      if (event.target instanceof HTMLElement && (event.target.isContentEditable ||
          event.target.closest('dialog, input, textarea, select, [role="textbox"]'))) return
      if (document.querySelector('dialog[open]')) return
      event.preventDefault()
      openFinder()
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])

  const pendingJump = useRef<string | null>(null)
  const jumpPosition = useRef<number | null>(null)

  // Wait for a collapsed panel to reopen before calculating the scroll range.
  useLayoutEffect(() => {
    const id = pendingJump.current
    if (!id) return
    pendingJump.current = null
    const target = document.getElementById(`toggle-${id}`)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'start' })
    jumpPosition.current = window.scrollY
  }, [collapsed])

  useEffect(() => {
    const targets = groups.map(({ chapter }) => ({
      id: chapter.id, heading: document.getElementById(`toggle-${chapter.id}`),
    }))
    function trackChapter() {
      // On tall screens several jumps can lead to the same end position.
      if (jumpPosition.current === window.scrollY) return
      jumpPosition.current = null
      const bottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
      const line = Math.max(128, window.innerHeight * 0.24)
      let current = targets[0]?.id
      for (const { id, heading } of targets) {
        if (heading && (bottom || heading.getBoundingClientRect().top <= line)) current = id
      }
      setActive(current)
    }
    window.addEventListener('scroll', trackChapter, { passive: true })
    window.addEventListener('resize', trackChapter)
    return () => {
      window.removeEventListener('scroll', trackChapter)
      window.removeEventListener('resize', trackChapter)
    }
  }, [groups])

  return (
    <>
      <nav aria-label="跳转到章节" className="chapter-rail">
        {groups.map(({ chapter }) => (
          <button
            key={chapter.id}
            data-chapter={chapter.id}
            type="button"
            aria-current={active === chapter.id ? 'location' : undefined}
            onClick={() => {
              pendingJump.current = chapter.id
              setCollapsed(current => ({ ...current, [chapter.id]: false }))
              setActive(chapter.id)
            }}
          >
            <ChapterSign id={chapter.id} />{chapter.name}
          </button>
        ))}
        <button type="button" className="chapter-find" ref={trigger} onClick={openFinder}
          aria-haspopup="dialog" aria-label="查找知识点" aria-keyshortcuts="/" title="查找知识点（/）"
          data-route-focus={Boolean(previous?.finder)}>
          <Glyph name="search" size={19} /><span>查找</span><kbd>/</kbd>
        </button>
      </nav>
      {finder && (
        <Suspense fallback={<p role="status" className="sr-only">正在打开查找</p>}>
          <LevelFinder initial={finder} restoreId={backTo.current} onClose={closeFinder} onChoose={remember}
            groups={groups} byLevel={byLevel} mistakes={mistakes} due={due} />
        </Suspense>
      )}
      {groups.map(({ chapter, levels }) => {
        const open = !collapsed[chapter.id]
        const panelId = `home-chapter-panel-${chapter.id}`
        const items = levels.map(level => byLevel.get(level.id)!)
        const mastered = items.filter(item => hasMastered(item.mastery)).length
        const practised = items.filter(item => item.mastery.answered > 0)
        const average = practised.length
          ? displayPercent(practised.reduce((sum, { mastery }) => sum + mastery.correct * 100 / mastery.answered, 0) / practised.length)
          : 0

        return (
          <section key={chapter.id} className="chapter-section" data-chapter={chapter.id}>
            <div className="chapter-heading">
              <h3>
                <button
                  type="button"
                  id={`toggle-${chapter.id}`}
                  aria-expanded={open}
                  aria-controls={open ? panelId : undefined}
                  onClick={() => setCollapsed(current => ({ ...current, [chapter.id]: open }))}
                >
                  <span>{chapter.prefix}</span>{chapter.name}<Glyph name="up" size={16} />
                </button>
              </h3>
              <span>
                已掌握 {mastered}/{levels.length}
                {practised.length > 0 && <span className="hidden min-[400px]:inline"> · 掌握度 {average}%</span>}
              </span>
            </div>
            {open && (
              <div id={panelId} className="level-grid">
                {items.map(({ level, bestStars: best, mastery }) => {
                  const done = hasMastered(mastery)
                  const status = best > 0 ? `最佳 ${'★'.repeat(best)}` : mastery.answered ? '已练习' : '未挑战'
                  const builtIn = !level.id.startsWith('custom-')
                  const description = level.knowledgePoint.slice(4).trim()
                  return (
                    <Link key={level.id} to={`/theory/${encodeURIComponent(level.id)}`} className="level-tile" data-mastered={done}
                      data-route-focus={!previous?.finder && previous?.levelId === level.id}
                      onClick={event => remember(event, level.id)}>
                      <span className="tile-head">
                        <LevelArt level={level} />
                        <span className="tile-code">
                          {builtIn ? (
                            <>
                              {level.knowledgePoint.slice(0, 4)}
                              {description !== level.title && <span className="sr-only"> {description}</span>}
                            </>
                          ) : level.knowledgePoint}
                        </span>
                        {done ? <span className="mastered"><Glyph name="check" size={14} />已掌握</span> : <Glyph name="next" size={16} />}
                      </span>
                      <strong>{level.title}</strong>
                      <span className="tile-meta">
                        {level.questions.length} 题 · <span className={best > 0 ? 'best' : ''}>{status}</span>
                        {mastery.answered > 0 ? ` · 掌握度 ${mastery.percent}%` : ''}
                      </span>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
    </>
  )
}
