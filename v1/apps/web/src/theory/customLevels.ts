import type { TheoryLevel } from './types'
import { isCustomLevel } from './validate'

export const CUSTOM_LEVELS_KEY = 'solfege.theory.custom.v1'

function storage(): Storage {
  const store = (globalThis as { localStorage?: Storage }).localStorage
  if (!store) throw new Error('无法读取本机存储')
  return store
}

/** 即使浏览器拒绝写入，仍应能读取已有题库。普通页面跳过坏记录，编辑不能默默丢弃它们。 */
export function readEditableLevels(strict = true): TheoryLevel[] {
  let raw: string | null
  try {
    raw = storage().getItem(CUSTOM_LEVELS_KEY)
  } catch {
    throw new Error('无法读取题库。请检查浏览器对本机存储的权限。')
  }
  if (raw === null) return []
  let records: unknown
  const damaged = '本机题库存在损坏的记录，未覆盖原文件。请先到学习报告导出备份。'
  try { records = JSON.parse(raw) } catch { throw new Error(damaged) }
  if (!Array.isArray(records)) throw new Error(damaged)
  const byId = new Map<string, TheoryLevel>()
  for (const value of records) {
    if (isCustomLevel(value) && !byId.has(value.id)) byId.set(value.id, value)
    else if (strict) throw new Error(damaged)
  }
  return [...byId.values()]
}

export function loadCustomLevels(): TheoryLevel[] {
  try { return readEditableLevels(false) } catch { return [] }
}

export function saveCustomLevels(levels: TheoryLevel[]) {
  if (!levels.every(isCustomLevel) || new Set(levels.map(level => level.id)).size !== levels.length) {
    throw new Error('题库编号重复或内容不完整。请修正后重试。')
  }
  try {
    storage().setItem(CUSTOM_LEVELS_KEY, JSON.stringify(levels))
  } catch {
    throw new Error('未能保存题库。请检查本机存储空间和浏览器权限后重试。')
  }
}

export function removeCustomLevel(id: string, original?: TheoryLevel): TheoryLevel[] {
  const levels = readEditableLevels()
  const current = levels.find(level => level.id === id)
  if (!current || (original && JSON.stringify(current) !== JSON.stringify(original))) {
    throw new Error('题库已在其他页面更新。请核对列表后再删除。')
  }
  const next = levels.filter(level => level.id !== id)
  saveCustomLevels(next)
  return next
}

export function restoreCustomLevel(level: TheoryLevel, index?: number) {
  const levels = readEditableLevels()
  if (levels.some(entry => entry.id === level.id)) throw new Error('已有同编号的关卡，未覆盖新版。')
  levels.splice(index ?? levels.length, 0, level)
  saveCustomLevels(levels)
  return levels
}

/** 旧题可重排、增加解释或补题，但不能把一道题的记录转给另一道题。 */
export function preservesQuestions(previous: TheoryLevel, next: TheoryLevel) {
  const byId = new Map(next.questions.map(q => [q.id, q]))
  return previous.id === next.id && previous.questions.every(q => {
    const other = byId.get(q.id)
    return other && q.prompt === other.prompt && q.answer === other.answer && q.image === other.image &&
      q.options.length === other.options.length && q.options.every((opt, i) => opt === other.options[i])
  })
}
