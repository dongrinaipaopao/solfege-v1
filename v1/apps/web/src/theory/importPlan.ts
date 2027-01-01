import { preservesQuestions, readEditableLevels, saveCustomLevels } from './customLevels'
import { allAttempts, type TheoryProgress } from './room'
import type { TheoryLevel } from './types'
import { hasScore, missingScores } from './scoreCatalog'

type Action = 'add' | 'same' | 'update' | 'copy'

interface ImportItem {
  action: Action
  source: TheoryLevel
  previous?: TheoryLevel
  level: TheoryLevel
}
export interface ImportPlan { items: ImportItem[]; repair?: true }

function identical(a: TheoryLevel, b: TheoryLevel) {
  // 批次中的顺序不是题目身份。重导同一题库时不改变在首页的位置。
  return JSON.stringify(a) === JSON.stringify({ ...b, id: a.id, index: a.index })
}

function plan(levels: TheoryLevel[], current: TheoryLevel[], progress: TheoryProgress, repair?: true): ImportPlan {
  const byId = new Map(current.map(l => [l.id, l]))
  const linked = new Set([
    ...allAttempts(progress).map(a => a.levelId), ...Object.keys(progress.bestStars),
    ...(progress.studio?.orders.map(order => order.levelId) ?? []),
  ])
  const requested = new Set(levels.map(level => level.id))
  const reserved = new Set([...requested, ...linked, ...byId.keys()])
  const items: ImportItem[] = []
  for (const source of levels) {
    const previous = byId.get(source.id)
    if (previous && identical(previous, source)) {
      items.push({ action: 'same', previous, source, level: previous })
      continue
    }
    if (repair || (linked.has(source.id) && (!previous || !preservesQuestions(previous, source)))) {
      let n = 2
      let id = source.id + '-' + n
      // 另存同一份 CSV 时复用已有副本，不无限创建同一关。
      while (reserved.has(id)) {
        const copy = byId.get(id)
        if (copy && !requested.has(id) && identical(copy, source)) break
        id = source.id + '-' + ++n
      }
      const copy = byId.get(id)
      items.push({ action: copy ? 'same' : 'copy', previous, source, level: copy ?? { ...source, id } })
      reserved.add(id)
    } else if (previous) {
      items.push({ action: 'update', previous, source, level: { ...source, index: previous.index } })
    } else {
      items.push({ action: 'add', source, level: source })
    }
  }
  return repair ? { items, repair } : { items }
}

/** 修订仅更换失效谱例。即便原课没有成绩，也保留原件并另存独立关卡。 */
export function prepareRepair(original: TheoryLevel, choices: ReadonlyMap<number, string>, progress: TheoryProgress) {
  const saved = readEditableLevels()
  const current = saved.find(level => level.id === original.id)
  if (!current || JSON.stringify(current) !== JSON.stringify(original)) {
    throw new Error('原关卡有变化，请重新选择要修订的关卡。')
  }
  const missing = missingScores(original)
  if (!missing.length || choices.size !== missing.length || !missing.every(index => hasScore(choices.get(index) ?? ''))) {
    throw new Error('请为每处缺图选择一张内置谱例。')
  }
  const revised = {
    ...original, title: original.title + ' · 修订版',
    concept: choices.has(-1) ? { ...original.concept, image: choices.get(-1)! } : original.concept,
    questions: original.questions.map((q, i) => choices.has(i) ? { ...q, image: choices.get(i)! } : q),
  }
  return plan([revised], saved, progress, true)
}

export function prepareImport(levels: TheoryLevel[], progress: TheoryProgress) {
  return plan(levels, readEditableLevels(), progress)
}

/** 提交时重新核对即将改动的关卡。别的页同时添加的不相关题目也要保留。 */
export function commitImport(preview: ImportPlan, progress: TheoryProgress) {
  const current = readEditableLevels()
  const fresh = plan(preview.items.map(item => item.source), current, progress, preview.repair)
  if (JSON.stringify(fresh) !== JSON.stringify(preview)) {
    throw new Error('题库或练习记录有变化，请重新校验后再导入。')
  }
  const byId = new Map(current.map(level => [level.id, level]))
  for (const item of fresh.items) byId.set(item.level.id, item.level)
  const next = [...byId.values()]
  if (fresh.items.some(item => item.action !== 'same')) saveCustomLevels(next)
  return next
}
