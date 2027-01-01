import { StudentBadge } from './StudentBadge'
import { STUDENTS } from './studio'

// 位置与原画图集对应。只有场景、角色、物品是位图，文字、徽记和按钮由网页绘制。
const shapes = {
  back: 'M20 12H4m7-7-7 7 7 7',
  music: 'M9 17V5l12-2v12M9 9l12-2M9 17c0 4-7 5-7 1 0-3 7-5 7-1Zm12-2c0 4-7 5-7 1 0-3 7-5 7-1Z',
  focus: 'M4 9V4h5m6 0h5v5m0 6v5h-5M4 15v5h5',
  help: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM9 9a3 3 0 0 1 6 0c0 2.6-3 2.5-3 5m0 3h.01',
  lamp: 'M9 16v4m6-4v4M5 16h14a1 1 0 0 0 1-1V9H4v6a1 1 0 0 0 1 1ZM4 9l3-6h10l3 6m-8 0v7',
  shop: 'M5 11v9h14v-9M2 8l3-5h14l3 5M2 8c0 5 6.5 5 6.5 0 0 5 7 5 7 0 0 5 6.5 5 6.5 0ZM10 20v-5h4v5',
  plus: 'M5 12h14M12 5v14',
  pause: 'M8 5v14m8-14v14',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  sparkle: 'M12 2c.8 7 3 9 10 10-7 1-9.2 3-10 10-1-7-3-9-10-10 7-.8 9-3 10-10Z',
  ribbon: 'm8 14-2 7 6-3 6 3-2-7M19 9A7 7 0 1 1 5 9a7 7 0 0 1 14 0Zm-7-3-1 2-2 .5 1.5 1.4-.2 2.1 1.7-1 1.7 1-.2-2.1L15 8.5 13 8Z',
  cat: 'M4 12 3 4l6 4a12 12 0 0 1 6 0l6-4-1 8c3 11-19 11-16 0ZM7.5 13l2 .5m5 0 2-.5M12 16h.01',
  eye: 'M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  heart: 'M12 21 3.5 13C-2 6 7 0 12 7c5-7 14-1 8.5 6Z',
  volume: 'M4 9h4l5-5v16l-5-5H4ZM16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M4 9h4l5-5v16l-5-5H4ZM16 10l5 5m0-5-5 5',
  reset: 'M4 4v6h6m-6 0a8.5 8.5 0 1 1 0 6',
  drum: 'M3 10a9 3 0 1 0 18 0a9 3 0 1 0-18 0m0 0v7a9 3 0 1 0 18 0v-7m-17 2 4 7 4-6 4 6 4-7M4 2l7 6m9-6-5 5',
  piano: 'M2 5h20v14H2ZM7 5v14m5-14v14m5-14v14M6 6v6h2V6m8 0v6h2V6',
  ticket: 'M3 5h18v5c-3 0-3 4 0 4v5H3v-5c3 0 3-4 0-4ZM15 6v2m0 3v2m0 3v2',
}

export function Mark({ name, size = 20 }: { name: keyof typeof shapes; size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none"
      stroke="currentColor" strokeWidth={name === 'pause' ? 3.5 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={shapes[name]} />
    </svg>
  )
}

const objectNames = ['metronome', 'soundproof', 'lamp', 'lounge', 'bell', 'map', 'chair', 'journal', 'mail']
export function Prop({ name }: { name: string }) {
  if (name === 'piano') return <span className="room-object room-piano" aria-hidden="true" />
  const index = objectNames.indexOf(name)
  if (index < 0) return null
  return (
    <span className="room-object" aria-hidden="true"
      style={{ backgroundPosition: (index % 3 * 50) + '% ' + (Math.floor(index / 3) * 50) + '%' }} />
  )
}

export const BAND = [
  { id: 'pitch', name: '南音', part: '弦乐' },
  { id: 'rhythm', name: '小满', part: '打击乐' },
  { id: 'theory', name: '弦月', part: '和声' },
] as const

export function Musician({ index }: { index: number }) {
  return <span aria-hidden="true" className="room-musician" style={{ backgroundPositionX: (index * 50) + '%' }} />
}

export function StudentPortrait({ name, badge = false }: { name: string; badge?: boolean }) {
  const index = STUDENTS.findIndex(student => student.name === name)
  const student = STUDENTS[index]
  if (!student) return <StudentBadge kind="fish" />
  return (
    <span className="room-face" aria-hidden="true" data-badge={student.badge}>
      <span className="room-face-art" style={{
        backgroundPosition: [1.1, 26.2, 50.5, 75, 99.2][index % 5] + '% ' + (index < 5 ? '0' : '100%'),
      }} />
      {badge && <StudentBadge kind={student.badge} />}
    </span>
  )
}
