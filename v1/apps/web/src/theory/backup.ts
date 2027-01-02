import { CUSTOM_LEVELS_KEY } from './customLevels'
import { LEVEL_DRAFT_KEY } from './levelDraft'
import { THEORY_LEVELS } from './levels'
import { MOCK_DRAFT_KEY, MOCK_RESULT_KEY, MOCK_TOTAL, validateMock, type MockResult } from './mock'
import { allAttempts, emptyProgress, MEMBERS, RECENT_LIMIT, totalStars, UPGRADES, type TheoryProgress } from './room'
import { THEORY_STORAGE_KEY } from './storage'
import { FACILITIES, isStoredStudio } from './studio'
import type { TheoryLevel } from './types'
import { record, integer, label, strings, isCustomLevel, isRoundId, checkBackupField as check } from './validate'

interface Backup {
  kind: 'solfege.theory.backup'
  version: 1
  exportedAt: string
  progress: TheoryProgress
  customLevels: TheoryLevel[]
  mock: MockResult | null
}

function date(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}
function validateProgress(p: unknown, levels: Map<string, TheoryLevel>): asserts p is TheoryProgress {
  check(record(p) && integer(p.points) && record(p.bestStars) && record(p.upgrades), '进度')
  // 删除导入关卡会保留历史星级与结算，仍允许备份这些历史记录。
  const known = (id: string) => levels.has(id) || (id.startsWith('custom-') && id.length > 7)
  check(Object.entries(p.bestStars).every(([id, n]) => known(id) && integer(n, 3)), '最佳星')
  check(Object.entries(p.upgrades).every(([id, n]) =>
    UPGRADES.some(u => u.id === id && integer(n, u.costs.length)) ||
    FACILITIES.some(f => f.id === id && integer(n, 1))), '琴房等级')
  check(p.studio === undefined || isStoredStudio(p.studio, p.upgrades), '琴行经营')
  check(strings(p.members) && p.members.every(id => MEMBERS.some(m => m.id === id)), '团员')
  check(p.importedBalances === undefined || (strings(p.importedBalances) &&
    p.importedBalances.every(v => /^[a-f0-9]{64}$/.test(v))), '合并记录')
  check(Array.isArray(p.attempts) && p.attempts.length <= RECENT_LIMIT, '结算记录')
  check(p.archive === undefined || Array.isArray(p.archive), '历史记录')
  const seen = new Set<string>()
  const rounds = new Set<string>()
  for (const a of [...(p.archive ?? []), ...p.attempts]) {
    check(record(a) && label(a.levelId) && known(a.levelId) && date(a.finishedAt) &&
      integer(a.total) && a.total > 0 && integer(a.correct, a.total) && integer(a.maxCombo, a.total) &&
      integer(a.points) && integer(a.stars, 3), '关卡结算')
    const key = JSON.stringify([a.finishedAt, a.levelId])
    check(!seen.has(key), '重复结算')
    seen.add(key)
    if (a.roundId !== undefined) {
      check(isRoundId(a.roundId) && a.kind === undefined && !a.levelId.startsWith('custom-'), '关卡轮次')
      const round = JSON.stringify([a.levelId, a.roundId])
      check(!rounds.has(round), '重复的关卡轮次')
      rounds.add(round)
    }
    if (a.answers === undefined) a.answers = [] // 旧版只有结算汇总。
    const questions = levels.get(a.levelId)?.questions
    check(Array.isArray(a.answers) && (a.answers.length === 0 || a.answers.length === a.total), '作答记录')
    check(a.kind === undefined || (a.kind === 'review' && a.total === 1 && a.answers.length === 1 &&
      a.stars === 0 && a.points === 0 && a.maxCombo === 0), '专项复习')
    const ids = new Set<string>()
    for (const ans of a.answers) {
      check(record(ans) && label(ans.questionId) && typeof ans.correct === 'boolean' &&
        !ids.has(ans.questionId) && (!questions || questions.some(q => q.id === ans.questionId)), '作答题号')
      ids.add(ans.questionId)
    }
    check(!a.answers.length || a.answers.filter(ans => ans.correct).length === a.correct, '答对数')
  }
}

/** 旧成绩只使用已校验的统计与题号，题面和图片从当前题库读取。 */
export function lastMockReview(): MockResult | null {
  try {
    const result: unknown = JSON.parse(globalThis.localStorage.getItem(MOCK_RESULT_KEY) ?? 'null')
    validateMock(result)
    if (!result || result.total !== MOCK_TOTAL) return null
    const wrong = result.wrong.map(({ levelId, question }) => {
      const level = THEORY_LEVELS.find(l => l.id === levelId)!
      return { levelId, question: level.questions.find(q => q.id === question.id)! }
    })
    // 题目可能已修订。只在题面、图、选项和判分均一致时恢复原卷的选择。
    const unchanged = wrong.every(({ question }, index) => {
      const old = result.wrong[index].question
      return question.prompt === old.prompt && question.image === old.image && question.answer === old.answer &&
        question.options.length === old.options.length && question.options.every((option, i) => option === old.options[i])
    })
    return { ...result, wrong, wrongMarks: unchanged ? result.wrongMarks : undefined }
  } catch {
    return null
  }
}

