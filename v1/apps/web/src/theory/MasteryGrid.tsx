import { useEffect, useRef, useState } from 'react'
import { groupByChapter } from './chapters'
import { THEORY_LEVELS } from './levels'
import type { LevelReport } from './report'
import { hasMastered } from './review'

const rows = groupByChapter(THEORY_LEVELS)
const colors = {
  mastered: ['#81f6d3', '#31bfa8', '#167d80'],
  learning: ['#ffda89', '#eea454', '#c16a3e'],
  empty: ['#264d61', '#17394c', '#102c41'],
}

// Each tile is a projection of the same two grid vectors, (48,10) and (-22,33).
// Scale only the walls so the top keeps its perspective as it rises.
export function MasteryGrid({ lessons }: { lessons: LevelReport[] }) {
  const panel = useRef<HTMLElement>(null)
  const [ready, setReady] = useState(false)
  const [focus, setFocus] = useState('')
  const [replay, setReplay] = useState(0)
  useEffect(() => {
    if (!window.IntersectionObserver) return setReady(true)
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setReady(true)
        observer.disconnect()
      }
    }, { threshold: 0.25 })
    observer.observe(panel.current!)
    return () => observer.disconnect()
  }, [])

  const byId = new Map(lessons.map(item => [item.level.id, item.mastery]))
  const visible = rows.filter(row => !focus || row.chapter.id === focus)
  const scores = visible.flatMap(row => row.levels.map(level => byId.get(level.id)))
  const mastered = scores.filter(score => score && hasMastered(score)).length
  const tried = scores.filter(score => score?.answered).length
  return (
    <section ref={panel} className="mastery-grid" aria-label="内置知识点立体图">
      <div className="mg-head">
        <strong aria-live="polite">{focus ? visible[0].chapter.name : '内置课程'} · 已掌握 {mastered}/{scores.length}</strong>
        <button type="button" onClick={() => setReplay(n => n + 1)}>↻ 重播</button>
      </div>
      <svg viewBox="0 0 576 340" aria-hidden="true" className={ready ? 'mg-ready' : ''}>
        <path d="M151 50l405 84-120 180-405-84Z" fill="#0c2234" stroke="#769fb4" strokeWidth="1.4"/>
        <path d="M152 44l405 84-120 180-405-84Z" fill="#123448" stroke="#84c2d2" />
        <g key={replay}>
          {rows.map(({ chapter, levels }, r) => {
            const dim = !!focus && focus !== chapter.id
            return <g key={chapter.id} className={dim ? 'mg-dim' : undefined}>
              <text x={120 - r * 22} y={75 + r * 33} fill="#c0e6ef" fontSize="21" textAnchor="middle">{chapter.prefix}</text>
              {levels.map((level, c) => {
                const score = byId.get(level.id)
                const kind = !score?.answered ? 'empty' : hasMastered(score) ? 'mastered' : 'learning'
                const [top, front, side] = colors[kind]
                const h = dim || !score?.answered ? 3 : 7 + score.percent * .36
                const delay = (r + c) * 52
                return <g key={level.id} transform={`translate(${157 + c * 48 - r * 22} ${59 + c * 10 + r * 33})`}
                  data-score={kind}>
                  <g transform="matrix(1 .214286 0 -1 -19 29)">
                    <rect className="mg-walls" width="42" height="1" fill={front}
                      style={{ transform: `scaleY(${h})`, animationDelay: delay + 'ms' }} />
                  </g>
                  <g transform="matrix(1 -1.526316 0 -1 23 38)">
                    <rect className="mg-walls" width="19" height="1" fill={side}
                      style={{ transform: `scaleY(${h})`, animationDelay: delay + 'ms' }} />
                  </g>
                  <g className="mg-lid" style={{ transform: `translateY(-${h}px)`, animationDelay: delay + 'ms' }}>
                    <path d="M0 0l42 9-19 29-42-9Z" fill={top} stroke={kind === 'empty' ? '#528096' : '#fff9'} />
                    {kind === 'mastered' && <path d="M4 17l5 6 12-10" stroke="#106658" strokeWidth="3" fill="none"/>}
                  </g>
                </g>
              })}
            </g>
          })}
        </g>
        {rows[0].levels.map((level, c) =>
          <text key={level.id} x={59+c*48} y={252+c*10} fontSize="18" fill="#bad7e1">{c+1}</text>)}
      </svg>
      <div className="mg-counts">
        <span>已掌握 {mastered}</span><span>练习中 {tried-mastered}</span><span>未练 {scores.length-tried}</span>
      </div>
      <div className="mg-tabs">
        {rows.map(({ chapter }) => <button type="button" key={chapter.id} aria-pressed={focus === chapter.id}
          onClick={() => setFocus(focus === chapter.id ? '' : chapter.id)}>{chapter.prefix} {chapter.name}</button>)}
      </div>
      <p>柱越高，掌握度越高。点章节单独查看，再点恢复全图。</p>
    </section>
  )
}
