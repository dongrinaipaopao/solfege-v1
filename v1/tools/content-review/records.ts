import { THEORY_LEVELS as levels } from '../../apps/web/src/theory/levels'
import { lessonPair } from '../../apps/web/src/listen/examples'
import type { TheoryLevel } from '../../apps/web/src/theory/types'

declare const __REVISION__: string
export const revision = __REVISION__
export const choices = ['待核', '无异议', '建议修改', '存疑'] as const
export type Status = typeof choices[number]
export type Note = { status: Status; text: string }
export type Notes = Record<string, Note>
export const blank: Note = { status: '待核', text: '' }
export const maxText = 800

function items(level: TheoryLevel) {
  const pair = lessonPair(level.id)
  if (!pair) throw Error('缺少示范 ' + level.id)
  const prefix = level.knowledgePoint.slice(0, 4)
  const common = { level, prefix, pair }
  const concept = level.concept
  return [
    { ...common, key: level.id + '/audio', label: '示范', category: '声音示范', intro: pair.cue,
      detail: pair.clips.map((clip, i) => (i ? 'B ' : 'A ') + clip.title + '　' + clip.detail).join('\n') },
    { ...common, key: level.id + '/concept', label: '概念', category: '概念卡', intro: concept.definition,
      detail: [...concept.points, concept.example, ...concept.pitfalls].filter(Boolean).join('\n') },
    ...level.questions.map((q, i) => ({
      ...common, key: level.id + '/' + q.id, label: String(i + 1), category: '第 ' + (i + 1) + ' 题',
      intro: q.prompt, detail: q.options[q.answer] + '　' + q.explanation,
    })),
  ]
}

export const groups = levels.map(items)
export const all = groups.flat()
export type Item = typeof all[number]
export const byKey = new Map(all.map((item, i) => [item.key, i]))
// 2026-12-24 历史审计优先项（12 张概念卡、9 道题）。只决定浏览顺序，不代表当前题目有误或教师已签核。
export const priorityKeys = new Set([
  'theory-ledger-01/concept',
  'theory-ornament-01/concept',
  'theory-dotted-01/concept',
  'theory-tuplet-01/concept',
  'theory-anacrusis-01/concept',
  'theory-natural-interval-01/concept',
  'theory-secondary-chord-01/concept',
  'theory-nonchord-tone-01/concept',
  'theory-harmonic-minor-01/concept',
  'theory-church-mode-01/concept',
  'theory-pentatonic-modulation-01/concept',
  'theory-tonal-analysis-01/concept',
  'theory-ornament-01/q5',
  'theory-tuplet-01/q3',
  'theory-natural-interval-01/q5',
  'theory-secondary-chord-01/q2',
  'theory-nonchord-tone-01/q3',
  'theory-harmonic-minor-01/q4',
  'theory-church-mode-01/q1',
  'theory-pentatonic-modulation-01/q3',
  'theory-tonal-analysis-01/q5',
])
if (priorityKeys.size !== 21 || [...priorityKeys].some(key => !byKey.has(key))) {
  throw Error('重点复核清单与题库稳定编号不一致。')
}
const kind = 'solfege.content-review'

export function progressFile(notes: Notes, item: Item) {
  return JSON.stringify({ kind, version: 1, revision, current: item.key, notes }, null, 2)
}

export async function readProgress(source: File) {
  if (source.size > 2 * 1024 * 1024) throw Error('文件超过 2 MB，请确认选择的是本页导出的 JSON。')
  return readFile(await source.text())
}

export function readFile(text: string): { notes: Notes; index: number } {
  let data: unknown
  try { data = JSON.parse(text) } catch { throw Error('文件不是有效的 JSON。') }
  if (!object(data) || data.kind !== kind || data.version !== 1) throw Error('需要本页导出的复核进度 JSON。')
  if (data.revision !== revision) throw Error('题库或声音版本不同，未覆盖当前批注。请用原版本打开。')
  if (typeof data.current !== 'string' || !byKey.has(data.current) || !object(data.notes)) throw Error('无法定位复核记录。')
  const notes: Notes = {}
  for (const [key, note] of Object.entries(data.notes)) {
    if (!byKey.has(key) || !object(note) || typeof note.text !== 'string' || note.text.length > maxText ||
        !choices.some(choice => choice === note.status)) throw Error('批注内容无法识别，当前进度已保留。')
    notes[key] = { text: note.text, status: note.status as Status }
  }
  return { notes, index: byKey.get(data.current)! }
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cell(text: string) {
  // 兼容逗号、引号、换行。批注首字符像公式时按文本处理，原文保留在 JSON。
  const value = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(text) ? "'" + text : text
  return '"' + value.replaceAll('"', '""') + '"'
}

function table(extra: string[], fields: (item: Item) => string[]) {
  const columns = ['内容版本', '关卡', '名称', '位置', '稳定编号', '题干或提示', '对照内容或登记答案与解析', ...extra]
  const rows = all.map(item => [
    revision, item.prefix, item.level.title, item.category, item.key, item.intro, item.detail, ...fields(item),
  ])
  return '\uFEFF' + [columns, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function csvFile(notes: Notes) {
  return table(['复核状态', '意见'], item => {
    const note = notes[item.key] ?? blank
    return [note.status, note.text]
  })
}

// 只并排展示原稿。未作结论与「无异议」分别处理，不按文件顺序替人裁决。
export type Draft = { name: string; notes: Notes }
export function compare(drafts: Draft[]) {
  const entries = all.map(item => {
    const notes = drafts.map(draft => draft.notes[item.key] ?? blank)
    const marks = notes.filter(n => n.status !== '待核')
    const disagree = new Set(marks.map(n => n.status)).size > 1
    const flag = marks.some(n => n.status !== '无异议')
    const text = notes.some(n => n.text.trim())
    const hint = disagree ? '结论不同' : flag ? '需讨论' : text ? '有批注' : marks.length ? '已标记' : '待核'
    return { item, notes, marked: !!marks.length, hint, discuss: flag || text }
  })
  const discussion = entries.filter(e => e.discuss)
  return {
    marked: entries.filter(e => e.marked).length,
    conflicts: discussion.filter(e => e.hint === '结论不同').length,
    discussion,
    csv: () => table(['核对提示', ...drafts.flatMap((_, i) => ['稿件 ' + (i + 1) + ' 状态', '稿件 ' + (i + 1) + ' 意见'])],
      item => {
        const row = entries[byKey.get(item.key)!]
        return [row.hint, ...row.notes.flatMap(n => [n.status, n.text])]
      }),
  }
}

export function download(name: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