export function parseBackup(raw: string): Backup {
  let b: unknown
  try { b = JSON.parse(raw) } catch { throw new Error('文件不是有效的 JSON') }
  if (record(b) && b.kind === 'solfege.theory.raw') throw new Error('原始副本只供排查，请选择学习记录或可用记录备份。')
  check(record(b) && b.kind === 'solfege.theory.backup' && b.version === 1, '文件类型或版本')
  check(date(b.exportedAt) && Array.isArray(b.customLevels) && b.customLevels.every(isCustomLevel), '日期或导入关卡')
  const levels = new Map([...THEORY_LEVELS, ...b.customLevels].map(l => [l.id, l]))
  check(levels.size === THEORY_LEVELS.length + b.customLevels.length, '重复关卡')
  validateProgress(b.progress, levels)
  validateMock(b.mock)
  return { kind: b.kind, version: b.version, exportedAt: b.exportedAt,
    progress: b.progress, customLevels: b.customLevels, mock: b.mock }
}

const keys = [THEORY_STORAGE_KEY, CUSTOM_LEVELS_KEY, MOCK_RESULT_KEY]
export function isLearningKey(key: string | null) {
  return key === null || keys.includes(key)
}
function snapshot() {
  try { return keys.map(key => localStorage.getItem(key)) }
  catch { throw new Error('无法读取学习记录。请检查浏览器的存储权限。') }
}
function serialize(values: (string | null)[]) {
  const [progress, customLevels, mock] = values
  return JSON.stringify({ kind: 'solfege.theory.backup', version: 1, exportedAt: new Date().toISOString(),
    progress: progress === null ? emptyProgress() : JSON.parse(progress),
    customLevels: customLevels === null ? [] : JSON.parse(customLevels),
    mock: mock === null ? null : JSON.parse(mock) }, null, 2)
}
function checkedCopy(values: (string | null)[]) {
  const json = serialize(values)
  parseBackup(json)
  return json
}

export function exportBackup() {
  const values = snapshot()
  try { return checkedCopy(values) }
  catch { throw new Error('本机记录存在无法识别的内容。请先下载原始副本。') }
}

const partNames = ['闯关和琴房进度', '自编题库', '最近模考']

/** 只处理三个学习键。优先保留能一同校验的最多部分，冲突时优先保留学习进度。 */
export function backupRecovery() {
  const values = snapshot()
  try {
    checkedCopy(values)
    return null
  } catch {
    // 确认下载前按原始内容比较，生成时间仅写入文件名。
    const raw = JSON.stringify({ kind: 'solfege.theory.raw', version: 1,
      records: Object.fromEntries(keys.map((key, i) => [key, values[i]])) }, null, 2)
    const present = partNames.filter((_, i) => values[i] !== null)
    for (const included of [[0, 1], [0, 2], [1, 2], [0], [1], [2]]) {
      if (!included.every(i => values[i] !== null)) continue
      const selected = values.map((value, i) => included.includes(i) ? value : null)
      try {
        const portable = checkedCopy(selected)
        const kept = included.map(i => partNames[i])
        return { raw, portable, kept, omitted: present.filter(name => !kept.includes(name)) }
      } catch { /* 继续检查较小的组合，不修改原数据。 */ }
    }
    return { raw, portable: null, kept: [], omitted: present }
  }
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  if (record(v)) return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
  return JSON.stringify(v)
}
// 收信和收纳不会产生消费或收入，不能仅凭布置不同就合并两次余额。
function balanceKey(progress: TheoryProgress) {
  const { importedBalances, ...balance } = progress
  if (balance.studio) {
    const { album, decor, ...business } = balance.studio
    balance.studio = business
  }
  return canonical(balance)
}
async function balanceStamp(progress: TheoryProgress) {
  const bytes = new TextEncoder().encode(balanceKey(progress))
  // 从局域网 HTTP 打开的手机浏览器通常不提供 SubtleCrypto，按需加载本地实现。
  const hash = globalThis.crypto?.subtle
    ? new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))
    : (await import('@noble/hashes/sha2.js')).sha256(bytes)
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')
}

