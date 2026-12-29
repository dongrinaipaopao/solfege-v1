import type { TheoryLevel } from './types'

export interface Chapter {
  id: string
  name: string
  /** 考纲编号前缀：A 记谱、B 节奏、C 音程、D 和弦、E 调式。 */
  prefix: string
}

/** 章节顺序即考纲顺序；首页、报告和模拟卷都按这个顺序展示。 */
export const CHAPTERS: readonly Chapter[] = [
  { id: 'notation', name: '记谱', prefix: 'A' },
  { id: 'rhythm', name: '节奏', prefix: 'B' },
  { id: 'interval', name: '音程', prefix: 'C' },
  { id: 'chord', name: '和弦', prefix: 'D' },
  { id: 'mode', name: '调式', prefix: 'E' },
]

/** 导入关卡若既没有考纲编号也不认识章节名，收进这里，不硬塞进内置章节。 */
export const CUSTOM_CHAPTER: Chapter = { id: 'custom', name: '我的题库', prefix: 'Z' }

/**
 * 判断一个关卡属于哪一章：先看知识点编号（A-01），再看章节名（音程）。
 * 两条都不命中就归到「我的题库」，避免导入题被错放进内置章节。
 */
export function chapterFor(level: TheoryLevel): Chapter {
  const prefix = level.knowledgePoint.trim().slice(0, 1).toUpperCase()
  const byPrefix = CHAPTERS.find(chapter => chapter.prefix === prefix)
  if (byPrefix) return byPrefix
  const name = level.chapter.trim()
  return CHAPTERS.find(chapter => chapter.name === name) ?? CUSTOM_CHAPTER
}

/** CSV 导入的关卡 id 统一带 custom- 前缀（见 import.ts）。 */
function isImported(level: TheoryLevel): boolean {
  return level.id.startsWith('custom-')
}

export interface ChapterGroup {
  chapter: Chapter
  levels: TheoryLevel[]
}

/** 按章节分组，章节按考纲顺序，章内按关序号；空章节不出现。 */
export function groupByChapter(levels: readonly TheoryLevel[]): ChapterGroup[] {
  const order = [...CHAPTERS, CUSTOM_CHAPTER]
  const groups: ChapterGroup[] = []
  for (const chapter of order) {
    const items = levels
      .filter(level => chapterFor(level).id === chapter.id)
      // 内置关卡按关序号，导入关卡排在后面，保持考纲顺序不被自编题打乱。
      .sort(
        (a, b) =>
          Number(isImported(a)) - Number(isImported(b)) ||
          a.index - b.index ||
          a.title.localeCompare(b.title),
      )
    if (items.length > 0) groups.push({ chapter, levels: items })
  }
  return groups
}
