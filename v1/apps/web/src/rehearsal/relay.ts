import { CARDS, clip, feedback, position, type Bar, type Card, type Draft } from './score'
import type { Clip } from '../listen/examples'

export type Meter = Bar['meter']
export const METERS: readonly Meter[] = ['2/4', '3/4', '6/8']

// 已发出的题码要一直能用。这里固定卡片编号，界面上的显示顺序可以另行调整。
const SIMPLE: readonly Card[] = ['one', 'pair', 'late']
const COMPOUND: readonly Card[] = ['long', 'short', 'three']
const alphabet = (meter: Meter) => meter === '6/8' ? COMPOUND : SIMPLE
export const perBar = (meter: Meter) => meter === '3/4' ? 3 : 2
const capacity = (meter: Meter) => 3 ** (2 * perBar(meter))

/** 两小节共用一行草稿。所有位置均可修改。 */
function fromIndex(meter: Meter, index: number): Bar {
  const cards = alphabet(meter)
  const count = perBar(meter) * 2
  const blanks = Array.from({ length: count }, (_, i) => i)
  return {
    meter, title: '听鼓接力', request: '', takeaway: '两小节都对了。', blanks,
    score: blanks.map(i => cards[Math.floor(index / 3 ** (count - i - 1)) % 3]),
  }
}

export function editor(meter: Meter) {
  return fromIndex(meter, 0)
}

function indexOf(meter: Meter, score: readonly Card[]) {
  const cards = alphabet(meter)
  if (score.length !== perBar(meter) * 2 || score.some(id => !cards.includes(id))) {
    throw new Error('两小节需要填满对应拍号的节奏卡')
  }
  return score.reduce((n, id) => n * 3 + cards.indexOf(id), 0)
}

function checkDigit(text: string) {
  const sum = Array.from(text).reduce((n, digit, i) => n + Number(digit) * (i % 2 ? 1 : 3), 0)
  return String((10 - sum % 10) % 10)
}

export function relayCode(meter: Meter, score: readonly Card[]) {
  const n = String(indexOf(meter, score)).padStart(3, '0')
  return meter[0] + '-' + n + '-' + checkDigit(meter[0] + n)
}

/** 允许抄录时使用全角数字、分隔空格或短横，拒绝混入的文字和多余数字。 */
export function readRelay(raw: string): Bar | undefined {
  if (raw.length > 32) return
  const text = raw.trim().replace(/[０-９]/g, n => String(n.charCodeAt(0) - 0xff10))
  if (!/^[236](?:[\s－-]?\d){4}$/.test(text)) return
  const input = text.replace(/[\s－-]/g, '')
  if (checkDigit(input.slice(0, 4)) !== input[4]) return
  const meter = METERS.find(m => m[0] === input[0])
  const id = Number(input.slice(1, 4))
  if (!meter || id >= capacity(meter)) return
  return fromIndex(meter, id)
}

/** 再听一题时从剩余编号中抽取，即使连续抽到同一个随机数也能换题。 */
export function surprise(meter: Meter, previous?: Bar, random = Math.random) {
  const last = previous?.meter === meter ? indexOf(meter, previous.score) : -1
  const id = Math.floor(random() * (capacity(meter) - Number(last >= 0)))
  return fromIndex(meter, last >= 0 && id >= last ? id + 1 : id)
}

export function barLabel(task: Bar, index: number) {
  const count = perBar(task.meter)
  return '第 ' + (Math.floor(index / count) + 1) + ' 小节' + position(task, index % count)
}

export function relayFeedback(task: Bar, draft: Draft) {
  return feedback(task, draft, barLabel)
}

export function revision(task: Bar, first: readonly Card[]) {
  const i = first.findIndex((id, j) => id !== task.score[j])
  if (i === -1) return task.takeaway
  return barLabel(task, i) + '从「' + CARDS[first[i]].name + '」改成了「' + CARDS[task.score[i]].name + '」。'
}

export function hintFor(task: Bar, index: number) {
  return barLabel(task, index) + '用「' + CARDS[task.score[index]].name + '」。'
}

/**
 * 只在比较不同版本时留间隔。每小节单独定重音，随后合并成一次连奏。
 * 每格都走一次光标，长音后半格不重复敲，听写时也不会泄露节奏型。
 */
export function relayClip(task: Bar, line: readonly Card[], tick: boolean, measure?: 0 | 1): Clip {
  const n = perBar(task.meter)
  const bars = [line.slice(0, n), line.slice(n)]
  const tracks = (measure === undefined ? bars : [bars[measure]]).map(row => clip(task, row, tick))
  const steps = tracks.flatMap(track => track.steps.flatMap(step =>
    Array.from({ length: step.units }, (_, j) => ({
      ...step, units: 1, accent: j ? undefined : step.accent, label: j ? '延续' : step.label,
    }))))
  return { ...tracks[0], steps }
}
