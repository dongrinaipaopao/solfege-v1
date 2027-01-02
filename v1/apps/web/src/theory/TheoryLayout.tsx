import { Link, Outlet, useLocation } from 'react-router-dom'
import { OfflinePack } from './OfflinePack'
import { ChapterSession } from './ChapterSession'
import { useSyncExternalStore } from 'react'
import { mockEntry } from './mock'

const shapes = {
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5.5 5.5',
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  listen: 'M3 14v-2a9 9 0 0 1 18 0v2M3 14a2 2 0 0 1 2-2h2v8H5a2 2 0 0 1-2-2zm18 0a2 2 0 0 0-2-2h-2v8h2a2 2 0 0 0 2-2z',
  paper: 'M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6m-6 4h4',
  book: 'M5 3h14v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M3 19a2 2 0 0 1 2-2h14 M10 3v9l3-2 3 2V3',
  chart: 'M4 3v17h17M9 15V9m5 6V4m5 11v-4',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15l3 3 5-5',
  target: 'M21 12a9 9 0 1 1-9-9m4 9a4 4 0 1 1-4-4m0 4 6-6m-1 1V4l3-2v3h3l-3 3h-3',
  star: 'M12 2 15 8.3 22 9.3 17 14.2 18.2 21 12 17.7 5.8 21 7 14.2 2 9.3 9 8.3Z',
  up: 'm6 15 6-6 6 6',
  next: 'm9 6 6 6-6 6',
  check: 'm5 12 5 5 9-10',
  cross: 'm6 6 12 12M6 18 18 6',
  play: 'M6 4.8a1.2 1.2 0 0 1 1.8-1l12 7.2a1.2 1.2 0 0 1 0 2l-12 7.2a1.2 1.2 0 0 1-1.8-1Z',
  levels: 'm2 7 10-5 10 5-10 5Z M2 12l10 5 10-5M2 17l10 5 10-5',
  idea: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4',
  alert: 'M10 4a2.3 2.3 0 0 1 4 0l8 14a2 2 0 0 1-2 3H4a2 2 0 0 1-2-3ZM12 9v5m0 3v.2',
}

export function Glyph({ name, size = 20 }: { name: keyof typeof shapes; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={name === 'play' || name === 'star' ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={shapes[name]} />
    </svg>
  )
}

const links = [
  ['/', 'home', '学习首页', '首页'],
  ['/ear', 'listen', '视唱练耳', '视唱练耳'],
  ['/theory/mock', 'paper', '乐理模拟卷', '模拟卷'],
  ['/theory/review', 'book', '错题本', '错题本'],
  ['/theory/report', 'chart', '学习报告', '报告'],
] as const

function onScore(notify: () => void) {
  window.addEventListener('storage', notify)
  window.addEventListener('pageshow', notify)
  return () => {
    window.removeEventListener('storage', notify)
    window.removeEventListener('pageshow', notify)
  }
}

export function TheoryLayout() {
  const { pathname } = useLocation()
  const home = pathname === '/' || pathname === '/theory'
  const mockResult = useSyncExternalStore(onScore, () => home ? mockEntry().summary : '')

  if (pathname.replace(/\/$/, '') === '/theory/room') {
    return <div className="sea sea-studio"><Outlet /></div>
  }

  return (
    <div className="sea atlas">
      <header className="sea-header">
        <div className="sea-bar sea-width">
          <div className="sea-identity">
            <Link to="/" className="sea-brand">
              <span className="sea-mark" aria-hidden="true" />
              乐理闯关
              <span className="edition">艺考版</span>
            </Link>
            {home && <OfflinePack />}
          </div>
          <nav aria-label="学习导航" className="sea-nav">
            {links.map(([to, icon, name, short]) => (
              <Link key={to} to={to} aria-current={(to === '/' ? home : pathname === to) ? 'page' : undefined}
                aria-label={icon === 'chart' ? '查看学习报告' : icon === 'paper' && mockResult ? name + ' ' + mockResult : name}>
                <Glyph name={icon} />
                <span className="nav-long">{name}</span>
                <span className="nav-short">{short}</span>
                {icon === 'paper' && mockResult && <span className="mock-score">{mockResult}</span>}
              </Link>
            ))}
          </nav>
          <Link className="sea-import" to="/theory/import" aria-current={pathname === '/theory/import' ? 'page' : undefined}>
            <Glyph name="upload" size={17} />导入题库
          </Link>
        </div>
      </header>
      <ChapterSession><Outlet /></ChapterSession>
    </div>
  )
}
