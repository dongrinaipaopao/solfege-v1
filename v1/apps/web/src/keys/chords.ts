import type { Clip } from '../listen/examples'
import { midi } from '../listen/timeline'

export const ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
export type Root = typeof ROOTS[number]
export type Quality = 'major' | 'minor'
export interface Task { root: Root; quality: Quality }
export type Chord = [string, string, string]

export interface Attempt {
  selected?: string
  checked?: 'miss' | 'done'
  misses: number
  hinted: boolean
}

export const INITIAL: Attempt = { misses: 0, hinted: false }
export const qualityName = (q: Quality) => q === 'major' ? '大三和弦' : '小三和弦'
export const chordName = (t: Task) => t.root + ' ' + qualityName(t.quality)
const distance = (t: Task) => t.quality === 'major' ? 4 : 3
export const otherRoot = (root: Root) => ROOTS[(ROOTS.indexOf(root) + 1) % ROOTS.length]

export function exercise(root: Root): Task[] {
  const majorFirst = ROOTS.indexOf(root) % 2 === 0
  return [
    { root, quality: majorFirst ? 'major' : 'minor' },
    { root, quality: majorFirst ? 'minor' : 'major' },
    { root: otherRoot(root), quality: majorFirst ? 'major' : 'minor' },
  ]
}

/** 先按字母取三度、五度，再用目标半音数决定升降号。不能把 C 小三的 E♭ 写成 D♯。 */
export function chordNotes(t: Task): Chord {
  const bass = t.root + '4'
  const offset = ROOTS.indexOf(t.root)
  const degree = (steps: number, semitones: number) => {
    const index = offset + steps
    const letter = ROOTS[index % ROOTS.length]
    const octave = index < ROOTS.length ? 4 : 5
    const alteration = midi(bass) + semitones - midi(letter + octave)
    return letter + (alteration > 0 ? '♯' : alteration < 0 ? '♭' : '') + octave
  }
  return [bass, degree(2, distance(t)), degree(4, 7)]
}

/** 高音谱表上的中央 C 在下加一线。每个线间 10 个绘图单位。 */
export function pitchY(pitch: string) {
  const index = ROOTS.indexOf(pitch[0] as Root) + (Number(pitch.at(-1)) - 4) * 7
  return 72 - 5 * index
}

const names = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']

export function keyboard(root: Root) {
  const [bass, major, fifth] = chordNotes({ root, quality: 'major' })
  const minor = chordNotes({ root, quality: 'minor' })[1]
  const first = midi(bass)
  let white = 0
  // B 的五音在黑键上，右侧多露出 G 白键，保证画面和点击区域都完整。
  return Array.from({ length: fifth.includes('♯') ? 9 : 8 }, (_, i) => {
    const note = first + i
    const pitch = i === 3 ? minor : i === 4 ? major : i === 7 ? fifth
      : names[note % 12] + (Math.floor(note / 12) - 1)
    const black = pitch.length > 2
    const edge = white
    if (!black) white++
    const role = i === 0 ? 'root' : i === 7 ? 'fifth' : i > 7 ? 'listen' : 'pick'
    return { pitch, black, edge, role }
  })
}

export function selectPitch(t: Task, state: Attempt, pitch: string): Attempt {
  if (state.checked === 'done' || state.selected === pitch ||
      !keyboard(t.root).some(k => k.pitch === pitch && k.role === 'pick')) return state
  return { ...state, selected: pitch, checked: undefined }
}

export function submitThird(t: Task, state: Attempt): Attempt {
  if (state.checked || !state.selected) return state
  if (state.selected === chordNotes(t)[1]) return { ...state, checked: 'done' }
  return { ...state, checked: 'miss', misses: state.misses + 1 }
}

export function outcome(state: Attempt) {
  if (state.hinted || state.misses >= 2) return '提示后完成'
  return state.misses ? '调整后完成' : '一次选对'
}

export function guidance(t: Task, state: Attempt) {
  const [first, third] = chordNotes(t)
  const steps = distance(t)
  const interval = steps === 4 ? '大三度' : '小三度'
  if (state.checked === 'done') {
    return `下方${interval}，上方${steps === 4 ? '小三度' : '大三度'}，共 ${steps} + ${7 - steps} 个半音。`
  }
  if (state.misses >= 2) return state.selected === third
    ? `已选 ${third}。听听自己的和弦，再确认三音。`
    : `三音是 ${third}。从 ${first} 向右数 ${steps} 个半音，试着按下它。`
  if (state.checked === 'miss' && state.selected) {
    const picked = midi(state.selected) - midi(first)
    return `刚才相隔 ${picked} 个半音，需要 ${steps} 个。向${picked < steps ? '右' : '左'}移 ${Math.abs(steps - picked)} 个半音试试。`
  }
  if (state.hinted) return `从 ${first} 向右数 ${steps} 个半音。黑白键都算，根音不算。`
  if (state.selected) return `选了 ${state.selected}。可以先听听它和目标有什么不同。`
  return '根音和五音已经摆好。点中间的琴键，补上三音。'
}

/** 只使用听辨小课原有音色和音频时钟，单键与和弦走同一条播放路径。 */
export function keyClip(notes: string[], split = false): Clip {
  const groups = split ? notes.map(note => [note]) : [notes]
  return {
    title: notes.join(' · '), detail: '', unit: split ? 0.52 : notes.length === 1 ? 0.63 : 1.32,
    steps: groups.map(chord => ({ notes: chord, units: 1, label: chord.join(' · ') })),
  }
}