function merge(local: Backup, incoming: Backup, stamp: string) {
  const levels = new Map(local.customLevels.map(l => [l.id, l]))
  for (const l of incoming.customLevels) {
    const old = levels.get(l.id)
    if (old && canonical(old) !== canonical(l)) throw new Error(`关卡编号冲突：${l.id}。本机记录已保留。`)
    levels.set(l.id, l)
  }
  const p = local.progress, add = incoming.progress
  const id = (a: TheoryProgress['attempts'][number]) => JSON.stringify([a.finishedAt, a.levelId])
  const attempts = new Map(allAttempts(p).map(a => [id(a), a]))
  let shared = false, earned = 0
  for (const a of allAttempts(add)) {
    const old = attempts.get(id(a))
    if (old) {
      check(canonical(old) === canonical(a), '同次结算内容冲突')
      shared = true
    } else {
      attempts.set(id(a), a)
      earned += a.points
    }
  }
  const stamps = new Set(p.importedBalances)
  if (!stamps.has(stamp) && balanceKey(p) !== balanceKey(add)) {
    p.points += shared ? Math.min(add.points, earned) : add.points
    check(integer(p.points), '合并后的练习点')
  }
  stamps.add(stamp)
  for (const s of add.importedBalances ?? []) stamps.add(s)
  p.importedBalances = [...stamps]
  for (const [k, n] of Object.entries(add.bestStars)) if (n >= (p.bestStars[k] ?? 0)) p.bestStars[k] = n
  for (const [k, n] of Object.entries(add.upgrades)) p.upgrades[k] = Math.max(p.upgrades[k] ?? 0, n)
  const unlocked = MEMBERS.filter(m => m.unlockStars <= totalStars(p)).map(m => m.id)
  p.members = [...new Set([...p.members, ...add.members, ...unlocked])]
  if (add.studio) {
    const studio = p.studio ?? add.studio
    studio.delivered = Math.max(studio.delivered, add.studio.delivered)
    if (add.studio.album) {
      const album = studio.album ?? {}
      for (const [name, count] of Object.entries(add.studio.album)) album[name] = Math.max(album[name] ?? 0, count)
      studio.album = album
    }
    p.studio = studio
  }
  const ordered = [...attempts.values()].sort((a,b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt))
  p.attempts = ordered.slice(-RECENT_LIMIT)
  if (ordered.length > RECENT_LIMIT) p.archive = ordered.slice(0, -RECENT_LIMIT)
  else delete p.archive
  const mock = local.mock ?? incoming.mock
  return [JSON.stringify(p), JSON.stringify([...levels.values()]), mock && JSON.stringify(mock)]
}

type Change = { store: Storage; key: string; next: string | null }
function commit(changes: Change[]) {
  const previous = changes.map(({store, key}) => store.getItem(key))
  const put = ({store, key}: Change, value: string | null) =>
    value === null ? store.removeItem(key) : store.setItem(key, value)
  let applied = 0
  try {
    for (const change of changes) { put(change, change.next); applied++ }
  } catch (error) {
    for (let i = applied - 1; i >= 0; i--) put(changes[i], previous[i])
    throw error
  }
}

function backupTotals({ progress, customLevels, mock }: Backup) {
  return {
    attempts: progress.attempts.length + (progress.archive?.length ?? 0),
    points: progress.points,
    stars: totalStars(progress),
    custom: customLevels.length,
    delivered: progress.studio?.delivered ?? 0,
    studioDay: progress.studio?.day,
    mock: mock ? `${mock.correct}/${mock.total}` : null,
  }
}

type KeepCopy = (json: string) => void
export type BackupPlan = Awaited<ReturnType<typeof prepareBackup>>

function importSource() {
  const before = snapshot()
  let copy: string
  try { copy = checkedCopy(before) }
  catch { throw new Error('本机记录存在无法识别的内容，合并已停止。请先下载原始副本。') }
  return { before, copy, draft: sessionStorage.getItem(LEVEL_DRAFT_KEY) }
}

/** ADR-041。预览只读。闭包保留校验过的同一份结果，确认时不再重新推算或读取文件。 */
export async function prepareBackup(raw: string, source = importSource()) {
  const { before, copy, draft } = source
  const local = parseBackup(copy), incoming = parseBackup(raw)
  const current = backupTotals(local)
  const file = backupTotals(incoming)
  const next = merge(local, incoming, await balanceStamp(incoming.progress))
  // 两份各自有效的存档，合并后也可能出现已删除关卡与新题库的题号冲突。
  const after = backupTotals(parseBackup(serialize(next)))
  let applied = false
  function assertCurrent() {
    if (applied || snapshot().some((v, i) => v !== before[i]) || sessionStorage.getItem(LEVEL_DRAFT_KEY) !== draft) {
      throw new Error('本机记录已更新，请重新选择文件。')
    }
  }
  assertCurrent()
  return {
    local: current, file, after, exportedAt: incoming.exportedAt, clearsLevel: draft !== null,
    apply(keepCopy: KeepCopy) {
      assertCurrent()
      keepCopy(copy)
      assertCurrent()
      commit([
        ...keys.map((key, i) => ({ store: localStorage, key, next: next[i] })),
        { store: sessionStorage, key: LEVEL_DRAFT_KEY, next: null },
      ])
      applied = true
    },
  }
}

/** 已有程序调用仍在读取导入文件之前保留本机副本。页面使用上面的两步操作。 */
export async function importBackup(raw: string, keepCopy: KeepCopy) {
  const source = importSource()
  keepCopy(source.copy)
  const plan = await prepareBackup(raw, source)
  plan.apply(() => {})
}

export function resetLearningData() {
  commit([...keys.map(key => ({store: localStorage, key, next: null})),
    {store: sessionStorage, key: LEVEL_DRAFT_KEY, next: null},
    {store: sessionStorage, key: MOCK_DRAFT_KEY, next: null}])
}
