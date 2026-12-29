import { pitchY, type Chord } from './chords'

// 复用本应用谱例 public/theory/interval-third.svg 中的高音谱号，按第二线对齐。
const clef = 'M12.3,51.3 C12.3,57.9 17.3,66.6 30.8,66.6 C35.5,66.6 39.6,65.4 43.2,63.2 C48.6,59.4 50,52.8 50,46.5 C50,42.6 49.4,38.1 48.4,32.4 C48.1,30.4 47.5,27.4 46.9,23.5 C56.7,20.3 64,10.1 64,-0.2 C64,-15.3 53.3,-25.5 38.7,-25.5 C37.7,-31.5 36.7,-37.4 35.9,-43 C46.4,-54.1 53.7,-66.6 53.7,-82.5 C53.7,-91.6 50.9,-99 49.3,-102.6 C46.9,-107.7 44,-111.2 42.2,-111.2 C41.5,-111.2 38.4,-110 35.1,-106.1 C28.7,-98.5 26.9,-85.7 26.9,-77.3 C26.9,-71.9 27.4,-67 29.1,-55.8 C29,-55.7 23.8,-50.4 21.7,-48.7 C12.6,-40.3 0,-28.1 0,-8.1 C0,10.6 16.3,25.3 34.9,25.3 C37.8,25.3 40.5,25 42.8,24.6 C44.7,34.2 45.9,41.2 45.9,46.5 C45.9,56.9 40.5,62.4 30.4,62.4 C28,62.4 25.9,61.9 25.7,61.9 C25.6,61.8 25.4,61.7 25.4,61.6 C25.4,61.4 25.6,61.3 25.9,61.3 C30.6,60.5 35.3,56.5 35.3,50.1 C35.3,44.7 31.2,39 23.7,39 C16.7,39 12.3,44.7 12.3,51.3 M33.2,-82.2 C34.1,-86.2 38.7,-96.7 43.9,-96.7 C45.4,-96.7 47.8,-91.9 47.8,-84.9 C47.8,-74.5 40.1,-66.7 33.2,-59.9 C32.6,-63.9 32.1,-67.8 32.1,-72 C32.1,-75.7 32.4,-79.1 33.2,-82.2 M42,20.6 C40,21 38.1,21.2 36.2,21.2 C21.9,21.2 9.7,11.2 9.7,-3.9 C9.7,-16.1 18.3,-27 27.1,-34.6 C28.8,-36.1 30.4,-37.5 31.9,-39 C32.8,-33.6 33.5,-28.9 34.2,-24.8 C25.1,-22.1 18.9,-12.5 18.9,-3.1 C18.9,3.9 24.4,13.5 32.4,13.5 C33.2,13.5 34.1,13.1 34.1,12.2 C34.1,11.3 33.1,10.8 31.9,10 C28,7.6 25.8,5 25.8,0.1 C25.8,-6 30.4,-10.9 36.2,-12.3 L42,20.6 M56.2,2.1 C56.2,9.2 53.3,16.5 46.2,19.4 C44.1,7.4 41.4,-8.5 40.7,-12.9 C49.7,-12.9 56.2,-6.8 56.2,2.1'

export const readablePitch = (name: string) => name.includes('♭') ? '降 ' + name.replace('♭', '')
  : name.includes('♯') ? '升 ' + name.replace('♯', '') : name

function SymbolNote({ pitch, x, highlighted }: { pitch: string; x: number; highlighted: boolean }) {
  const y = pitchY(pitch)
  return (
    <g transform={`translate(${x} ${y})`} className={highlighted ? 'keys-score-on' : undefined}>
      {y === 72 && <path d="M-13 0H13" stroke="currentColor" strokeWidth="1.2" />}
      {pitch.includes('♭') && <path transform="translate(-17 0)" fill="currentColor"
        d="M0-15H1.1V-2.5C5-6 8-3 6.2.8 5 3 2.3 4.4 0 6ZM1.1-.8V4.6C6-1 4-4 1.1-.8Z" fillRule="evenodd" />}
      {pitch.includes('♯') && (
        <g transform="translate(-16 0)" stroke="currentColor">
          <path d="M-2.2-9V11M2-11V9" strokeWidth="1.1" />
          <path d="M-4.5-2 4.5-5M-4.5 5 4.5 2" strokeWidth="2.5" />
        </g>
      )}
      <path fillRule="evenodd" fill="currentColor" d="M-8.2 0a8.2 5.35 0 1 0 16.4 0a8.2 5.35 0 1 0-16.4 0M-3 1a3.1 4.8 -20 1 0 6-2a3.1 4.8 -20 1 0-6 2" />
    </g>
  )
}

/** 三个音按先后排开。未选时只画三度的线间位置，不提前给出升降号。 */
export function KeysScore({ notes, selected, sounding, correct }: {
  notes: Chord
  selected?: string
  sounding: string[]
  correct: boolean
}) {
  const pitches = [notes[0], selected, notes[2]]
  const label = pitches.map(name => name ? readablePitch(name) : '待选').join('、')
  return (
    <div className="keys-score" data-correct={correct}>
      <svg viewBox="0 0 300 111" role="img" aria-label={`高音谱表，从左到右为 ${label}`}>
        <g stroke="currentColor" strokeWidth="1" opacity=".74">
          {[22, 32, 42, 52, 62].map(y => <path key={y} d={`M7 ${y}H293`} />)}
          <path d="M292 21.5V62.5" strokeWidth="1.8" />
        </g>
        <path transform="translate(16 52) scale(.4)" fill="currentColor" d={clef} />
        {pitches.map((pitch, i) => {
          const x = 79 + 82 * i
          return (
            <g key={i} className={i === 1 ? 'keys-score-third' : undefined}>
              {pitch ? <SymbolNote x={x} pitch={pitch} highlighted={sounding.includes(pitch)} /> : (
                <g transform={`translate(${x} ${pitchY(notes[1])})`}>
                  <circle r="10" stroke="currentColor" strokeWidth="1.3" strokeDasharray="3 2" fill="#fff9e6" />
                  <text textAnchor="middle" y="5" fontSize="15" fontWeight="700" fill="currentColor">?</text>
                </g>
              )}
              <text x={x} y="98" textAnchor="middle" fontSize="12.4" fontWeight="650" fill="currentColor">
                {['根音', '三音', '五音'][i]} {pitch || '？'}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
