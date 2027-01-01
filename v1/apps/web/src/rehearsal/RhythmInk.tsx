import { CARDS, type Card } from './score'

/** 一行打击乐节奏谱。二、三个相邻八分音符共用符杠，单个八分音符保留符尾。 */
export function RhythmInk({ id }: { id: Card }) {
  const { notes } = CARDS[id]
  const joined = notes.length > 1 && notes.every(n => n === 1)
  const spread = notes.length === 3 ? 25 : 32
  const x = (i: number) => 42 + (i - (notes.length - 1) / 2) * spread
  return (
    <svg viewBox="0 0 88 56" className="rhythm-ink" aria-hidden="true" fill="currentColor">
      {notes.map((n, i) => n < 0 ? (
        <g transform={`translate(${x(i)} 0)`} key={i}>
          <path d="M-7 21c1 5 8 2 14-2L0 46h-3l6.2-22c-7 4-12 2-13.6-.5Z" />
          <circle cx="-7" cy="20" r="4.7" />
        </g>
      ) : (
        <g transform={`translate(${x(i)} 0)`} key={i}>
          <ellipse cx="0" cy="40" rx="8.9" ry="6.1" transform="rotate(-22 0 40)" />
          <path d="M6.9 8h1.8v31H6.9Z" />
          {n === 1 && !joined && <path d="M8.6 8C9 16 25 19 16 34h-1.8c5.4-11-3-13-6-15.5Z" />}
        </g>
      ))}
      {joined && <rect x={x(0) + 6.9} y="8" width={spread * (notes.length - 1) + 1.8} height="5" />}
    </svg>
  )
}
