// 先载入公共主题，让各玩法的场景样式和软件版一样覆盖默认背景。
import '../../apps/web/src/styles.css'
import { createRoot } from 'react-dom/client'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { RouteFocus } from '../../apps/web/src/RouteFocus'
import { ChapterSession } from '../../apps/web/src/theory/ChapterSession'
import Ferry from '../../apps/web/src/ferry/Ferry'
import { TheoryReview } from '../../apps/web/src/theory/TheoryReview'
import { TheoryLevelRoute } from '../../apps/web/src/theory/TheoryRoutes'
import { Glyph } from '../../apps/web/src/theory/TheoryLayout'
import { CHORD_LEVEL } from '../../apps/web/src/theory/levels'
import { pointsFor, starsForCorrect } from '../../apps/web/src/theory/scoring'
import { wrongEntries } from '../../apps/web/src/theory/review'
import { loadProgress, recordAttempt } from '../../apps/web/src/theory/storage'
import '../../apps/web/src/theory/revisit.css'
import { Levels } from './Levels'
import './preview.css'

// 单文件试玩独立构建，存储只在当前页面内存中。正式入口不导入本文件。
const answers = CHORD_LEVEL.questions.map(q => ({ questionId: q.id, correct: q.id !== 'q1' }))
const count = answers.length - 1
recordAttempt({
  levelId: CHORD_LEVEL.id, answers, correct: count, total: answers.length, maxCombo: count,
  points: pointsFor(count, count), stars: starsForCorrect(count, answers.length), finishedAt: new Date().toISOString(),
})

function Start() {
  const pending = wrongEntries(loadProgress()).length > 0
  return (
    <main className="sample-start">
      <div className="ferry-letter">
        <div className="letter-sheet">
          <img src="/studio/ferry-letter.webp" alt="" width="1200" height="800" />
          <div className="letter-copy">
            <p className="letter-from">海边琴房　/　末班渡轮</p>
            <h1>小汐来信</h1>
            <p>{pending
              ? '错题本里留着一张谱例。订正后，听听渡轮靠岸时的两个结尾。'
              : '谱例已经订正好了。再听一次渡轮靠岸的声音，或回到三和弦这一关。'}</p>
            <div className="letter-actions">
              <Link className="bg-primary" to={pending ? '/theory/review' : '/theory/room/ferry'}>
                <Glyph name={pending ? 'book' : 'listen'} size={18} />{pending ? '从错题开始' : '再听一次'}
              </Link>
              <Link to={pending ? '/theory/room/ferry' : '/theory/theory-chord-01'}>
                {pending ? '直接听配乐' : '练三和弦'}
              </Link>
            </div>
            <small>示例进度仅在本页有效，刷新即可重来。</small>
          </div>
        </div>
      </div>
    </main>
  )
}

function Sample() {
  return (
    <MemoryRouter>
      <RouteFocus />
      <div className="sea atlas sample">
        <header className="sample-bar">
          <Link to="/"><span className="sea-mark" aria-hidden="true" />海边琴房</Link>
          <span>离线试玩</span>
          <Link className="sample-map" to="/theory">选关</Link>
          <button type="button" onClick={() => location.reload()}>重置示例</button>
        </header>
        <ChapterSession><Routes>
          <Route path="/" element={<Start />} />
          <Route path="/theory/room" element={<Start />} />
          <Route path="/theory/review" element={<TheoryReview allowRevisit={false} />} />
          <Route path="/theory/room/ferry" element={<Ferry />} />
          <Route path="/theory" element={<Levels />} />
          <Route path="/theory/:levelId" element={
            <main className="lesson-page mx-auto max-w-[1120px] px-4 py-6"><TheoryLevelRoute withStudio={false} /></main>
          } />
        </Routes></ChapterSession>
      </div>
    </MemoryRouter>
  )
}

createRoot(document.getElementById('root')!).render(<Sample />)
