/** 原创小品《风寄来的信》。3/4 拍，四分音符 = 96。步长为八分音符。 */
export const HALF_BEAT = 60 / 96 / 2
export const KEYS = [60, 62, 64, 65, 67, 69, 71, 72].map((midi, i) => ({
  midi,
  name: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', '高音 Do'][i],
  key: 'ASDFGHJK'[i],
}))
export const PARTS = ['lead', 'piano', 'pitch', 'rhythm', 'theory'] as const
export type Part = typeof PARTS[number]
export interface Note {
  part: Part
  midi: number
  step: number
  length: number
  velocity: number
}

// 旋律用简谱 1–8，连字符延长前一音。低音、和弦与弦乐用 MIDI 音高。
const score: [string, number, number[], number][] = [
  ['3-5-6-', 48, [55, 60, 64], 72],
  ['5--321', 47, [55, 59, 62], 71],
  ['2-3-1-', 45, [52, 60, 64], 69],
  ['6---5-', 41, [53, 57, 60], 72],
  ['4-2-35', 38, [53, 57, 62], 69],
  ['6-5-3-', 40, [52, 55, 59], 67],
  ['2--123', 41, [53, 57, 60], 65],
  ['2-----', 43, [53, 55, 59], 67],
  ['3-5-68', 48, [55, 60, 64], 76],
  ['7--568', 47, [55, 59, 62], 74],
  ['6-3-12', 45, [52, 60, 64], 72],
  ['5---3-', 40, [52, 55, 59], 71],
  ['4-6-5-', 41, [53, 57, 60], 69],
  ['3--212', 48, [55, 60, 64], 67],
  ['2-4-32', 43, [53, 55, 59], 71],
  ['1-----', 36, [48, 55, 64], 72],
]
export const BARS = score.length
export const END_STEP = BARS * 6
export const DURATION = END_STEP * HALF_BEAT

function arrange(): Note[] {
  const events: Note[] = []
  score.forEach(([line, bass, chord, violin], bar) => {
    function add(part: Part, midi: number, beat: number, length: number, velocity: number) {
      events.push({ part, midi, step: bar * 6 + beat, length, velocity })
    }
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '-') continue
      let length = 1
      while (line[i + length] === '-') length++
      add('lead', KEYS[Number(line[i]) - 1].midi, i, length, i === 0 ? 0.98 : length > 1 ? 0.84 : 0.7)
    }
    const last = bar === BARS - 1
    add('piano', bass, 0, 6, 0.68)
    chord.forEach((tone, i) => {
      const at = last ? 0.1 * (i + 1) : i + 1
      add('piano', tone, at, 6 - at, 0.42 + 0.06 * i)
      add('theory', tone, 0, 6, 0.5)
    })
    if (!last) add('piano', chord[bar % 2], 5, 1, 0.38)
    add('pitch', violin, 0, 6, bar < 4 ? 0.5 : 0.7)
    add('rhythm', 36, 0, 1, 0.7)
    if (!last) {
      add('rhythm', 44, 2, 1, 0.58)
      add('rhythm', 44, 4, 1, 0.48)
      if (bar >= 8 && bar < 14) add('rhythm', 44, 5, 1, 0.24)
    }
  })
  return events.sort((a, b) => a.step - b.step)
}

export const MUSIC = arrange()
const melody = MUSIC.filter(note => note.part === 'lead')
export function noteAt(step: number): number | null {
  return melody.find(note => step >= note.step && step < note.step + note.length)?.midi ?? null
}
