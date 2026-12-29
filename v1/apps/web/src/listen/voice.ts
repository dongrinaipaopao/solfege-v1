import type { Plan } from './timeline'

/**
 * 本地短示范音色。单一音频时钟预排全段，避免在手机上用定时器逐个起音。
 * 保持同一音色与响度规则，区分节奏的鼓点与正拍的轻响。
 */
export function schedule(ctx: BaseAudioContext, plan: Plan, start: number) {
  const bus = ctx.createGain()
  bus.gain.value = 0.82
  bus.connect(ctx.destination)
  const piano = ctx.createPeriodicWave(new Float32Array(9),
    new Float32Array([0, 1, 0.38, 0.18, 0.088, 0.052, 0.031, 0.021, 0.014]))
  const voices: OscillatorNode[] = []

  for (const { at, duration, level, hz, kind } of plan.sounds) {
    const when = start + at
    const end = when + duration
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    const gain = amp.gain
    const attack = Math.min(duration * 0.12, kind === 'key' ? 0.008 : 0.002)
    gain.setValueAtTime(0, when)
    gain.linearRampToValueAtTime(level, when + attack)
    osc.frequency.setValueAtTime(hz, when)

    if (kind === 'key') {
      osc.setPeriodicWave(piano)
      const release = Math.min(duration * 0.25, 0.11)
      gain.exponentialRampToValueAtTime(level * 0.64, when + Math.min(0.12, duration * 0.38))
      gain.exponentialRampToValueAtTime(level * 0.38, end - release)
      gain.exponentialRampToValueAtTime(0.0001, end)
    } else {
      // 鼓点迅速降频，正拍轻响则不降频，二者同时出现也能区分。
      if (kind === 'beat') {
        osc.type = 'triangle'
        osc.frequency.exponentialRampToValueAtTime(hz * 0.51, when + 0.048)
      }
      gain.exponentialRampToValueAtTime(0.0001, end)
    }
    osc.connect(amp).connect(bus)
    osc.start(when)
    osc.stop(end)
    voices.push(osc)
  }
  return () => {
    const now = ctx.currentTime
    bus.gain.setTargetAtTime(0, now, 0.003)
    for (const voice of voices) voice.stop(now + 0.016)
  }
}
