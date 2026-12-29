import type { Clip } from './examples'

const semitones: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

export function midi(pitch: string) {
  const match = /^([A-G])([♯♭]?)([2-6])$/.exec(pitch)
  if (!match) throw new Error('无效音名 ' + pitch)
  const [, name, sign, octave] = match
  return (Number(octave) + 1) * 12 + semitones[name] + (sign === '♯' ? 1 : sign === '♭' ? -1 : 0)
}

export function frequency(note: number) {
  return 440 * 2 ** ((note - 69) / 12)
}

export type Sound = {
  at: number
  duration: number
  hz: number
  level: number
  kind: 'key' | 'beat' | 'tick'
}

export interface Frame {
  at: number
  end: number
  clip: number
  step: number
}

export interface Plan {
  length: number
  frames: Frame[]
  sounds: Sound[]
}

const seconds = (n: number) => Math.round(n * 1e6) / 1e6

type PlaybackClip = Clip & { tickOffset?: number }

/** 分步试听仍按原片段数拍。用基本单位计算到下一次正拍的距离，慢放时一起缩放。 */
export function singleStep(clip: Clip, index: number): PlaybackClip {
  const before = clip.steps.slice(0, index).reduce((sum, step) => sum + step.units, 0)
  const tickOffset = clip.tick ? Math.ceil(before / clip.tick) * clip.tick - before : 0
  return { ...clip, steps: [clip.steps[index]], tickOffset }
}

/** 使用离散起音点，声音与图共享同一组时间。慢速改变间隔与时值，保留所有频率。 */
export function clipsToPlan(clips: readonly PlaybackClip[], slow = false): Plan {
  const sounds: Sound[] = []
  const frames: Frame[] = []
  let length = 0

  function chord(notes: string[], at: number, duration: number, gain: number) {
    for (const note of notes) sounds.push({
      at, duration, hz: frequency(midi(note)), level: gain / Math.sqrt(notes.length), kind: 'key',
    })
  }

  clips.forEach((clip, i) => {
    const unit = clip.unit * (slow ? 4 / 3 : 1)
    const start = length + (i ? 0.46 : 0)
    let elapsed = 0
    clip.steps.forEach(({ units, notes, accent }, step) => {
      const at = seconds(start + elapsed * unit)
      elapsed += units
      const end = seconds(start + elapsed * unit)
      frames.push({ at, end, clip: i, step })
      if (accent) {
        sounds.push({
          at, duration: Math.min(end - at, 0.16), hz: [0, 460, 355, 270][accent],
          level: [0, 0.088, 0.145, 0.212][accent], kind: 'beat',
        })
      } else {
        chord(notes, at, end - at, 0.2)
      }
    })
    length = seconds(start + elapsed * unit)
    if (clip.support) chord(clip.support, start, length - start, 0.09)
    if (clip.tick) {
      for (let t = clip.tickOffset ?? 0; t < elapsed; t += clip.tick) {
        sounds.push({ at: seconds(start + t * unit), duration: 0.055, hz: 1740, level: 0.039, kind: 'tick' })
      }
    }
  })
  return { sounds, frames, length }
}

export function frameAt(plan: Plan, position: number) {
  return plan.frames.find(frame => frame.at <= position && position < frame.end)
}
