import { Link } from 'react-router-dom'
import { THEORY_LEVELS } from '../../apps/web/src/theory/levels'
import { Glyph } from '../../apps/web/src/theory/TheoryLayout'
import { HomeChapters } from '../../apps/web/src/theory/HomeChapters'
import { groupByChapter } from '../../apps/web/src/theory/chapters'
import { buildReport } from '../../apps/web/src/theory/report'
import { loadProgress } from '../../apps/web/src/theory/storage'
import { reviewPlan } from '../../apps/web/src/theory/review'

export function Levels() {
  const groups = groupByChapter(THEORY_LEVELS)
  const progress = loadProgress()
  const report = buildReport(progress, THEORY_LEVELS)
  const { mistakes, due } = reviewPlan(progress, new Date(), THEORY_LEVELS)
  const byLevel = new Map(report.levels.map(item => [item.level.id, item]))
  return (
    <main className="study-map sample-levels">
      <div className="map-title">
        <h1>选一个知识点</h1>
        <Link to="/theory/review"><Glyph name="book" size={18} />错题本</Link>
      </div>
      <HomeChapters groups={groups} byLevel={byLevel} mistakes={mistakes} due={due} />
    </main>
  )
}
