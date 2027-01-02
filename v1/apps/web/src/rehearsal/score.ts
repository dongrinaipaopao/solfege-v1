import type { Clip, Step } from '../listen/examples'
import type { StudioOrder } from '../theory/studio'

/** 时值以八分音符为单位。负数是休止，正数只在开头敲击一次。 */
export const CARDS = {
  one:   { name: '敲一下', notes: [2], text: '四分音符' },
  pair:  { name: '均分两下', notes: [1, 1], text: '两个八分音符' },
  late:  { name: '先停再敲', notes: [-1, 1], text: '八分休止符、八分音符' },
  long:  { name: '先长后短', notes: [2, 1], text: '四分音符、八分音符' },
  short: { name: '先短后长', notes: [1, 2], text: '八分音符、四分音符' },
  three: { name: '均分三下', notes: [1, 1, 1], text: '三个八分音符' },
} as const

export type Card = keyof typeof CARDS

export interface Bar {
  meter: '2/4' | '3/4' | '6/8'
  title: string
  request: string
  takeaway: string
  score: readonly Card[]
  blanks: readonly number[]
}

export const SETS: readonly (readonly Bar[])[] = [
  [
    {
      meter: '2/4', title: '补上第二拍',
      request: '第一拍敲一下。第二拍分成两下，前后一样长。',
      score: ['one', 'pair'], blanks: [1],
      takeaway: '两个八分音符合起来，正好占一拍。',
    },
    {
      meter: '3/4', title: '给休止留位置',
      request: '第一拍均匀敲两下。第二拍先空半拍，再敲一下。第三拍已写好。',
      score: ['pair', 'late', 'one'], blanks: [0, 1],
      takeaway: '休止也占时间。第二拍的鼓声从后半拍开始。',
    },
    {
      meter: '6/8', title: '让两组互相回应',
      request: '三格一组。第一组先长后短，第二组把长短倒过来。',
      score: ['long', 'short'], blanks: [0, 1],
      takeaway: '先长后短敲第 1、3 格，先短后长敲第 1、2 格。',
    },
  ],
  [
    {
      meter: '2/4', title: '听出空白的位置',
      request: '第一拍先空半拍，再敲一下。第二拍均匀敲两下。',
      score: ['late', 'pair'], blanks: [0],
      takeaway: '拍头留空时，仍要在心里数出前半拍。',
    },
    {
      meter: '3/4', title: '听准最后两拍',
      request: '第一拍已写好。第二拍敲一下，第三拍分成等长的两下。',
      score: ['pair', 'one', 'pair'], blanks: [1, 2],
      takeaway: '中间一拍起音一次，末拍起音两次，两拍一样长。',
    },
    {
      meter: '6/8', title: '听出两组鼓点',
      request: '每组三格。第一组每格都敲，第二组先长后短。',
      score: ['three', 'long'], blanks: [0, 1],
      takeaway: '两组都占三格。第二组的两下之间，留出一格不敲。',
    },
  ],
]

export function duet(studio: { day: string; orders: Pick<StudioOrder, 'levelId' | 'student'>[] } | undefined, today: string) {
  if (studio?.day !== today) return undefined
  return (studio.orders.find(o => o.levelId.startsWith('theory-rhythm-')) ?? studio.orders[0])?.student
}

export function tiles(task: Bar): Card[] {
  return task.meter === '6/8' ? ['short', 'three', 'long'] : ['one', 'pair', 'late']
}

export function width(task: Bar) {
  return task.meter === '6/8' ? 3 : 2
}

export function position(task: Bar, i: number) {
  return '第 ' + (i + 1) + (width(task) === 2 ? ' 拍' : ' 组')
}

export function description(id: Card) {
  return CARDS[id].text
}

export function beats(id: Card) {
  return CARDS[id].notes.flatMap(n => Array.from({ length: Math.abs(n) }, (_, i) => Number(n > 0 && !i)))
}

export interface Draft {
  line: (Card | null)[]
  index: number
  done: boolean
  mistakes: number
  clue: boolean
  difference?: { index: number; slot: number; extra: boolean }
}

export function startBar(task: Bar): Draft {
  return {
    line: task.score.map((id, i) => task.blanks.includes(i) ? null : id),
    index: task.blanks[0], done: false, mistakes: 0, clue: false,
  }
}

export function choose(task: Bar, state: Draft, index: number): Draft {
  if (state.done || !task.blanks.includes(index)) return state
  return { ...state, index }
}

export function place(task: Bar, state: Draft, id: Card): Draft {
  if (state.done || !tiles(task).includes(id) || !task.blanks.includes(state.index) ||
    state.line[state.index] === id) return state
  const line = state.line.slice()
  line[state.index] = id
  const index = task.blanks.find(i => line[i] === null) ?? state.index
  return { ...state, index, line, difference: undefined }
}

export function clearBeat(task: Bar, state: Draft): Draft {
  if (state.done || !task.blanks.includes(state.index) || !state.line[state.index]) return state
  const line = state.line.slice()
  line[state.index] = null
  return { ...state, line, difference: undefined }
}

export function showClue(state: Draft): Draft {
  return state.done || state.clue ? state : { ...state, clue: true }
}

export function complete(line: Draft['line']): line is Card[] {
  return line.every(id => id !== null)
}

/** 按拍内的起音位置评判，先引导修改第一处差异，保留其余选择。 */
export function checkBar(task: Bar, state: Draft): Draft {
  if (state.done || state.difference || !complete(state.line)) return state
  for (const index of task.blanks) {
    const expected = beats(task.score[index])
    const slot = beats(state.line[index]).findIndex((hit, i) => hit !== expected[i])
    if (slot < 0) continue
    return {
      ...state, index, mistakes: state.mistakes + 1,
      difference: { index, slot, extra: !expected[slot] },
    }
  }
  return { ...state, done: true }
}

export function feedback(task: Bar, state: Draft, label = position) {
  if (state.done) return task.takeaway
  if (state.difference) {
    const { index, slot, extra } = state.difference
    const when = width(task) === 3 ? '第 ' + (slot + 1) + ' 格' : slot ? '后半拍' : '前半拍'
    return label(task, index) + '的' + when + (extra ? '多敲了一下。' : '漏敲了一下。')
  }
  if (complete(state.line)) return '排满了。试听或核对吧。'
  return '选一张节奏卡，放进' + label(task, state.index) + '。'
}

export function result(state: Draft) {
  return state.clue ? '提示后完成' : state.mistakes ? '调整后完成' : '一次排对'
}

/** 90 拍/分（四分音符）或 60 拍/分（附点四分音符）。两者每格都是 1/3 秒。 */
export function clip(task: Bar, line: readonly Card[], metronome: boolean): Clip {
  const steps: Step[] = []
  line.forEach((id, i) => {
    CARDS[id].notes.forEach((n, j) => {
      const accent = n < 0 ? undefined : j ? 1 : i ? 2 : 3
      steps.push({ notes: [], units: Math.abs(n), label: n < 0 ? '休' : '敲', accent })
    })
  })
  return { title: task.title, detail: task.meter, unit: 1 / 3, steps, tick: metronome ? width(task) : undefined }
}

export function slotFor(track: Clip, step: number) {
  return track.steps.slice(0, step).reduce((total, item) => total + item.units, 0)
}
