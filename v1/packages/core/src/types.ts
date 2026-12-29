/** 与 v0.7 的单帧音高检测结果一致。 */
export interface PitchResult {
  /** 频率（Hz），0 表示未检测到稳定音高。 */
  freq: number
  rms: number
  clarity: number
}
