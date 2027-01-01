import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@solfege/ui'
import { Starlight, Treasure } from './AtlasArt'
import { groupByChapter } from './chapters'
import { pickDaily } from './daily'
import { HomeChapters } from './HomeChapters'
import { Glyph } from './TheoryLayout'
import { allLevels } from './levels'
import { pendingLevel } from './levelDraft'
import { buildReport } from './report'
import { hasMastered, reviewPlan } from './review'
import { totalStars, type TheoryProgress } from './room'
import { ProgressNotice } from './ProgressNotice'
import { readProgressSource, openStudio } from './storage'
import { dayKey, orderReady, reputation, roomIndex, studioOf, tierIndex } from './studio'
import { useStudyRefresh } from './useStudyRefresh'
import type { TheoryLevel } from './types'

// Show today's saved timetable without opening the studio or issuing orders.
function StudioEntrance({ progress, levels }: { progress: TheoryProgress; levels: TheoryLevel[] }) {
  const studio = studioOf(progress)
  const room = roomIndex(studio, tierIndex(reputation(progress, levels)))
  const scheduled = studio.day === dayKey(new Date()) && studio.orders.length > 0
  const waiting = scheduled ? studio.orders.filter(order => !order.delivered) : []
  const ready = waiting.filter(order => orderReady(progress, order)).length
  const status = !scheduled ? '接待学员 · 安排特别课'
    : ready ? `${ready} 单可交付` : waiting.length ? `${waiting.length} 位待上课` : '今日已下课'
  return (
    <Link to="/theory/room" className="spot piano" data-ready={ready > 0}
      style={{ '--room-art': `url(/studio/room-${room}.webp)` } as CSSProperties}>
      <span className="concierge" aria-hidden="true" />
      <strong>我的琴房 <Glyph name="next" size={16} /></strong>
      <span className={scheduled ? 'room-update' : undefined}>{status}</span>
    </Link>
  )
}

export function TheoryHome() {
  useStudyRefresh()
  const { progress, issue } = readProgressSource()
  const levels = allLevels()
  const groups = groupByChapter(levels)
  const { mistakes, due } = reviewPlan(progress, new Date(), levels)
  const report = buildReport(progress, levels)
  const byLevel = new Map(report.levels.map(item => [item.level.id, item]))
  const mastered = report.levels.filter(item => hasMastered(item.mastery)).length
  const practised = report.levels.filter(item => item.mastery.answered > 0).length
  const pending = pendingLevel(progress)
  const daily = pending ?? pickDaily(levels, progress, report)
  const dailyMastery = byLevel.get(daily.id)!.mastery
  const suggestion = report.suggestion
  const questionTotal = levels.reduce((sum, level) => sum + level.questions.length, 0)

  return (
    <main className="sea-width study-home">
      <section className="today">
        <ProgressNotice issue={issue} />
        <Starlight />
        <h1>
          <span className="today-kicker">
            <Glyph name="sun" size={18} />今日一练
            <span>每天 10 分钟</span>
          </span>
          <span className="today-title">{daily.title}</span>
        </h1>
        <p className="today-info">
          {daily.knowledgePoint} · {daily.questions.length} 题
          {dailyMastery.answered > 0 && ` · 掌握度 ${dailyMastery.percent}%`}
        </p>
        <Link to={`/theory/${encodeURIComponent(daily.id)}`} className="start-daily" onClick={() => openStudio(levels)}>
          <Glyph name="play" size={16} />{pending ? '继续上次练习' : '开始今日一练'}
        </Link>
      </section>

      <section className="study-progress">
        <div className="progress-head">
          <h2>学习进度</h2>
          <span><Glyph name="calendar" size={16} />练习 {report.days} 天</span>
        </div>
        <div className="progress-data">
          <div className="mastery-wheel">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="57" strokeWidth="3.5" pathLength="360" strokeDasharray="1 5" />
              <circle cx="60" cy="60" r="53" strokeWidth=".8" />
              <circle cx="60" cy="60" r="47" strokeWidth="8" />
              <circle cx="60" cy="60" r="47" strokeWidth="8" className="progress-arc" pathLength="100"
                strokeLinecap={mastered ? 'round' : 'butt'} strokeDasharray={`${100 * mastered / levels.length} 100`} />
            </svg>
            <span>已掌握</span>
            <strong>{mastered}<small>/{levels.length}</small></strong>
          </div>
          <dl>
            <div><dt><Glyph name="levels" size={16} />已练习</dt><dd>{practised} 关</dd></div>
            <div><dt><Glyph name="target" size={16} />正确率</dt><dd>{report.answered ? `${report.accuracy}%` : '—'}</dd></div>
            <div><dt><Glyph name="book" size={16} />待订正</dt><dd>{mistakes.length} 题</dd></div>
          </dl>
        </div>
        {due.length > 0 && (
          <Link className="recall-reminder" to="/theory/review">
            <Glyph name="calendar" size={17} />隔天回顾
            <strong>{due.length} 题</strong><Glyph name="next" size={15} />
          </Link>
        )}
        <div className="rewards">
          <span><Glyph name="star" size={17} />累计星星 <b>{totalStars(progress)}</b></span>
          <span><Icon name="practice" size={17} />练习点 <b>{progress.points}</b></span>
        </div>
      </section>

      <nav className="sea-spots" aria-label="更多练习">
        <StudioEntrance progress={progress} levels={levels} />
        <a href="/pelagia.html" className="spot jelly">
          <strong>浮光 <Glyph name="next" size={16} /></strong>
          <span>自由演奏 · 水母回奏</span>
        </a>
      </nav>

      <div className="study-map">
        <div className="map-title">
          <h2><Treasure name="compass" />选一个知识点</h2>
          <span>{groups.length} 章 · {levels.length} 个知识点 · {questionTotal} 题</span>
        </div>
        <HomeChapters groups={groups} byLevel={byLevel} mistakes={mistakes} due={due} />
      </div>

      <aside className="practice-tip">
        {suggestion ? (
          <>
            <h2><Glyph name="idea" size={19} />接下来练什么</h2>
            <p>{suggestion.mastery.answered === 0 ? '这一关还没练过，试试新知识点。'
              : `掌握度 ${suggestion.mastery.percent}%，建议再练一次。`}</p>
            <Link to={`/theory/${encodeURIComponent(suggestion.level.id)}`}>
              练这一关 · {suggestion.level.title}<Icon name="arrow" size={16} />
            </Link>
          </>
        ) : report.needsScores && report.answered > 0 ? (
          <>
            <h2><Glyph name="book" size={19} />可练的关卡都已掌握</h2>
            <p>还有自编题需要补上谱例。</p>
            <Link to="/theory/import">去修订谱例<Icon name="arrow" size={16} /></Link>
          </>
        ) : (
          <>
            <h2><Glyph name="idea" size={19} />练习提示</h2>
            <p>{report.answered === 0
              ? '每关结束后，答错的题会自动进入错题本。订正答对后就会移出。'
              : '所有知识点都已掌握，可以做一套模拟卷保持手感。'}</p>
          </>
        )}
        {report.recent.length > 0 && (
          <div className="recent-short">
            <h2>最近练习</h2>
            {report.recent.slice(0, 3).map((item, index) => (
              <p key={`${item.levelId}-${item.at}-${index}`}>
                <span>{item.kind === 'review' ? '复习 · ' : ''}{item.levelTitle}</span>
                <span>{'★'.repeat(item.stars)}</span>
                <b>{item.correct}/{item.total}</b>
              </p>
            ))}
          </div>
        )}
      </aside>
    </main>
  )
}
