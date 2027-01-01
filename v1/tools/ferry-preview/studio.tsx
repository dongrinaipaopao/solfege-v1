import { useRef, useState } from 'react'
// 先载入公共主题，让各玩法的场景样式和软件版一样覆盖默认背景。
import '../../apps/web/src/styles.css'
import { createRoot } from 'react-dom/client'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { RouteFocus } from '../../apps/web/src/RouteFocus'
import { ChapterSession } from '../../apps/web/src/theory/ChapterSession'
import Ferry from '../../apps/web/src/ferry/Ferry'
import ListeningRoom from '../../apps/web/src/listen/ListeningRoom'
import KeysRoom from '../../apps/web/src/keys/KeysRoom'
import Rehearsal from '../../apps/web/src/rehearsal/Rehearsal'
import { TheoryReview } from '../../apps/web/src/theory/TheoryReview'
import WorksheetRoute from '../../apps/web/src/theory/WorksheetRoute'
import { TheoryLevelRoute } from '../../apps/web/src/theory/TheoryRoutes'
import { TheoryReportPage } from '../../apps/web/src/theory/TheoryReport'
import { TheoryMock } from '../../apps/web/src/theory/TheoryMock'
import { TheoryRoom } from '../../apps/web/src/theory/TheoryRoom'
import { Glyph } from '../../apps/web/src/theory/TheoryLayout'
import { Starlight, Treasure } from '../../apps/web/src/theory/AtlasArt'
import { CHORD_LEVEL, INTERVAL_LEVEL, THEORY_LEVELS } from '../../apps/web/src/theory/levels'
import { pointsFor, starsForCorrect } from '../../apps/web/src/theory/scoring'
import { reviewPlan } from '../../apps/web/src/theory/review'
import { loadProgress, openStudio, recordAttempt } from '../../apps/web/src/theory/storage'
import { Levels } from './Levels'
import * as store from './memory'
import '../../apps/web/src/theory/revisit.css'
import '../../apps/web/src/theory/studio.css'
import './preview.css'
import './studio.css'

/** 仅限离线展台，使用真实结算函数生成两次闯关、一次订正。 */
function seed() {
  function before(days: number, hour: number) {
    const time = new Date()
    time.setDate(time.getDate() - days)
    time.setHours(hour, 0, 0, 0)
    return time.toISOString()
  }
  function attempt(level: typeof INTERVAL_LEVEL, days: number) {
    const answers = level.questions.map((q, i) => ({ questionId: q.id, correct: i !== 0 }))
    const count = answers.length - 1
    recordAttempt({
      levelId: level.id, answers, correct: count, total: answers.length, maxCombo: count,
      points: pointsFor(count, count), stars: starsForCorrect(count, answers.length), finishedAt: before(days, 10),
    })
  }
  attempt(INTERVAL_LEVEL, 2)
  attempt(CHORD_LEVEL, 1)
  recordAttempt({
    kind: 'review', levelId: INTERVAL_LEVEL.id, correct: 1, total: 1, stars: 0, maxCombo: 0, points: 0,
    answers: [{ questionId: INTERVAL_LEVEL.questions[0].id, correct: true }], finishedAt: before(1, 11),
  })
  openStudio(THEORY_LEVELS)
}

