import { HALF_BEAT, MUSIC, PARTS, type Part } from './studioScore'

/** 只在用户主动演奏后创建。预排整首小品，音符起点与暂停都以音频时钟为准。 */
export class StudioAudio {
  private readonly master: GainNode
  private readonly tracks = new Map<Part, GainNode>()
  private readonly piano: PeriodicWave
  private readonly bow: PeriodicWave
  private readonly brush: AudioBuffer
  private readonly notes = new Set<AudioScheduledSourceNode>()
  private origin = Infinity

  constructor(readonly ctx: BaseAudioContext, players: readonly string[]) {
    const bus = ctx.createGain()
    this.master = bus
    bus.gain.value = 0.77
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -11
    limiter.knee.value = 7
    limiter.ratio.value = 4
    limiter.attack.value = 0.003
    limiter.release.value = 0.22
    bus.connect(limiter).connect(ctx.destination)

    // 短反射让弦乐和钢琴听起来在同一间屋内，干声仍然清晰。
    const room = ctx.createConvolver()
    const tail = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 1.4), ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const f = tail.getChannelData(c)
      for (let i = Math.ceil(ctx.sampleRate * 0.017); i < f.length; i++) {
        f[i] = (Math.random() * 2 - 1) * (1 - i / f.length) ** 4
      }
    }
    room.buffer = tail
    const wet = ctx.createGain()
    wet.gain.value = 0.16
    bus.connect(room).connect(wet).connect(limiter)
    for (const part of PARTS) {
      const track = ctx.createGain()
      track.gain.value = part === 'lead' || part === 'piano' || players.includes(part) ? 1 : 0
      const pan = ctx.createStereoPanner()
      pan.pan.value = { lead: 0.08, piano: -0.23, pitch: 0.34, theory: -0.34, rhythm: 0 }[part]
      track.connect(pan).connect(bus)
      this.tracks.set(part, track)
    }
    const wave = (tones: number[]) => ctx.createPeriodicWave(new Float32Array(tones.length), new Float32Array(tones))
    this.piano = wave([0, 1, 0.38, 0.21, 0.08, 0.085, 0.032, 0.024, 0.014])
    this.bow = wave([0, 1, 0.41, 0.31, 0.22, 0.17, 0.15, 0.06, 0.07, 0.04, 0.02])
    this.brush = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.13), ctx.sampleRate)
    const noise = this.brush.getChannelData(0)
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1
  }

  mix(part: Part, active: boolean) {
    this.tracks.get(part)!.gain.setTargetAtTime(active ? 1 : 0, this.ctx.currentTime, 0.035)
  }

  private sound(source: AudioScheduledSourceNode, at: number, until: number) {
    source.onended = () => this.notes.delete(source)
    source.start(at)
    this.notes.add(source)
    source.stop(until)
  }

  private play(midi: number, at: number, length: number, velocity: number, part?: Part) {
    const ctx = this.ctx
    const gain = ctx.createGain()
    gain.connect(part ? this.tracks.get(part)! : this.master)
    const amp = gain.gain
    const hz = 440 * 2 ** ((midi - 69) / 12)
    amp.setValueAtTime(0, at)
    if (part === 'rhythm') {
      if (midi === 36) {
        const osc = ctx.createOscillator()
        osc.frequency.setValueAtTime(136, at)
        osc.frequency.exponentialRampToValueAtTime(58, at + 0.095)
        amp.linearRampToValueAtTime(0.24 * velocity, at + 0.005)
        amp.exponentialRampToValueAtTime(0.0001, at + 0.26)
        osc.connect(gain)
        this.sound(osc, at, at + 0.28)
      } else {
        const source = ctx.createBufferSource()
        source.buffer = this.brush
        const band = ctx.createBiquadFilter()
        band.type = 'bandpass'
        band.frequency.value = 4200
        amp.linearRampToValueAtTime(0.11 * velocity, at + 0.01)
        amp.exponentialRampToValueAtTime(0.0001, at + 0.12)
        source.connect(band).connect(gain)
        this.sound(source, at, at + 0.13)
      }
      return
    }
    const osc = ctx.createOscillator()
    osc.frequency.value = hz
    if (part === 'pitch' || part === 'theory') {
      const level = velocity * (part === 'pitch' ? 0.11 : 0.08)
      if (part === 'pitch') {
        osc.setPeriodicWave(this.bow)
        const lfo = ctx.createOscillator()
        const amount = ctx.createGain()
        amount.gain.value = 8
        lfo.frequency.value = 5.1
        lfo.connect(amount).connect(osc.detune)
        this.sound(lfo, at, at + length + 0.25)
      }
      amp.linearRampToValueAtTime(level, at + 0.23)
      amp.linearRampToValueAtTime(level * 0.86, at + length - 0.12)
      amp.linearRampToValueAtTime(0, at + length + 0.23)
      osc.connect(gain)
      this.sound(osc, at, at + length + 0.25)
      return
    }

    const level = velocity * (part === 'piano' ? 0.19 : 0.28)
    const damp = ctx.createBiquadFilter()
    damp.type = 'lowpass'
    damp.frequency.setValueAtTime(Math.min(6000, hz * 10 + 900), at)
    damp.frequency.exponentialRampToValueAtTime(1.7 * hz + 260, at + 0.35)
    osc.setPeriodicWave(this.piano)
    osc.connect(damp).connect(gain)
    amp.linearRampToValueAtTime(level, at + 0.007)
    amp.exponentialRampToValueAtTime(level * 0.53, at + 0.12)
    amp.exponentialRampToValueAtTime(level * 0.38 * Math.exp(-length), at + length)
    amp.exponentialRampToValueAtTime(0.0001, at + length + 0.52)
    this.sound(osc, at, at + length + 0.54)
  }

  key(midi: number) {
    this.play(midi, this.ctx.currentTime + 0.004, 0.68, 0.94)
  }

  start() {
    this.origin = this.ctx.currentTime + 0.12
    for (const note of MUSIC) {
      this.play(note.midi, this.origin + note.step * HALF_BEAT, note.length * HALF_BEAT, note.velocity, note.part)
    }
  }

  get position() {
    return this.ctx.currentTime - this.origin
  }

  stop() {
    for (const source of this.notes) source.stop()
    this.notes.clear()
  }
}
