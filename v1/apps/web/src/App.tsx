import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { TheoryLayout } from './theory/TheoryLayout'
import { TheoryHome } from './theory/TheoryHome'
import { RouteFocus } from './RouteFocus'

// 首屏只执行首页。生产构建同时把这些分包写进离线清单（ADR-028）。
const TheoryLevelRoute = lazy(async () => ({ default: (await import('./theory/TheoryRoutes')).TheoryLevelRoute }))
const TheoryMock = lazy(async () => ({ default: (await import('./theory/TheoryMock')).TheoryMock }))
const TheoryReportPage = lazy(async () => ({ default: (await import('./theory/TheoryReport')).TheoryReportPage }))
const PracticePage = lazy(async () => ({ default: (await import('./practice/PracticePage')).PracticePage }))
const LegacyRoutes = lazy(() => import('./LegacyRoutes'))
const TheoryRoom = lazy(() => import('./theory/RoomRoute'))
const Ferry = lazy(() => import('./ferry/Ferry'))
const ListeningRoom = lazy(() => import('./listen/ListeningRoom'))
const KeysRoom = lazy(() => import('./keys/KeysRoom'))
const Rehearsal = lazy(() => import('./rehearsal/Rehearsal'))
const TheoryImport = lazy(async () => ({ default: (await import('./theory/TheoryImport')).TheoryImport }))
const TheoryReview = lazy(() => import('./theory/ReviewRoute'))
const WorksheetRoute = lazy(() => import('./theory/WorksheetRoute'))

export function App() {
  return (
    <Suspense fallback={<main className="sea atlas route-wait"><p role="status">正在加载…</p></main>}>
      <RouteFocus />
      <Routes>
        <Route path="/theory/room/ferry" element={<Ferry />} />
        <Route path="/theory/room/listen" element={<ListeningRoom />} />
        <Route path="/theory/room/keys" element={<KeysRoom />} />
        <Route path="/theory/room/rehearsal" element={<Rehearsal />} />
        <Route element={<TheoryLayout />}>
          {/* 根路径直接进乐理试玩：比赛演示不需要登录。 */}
          <Route path="/" element={<TheoryHome />} />
          <Route path="/theory" element={<TheoryHome />} />
          <Route path="/theory/room" element={<TheoryRoom />} />
          <Route path="/theory/report" element={<TheoryReportPage />} />
          <Route path="/theory/review" element={<TheoryReview />} />
          <Route path="/theory/review/sheet" element={<WorksheetRoute />} />
          <Route path="/theory/import" element={<TheoryImport />} />
          <Route path="/theory/mock" element={<main className="mock-page mx-auto max-w-[1120px] px-4 py-6"><TheoryMock /></main>} />
          <Route path="/theory/:levelId" element={<main className="lesson-page mx-auto max-w-[1120px] px-4 py-6"><TheoryLevelRoute /></main>} />
          <Route path="/theory/*" element={<Navigate to="/" replace />} />
        </Route>
        {/* 视唱练耳：同源嵌入 v0.7（麦克风 + 音高检测 + 唱—判—报） */}
        <Route path="/ear" element={<PracticePage />} />
        <Route path="*" element={<LegacyRoutes />} />
      </Routes>
    </Suspense>
  )
}