function Start({ sample, loadExample }: { sample: boolean; loadExample: () => void }) {
  const progress = loadProgress()
  const { mistakes, due } = reviewPlan(progress)
  const desk = [
    ['sail', '我的琴房', '接待学员，布置琴房', '/theory/room'],
    ['book', '错题本', due.length || mistakes.length ? `${due.length} 题回顾 · ${mistakes.length} 题待订正` : '先自测，再看解析', '/theory/review'],
    ['lighthouse', '末班渡轮', '改一个音，听两个结尾', '/theory/room/ferry'],
    ['compass', '乐理闯关', '5 章 · 40 关 · 200 题', '/theory'],
    ['bell', '模拟卷', '每个知识点各一题', '/theory/mock'],
    ['prize', '学习报告', '看看下一关练什么', '/theory/report'],
  ] as const
  return (
    <main className="show-desk">
      <section className="show-cover">
        <img src="/studio/xiaoxi-listen.webp" alt="" width="1400" height="700" />
        <Starlight />
        <div>
          <p><Glyph name="listen" size={16} />小汐的听辨小课</p>
          <h1>海边琴房</h1>
          <span>听两段声音，<br />找出细微的差别。</span>
          <Link to="/theory/room/listen" className="bg-primary">
            <Glyph name="play" size={15} />听辨三轮
          </Link>
        </div>
      </section>
      <section className="show-list">
        <h2>今天想做什么？</h2>
        <div>{desk.map(([art, name, detail, path]) => (
          <Link key={art} to={path}>
            <Treasure name={art} />
            <span><b>{name}</b><small>{detail}</small></span>
            <Glyph name="next" size={16} />
          </Link>
        ))}</div>
      </section>
      <aside className="show-hint">
        <p>{sample
          ? '示例里，昨天订正过的音程题今天可以回顾。还有一道三和弦错题，订正后小汐会寄来一封信。'
          : '想马上试试隔天回顾和小汐来信？可以载入两关的示例记录。'}</p>
        {!sample && <button type="button" onClick={loadExample}>载入示例进度</button>}
      </aside>
      <p className="show-notice">纯离线试玩 · 进度只在本页有效 · 刷新即重置</p>
    </main>
  )
}

function Showcase() {
  const [sample, setSample] = useState(false)
  const [version, setVersion] = useState(0)
  const [example, setExample] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()

  function reset(withSample: boolean) {
    dialog.current?.close()
    store.localStorage.clear()
    store.sessionStorage.clear()
    if (withSample) seed()
    setSample(withSample)
    setVersion(n => n + 1)
    navigate(withSample ? '/theory/review' : '/', { replace: true })
  }

  function confirmReset(withSample: boolean) {
    if (withSample && !store.localStorage.size && !store.sessionStorage.size) {
      reset(true)
      return
    }
    setExample(withSample)
    dialog.current?.showModal()
  }

  return (
    <div className="sea atlas sample showcase">
      <header className="sample-bar">
        <Link to="/" aria-label="乐理闯关 · 试玩首页"><span className="sea-mark" aria-hidden="true" />乐理闯关</Link>
        <span>{sample ? '示例进度' : '离线试玩'}</span>
        <Link className="sample-map" to="/theory">选关</Link>
        <button type="button" onClick={() => confirmReset(false)}>重置试玩</button>
      </header>
      <div key={version}>
        <RouteFocus />
        <ChapterSession><Routes>
          <Route path="/" element={<Start sample={sample} loadExample={() => confirmReset(true)} />} />
          <Route path="/theory" element={<Levels />} />
          <Route path="/theory/room" element={<div className="sea sea-studio"><TheoryRoom sample /></div>} />
          <Route path="/theory/room/listen" element={<ListeningRoom />} />
          <Route path="/theory/room/keys" element={<KeysRoom />} />
          <Route path="/theory/room/rehearsal" element={<Rehearsal />} />
          <Route path="/theory/room/ferry" element={<Ferry />} />
          <Route path="/theory/review" element={<TheoryReview />} />
          <Route path="/theory/review/sheet" element={<WorksheetRoute />} />
          <Route path="/theory/report" element={<TheoryReportPage sample />} />
          <Route path="/theory/mock" element={<main className="mock-page mx-auto max-w-[1120px] px-4 py-6"><TheoryMock temporary /></main>} />
          <Route path="/theory/:levelId" element={
            <main className="lesson-page mx-auto max-w-[1120px] px-4 py-6"><TheoryLevelRoute /></main>
          } />
        </Routes></ChapterSession>
      </div>
      <dialog className="show-confirm" ref={dialog} aria-labelledby="confirm-title">
        <h2 id="confirm-title">{example ? '载入示例进度？' : '重置试玩？'}</h2>
        <p>这会清除本页的临时进度。想保留配乐，请先下载。</p>
        <div>
          <button type="button" onClick={() => dialog.current?.close()}>取消</button>
          <button type="button" className="bg-primary" onClick={() => reset(example)}>
            {example ? '载入示例' : '确认重置'}
          </button>
        </div>
      </dialog>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<MemoryRouter><Showcase /></MemoryRouter>)
