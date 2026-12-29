import { SR, N, type Stereo } from './wave'
const beat = 0.75,
  T = 2 * Math.PI,
  { sin, pow } = Math
// 伴奏只渲染一次，保留结尾前尚未衰减的尾音。
let backing: Stereo | undefined
export function render(chord: number[]): Stereo {
  const L = backing?.[0].slice() ?? new Float32Array(N),
    R = backing?.[1].slice() ?? new Float32Array(N)
  function note(midi: number, start: number, hold: number, amp: number, kind: number, pan = 0) {
    let base = Math.round(start * beat * SR),
      freq = 440 * pow(2, (midi - 69) / 12),
      f = (T * freq) / SR,
      l = amp * Math.sqrt((1 - pan) * 0.5),
      rt = amp * Math.sqrt((1 + pan) * 0.5),
      d = hold * beat,
      [atk, rel, fall] = [
        [0.004, 0.41, 1.14],
        [0.24, 0.48, 0.39],
        [0.006, 0.56, 1.65],
        [0.082, 0.16, 0.52],
        [0.009, 0.35, 1.45],
      ][kind],
      n = Math.min(N - base, Math.ceil(SR * (d + rel * 5)))
    for (let j = 0; j < n; j++) {
      let t = j / SR,
        x = f * j,
        a = (1 - Math.exp(-t / atk)) * Math.exp(-t * fall - Math.max(0, t - d) / rel),
        q = 0
      if (kind === 0)
        q =
          sin(x) +
          0.32 * sin(2.001 * x + 0.12) * Math.exp(-2 * t) +
          0.16 * sin(3.006 * x + 0.08) * Math.exp(-2.6 * t) +
          0.043 * sin(5.02 * x) * Math.exp(-5 * t) +
          0.22 * sin(1.002 * x)
      if (kind === 1)
        q =
          0.55 * sin(x) +
          0.31 * sin(x * 1.002) +
          0.23 * sin(x * 0.998) +
          0.15 * sin(x * 2 + 0.6 * sin(t * 3)) +
          0.09 * sin(x * 3)
      if (kind === 2)
        q =
          sin(x) +
          0.28 * sin(2.002 * x) * Math.exp(-t * 2) +
          0.34 * sin(x * 3.014) * Math.exp(-t * 3) +
          0.14 * sin(5.12 * x + 0.2) * Math.exp(-t * 4) +
          0.07 * sin(x * 7.94) * Math.exp(-t * 9)
      if (kind === 4) q = sin(x) + 0.43 * sin(2 * x) + 0.11 * sin(3.001 * x)
      L[base + j] += q * a * l
      R[base + j] += q * a * rt
    }
  }
  if (!backing) {
    const chords = [
      [48, 55, 62, 67],
      [41, 48, 57, 65],
      [43, 50, 59, 65],
    ]
    chords.forEach((a, i) => {
      note(a[0] - 12, i * 4 + 0.003, 3.3, 0.133, 4, -0.03)
      a.forEach((m, j) => note(m, 4 * i + 0.013 * j, 3.28, 0.06, 1, j % 2 ? 0.47 : -0.47))
      ;[0, 1, 2, 3, 2, 1, 3, 1].forEach((j, k) =>
        note(a[j], 4 * i + k * 0.5, 1.08, k === 0 ? 0.154 : k === 4 ? 0.104 : 0.079, 0, j * 0.15 - 0.36),
      )
    })

    ;[67, 72, 74, 79, 74, 72, 69, 67, 65, 67, 71, 74].forEach((m, i) =>
      note(m, i, 0.79, i % 4 === 3 ? 0.185 : 0.208, 2, 0.12),
    )
    backing = [L.slice(), R.slice()]
  }
  // 低音跟随根音，所有声部使用同一组编辑后的音高。
  note(chord[0] - 24, 12, 3, 0.18, 4)
  note(chord[0] - 12, 12, 3.3, 0.115, 0, -0.14)
  chord.forEach((pitch, i) => {
    note(pitch, 12, 3.1, [0.18, 0.3, 0.137][i], 0, [-0.25, 0, 0.26][i])
    note(pitch, 12.005, 2.65, i === 1 ? 0.126 : 0.077, 1, (i - 1) * 0.4)
  })
  for (let j = 0; j < 3; j++) {
    let l = [1937, 3163, 5051][j],
      r = [2347, 3557, 4877][j],
      q = [0.154, 0.118, 0.12][j]
    for (let i = Math.max(l, r); i < N; i++) {
      L[i] += q * R[i - l]
      R[i] += q * L[i - r]
    }
  }
  for (let j = 0; j < N; j++) {
    const fade = 1.15 * Math.min(1, (N - j) / SR / 0.54)
    L[j] = Math.max(-1, Math.min(1, L[j] * fade))
    R[j] = Math.max(-1, Math.min(1, R[j] * fade))
  }
  return [L, R]
}
