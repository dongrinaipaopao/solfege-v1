export const SR = 32000,
  DUR = 12,
  N = SR * DUR
export type Stereo = [Float32Array, Float32Array]
export function wavefile(pair: Stereo) {
  const ab = new ArrayBuffer(44 + N * 4),
    v = new DataView(ab),
    txt = (at: number, s: string) => [...s].forEach((l, i) => v.setUint8(at + i, l.charCodeAt(0))),
    u32 = (at: number, x: number) => v.setUint32(at, x, true),
    u16 = (at: number, x: number) => v.setUint16(at, x, true)
  txt(0, 'RIFF')
  u32(4, N * 4 + 36)
  txt(8, 'WAVEfmt ')
  u32(16, 16)
  u16(20, 1)
  u16(22, 2)
  u32(24, SR)
  u32(28, SR * 4)
  u16(32, 4)
  u16(34, 16)
  txt(36, 'data')
  u32(40, N * 4)
  for (let j = 0; j < N; j++) {
    v.setInt16(44 + j * 4, pair[0][j] * 32767, true)
    v.setInt16(46 + j * 4, pair[1][j] * 32767, true)
  }
  return new Uint8Array(ab)
}
