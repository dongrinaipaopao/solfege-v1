import type { TheoryLevel } from './types'
import { CHAPTERS, chapterFor } from './chapters'

/** One cell per illustration. Keep imported levels distinct even when they have a syllabus code. */
const treasures = { prize: 40, book: 41, compass: 42, bag: 43, lighthouse: 44, bell: 45, sail: 46, pearl: 47 }

export function Treasure({ name }: { name: keyof typeof treasures }) {
  return <AtlasToken index={treasures[name]} />
}

export function LevelArt({ level }: { level: TheoryLevel }) {
  const chapter = CHAPTERS.indexOf(chapterFor(level))
  if (chapter < 0 || level.id.startsWith('custom-') || level.index > 8) return <Treasure name="bag" />
  return <AtlasToken index={chapter * 8 + level.index - 1} />
}

// 前两张 480px 图集里的乐器跨过了等分线。按原画边界取景，避免缩小时露出相邻图标。
// 左、上、右、下，单位为图集像素。第三张保留规则网格。
const windows = [
  [16, 3, 116, 121], [124, 17, 236, 117], [248, 7, 354, 119], [356, 21, 475, 116],
  [4, 122, 124, 237], [128, 123, 237, 235], [250, 120, 349, 236], [353, 132, 477, 231],
  [10, 241, 116, 347], [123, 247, 238, 351], [251, 239, 354, 350], [368, 238, 461, 350],
  [24, 353, 103, 472], [134, 352, 227, 473], [248, 352, 346, 473], [366, 351, 465, 473],
  [29, 9, 107, 117], [133, 21, 228, 112], [256, 11, 324, 119], [353, 13, 465, 117],
  [39, 123, 90, 231], [116, 136, 234, 221], [237, 133, 348, 225], [355, 126, 464, 231],
  [17, 235, 113, 348], [115, 243, 229, 347], [253, 233, 313, 353], [353, 234, 462, 343],
  [14, 358, 117, 466], [126, 353, 221, 465], [245, 354, 331, 467], [360, 351, 466, 470],
] as const

function tokenStyle(index: number) {
  const column = index % 4
  const row = Math.floor(index / 4) % 4
  if (index >= windows.length) return { backgroundPosition: `${column * 100 / 3}% ${row * 100 / 3}%` }
  const [left, top, right, bottom] = windows[index]
  const w = right - left
  const h = bottom - top
  const box = Math.max(120, w, h)
  return {
    width: `${w / box * 100}%`, height: `${h / box * 100}%`,
    backgroundPosition: `${left / (480 - w) * 100}% ${top / (480 - h) * 100}%`,
    backgroundSize: `${480 / w * 100}% ${480 / h * 100}%`,
  }
}

function AtlasToken({ index }: { index: number }) {
  return (
    <span aria-hidden="true" className="atlas-token">
      <i data-sheet={Math.floor(index / 16)} style={tokenStyle(index)} />
    </span>
  )
}

export function Starlight() {
  return (
    <span className="starlight" aria-hidden="true">
      <i /><i /><i /><i /><i /><i />
    </span>
  )
}
