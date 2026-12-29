import type { LevelReport } from './report'
import { MASTERED_PERCENT } from './review'
import { chapterFor } from './chapters'

export const lessonFilters = {
  all: '全部关卡', wrong: '待订正', due: '到期回顾',
  weak: '待巩固', new: '未练过', mastered: '已掌握',
  score: '有谱例', custom: '自编题',
} as const
export type LessonFilter = keyof typeof lessonFilters
export interface LookupState {
  query: string
  filter: LessonFilter
}

function simplify(text: string) {
  return text.normalize('NFKC')
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/#/g, '♯')
    .replace(/升\s*([a-g])/ig, '$1♯')
    .replace(/降\s*([a-g])/ig, '$1♭')
    .replace(/\bb([A-G])\b/g, '$1♭')
    .replace(/\b([A-G])b\b/g, '$1♭')
    .replace(/(^|[^a-g])([♯♭])([a-g])/ig, '$1$3$2')
    .toUpperCase()
}

/** 索引只包含教学概念和关卡元数据，题干、选项与解析不参与查找。 */
export function indexLessons(
  items: readonly LevelReport[], wrong: readonly { levelId: string }[], due: readonly { levelId: string }[],
) {
  const mistakes = new Set(wrong.map(e => e.levelId))
  const recalls = new Set(due.map(e => e.levelId))
  return items.map(item => {
    const { level, mastery } = item
    const { definition, points, example, pitfalls } = level.concept
    const chapter = chapterFor(level)
    const search = (s: string) => simplify(s).replace(/\s/g, '')
    const filters: LessonFilter[] = ['all']
    filters.push(!mastery.answered ? 'new' : mastery.percent >= MASTERED_PERCENT ? 'mastered' : 'weak')
    if (level.id.startsWith('custom-')) filters.push('custom')
    if (level.concept.image || level.questions.some(q => q.image)) filters.push('score')
    if (mistakes.has(level.id)) filters.push('wrong')
    if (recalls.has(level.id)) filters.push('due')
    const code = search(level.knowledgePoint).match(/^[A-E]-\d{2}/)?.[0]
    const heading = [level.title, level.knowledgePoint, chapter.name, level.chapter].map(search)
    const body = [definition, ...points, example, ...pitfalls].filter(Boolean).map(text => ({ text, key: search(text) }))
    return { item, filters, code, chapter, heading, body }
  })
}

function terms(query: string) {
  return simplify(query.trim())
    .replace(/\b([A-E])\s*-?\s*(\d{2})\b/g, '$1-$2')
    .replace(/\b([A-E])-(\d)\b/g, '$1-0$2')
    .split(/\s+/).filter(Boolean)
}

/** 同时匹配全部关键词。命中名称的排在正文之前，同分保留章节顺序。 */
export function lookup(index: ReturnType<typeof indexLessons>, query: string, filter: LessonFilter) {
  const words = terms(query)
  return index.flatMap(row => {
    if (!row.filters.includes(filter)) return []
    let rank = 0
    let excerpt
    for (const word of words) {
      if (/^[A-E]-\d\d$/.test(word)) {
        if (row.code !== word) return []
      } else if (/^[A-E]$/.test(word)) {
        if (row.chapter.prefix !== word) return []
      } else if (!row.heading.includes(word)) {
        if (row.heading.some(s => s.includes(word))) rank++
        else {
          const match = row.body.find(line => line.key.includes(word))
          if (!match) return []
          rank += words.length + 1
          excerpt ??= match.text
        }
      }
    }
    return [{ ...row, excerpt, rank }]
  }).sort((a, b) => a.rank - b.rank)
}
