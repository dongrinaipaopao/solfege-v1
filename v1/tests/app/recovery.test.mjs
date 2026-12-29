import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { backupRecovery, exportBackup, importBackup, parseBackup } from './.build/apps/web/src/theory/backup.js'
import { CUSTOM_LEVELS_KEY } from './.build/apps/web/src/theory/customLevels.js'
import { LEVEL_DRAFT_KEY } from './.build/apps/web/src/theory/levelDraft.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { MOCK_RESULT_KEY, drawMock, gradeMock, saveMockResult } from './.build/apps/web/src/theory/mock.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import {
  THEORY_STORAGE_KEY, loadProgress, recordAttempt, readProgressSource, saveProgress, visitStudio,
} from './.build/apps/web/src/theory/storage.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

const result = () => {
  const paper = drawMock()
  return gradeMock(paper, paper.map(item => item.question.answer))
}
const progress = { ...emptyProgress(), points: 23 }
const practice = {
  levelId: THEORY_LEVELS[0].id, answers: [{ questionId: 'q1', correct: true }], total: 1,
  correct: 1, stars: 3, points: 3, maxCombo: 1, finishedAt: new Date().toISOString(),
}

test('读不出的原件不会被进店、交卷或后续保存当作空存档覆盖', () => {
  for (const broken of ['{raw', '', 'false', '[]', 'null', '{"points":"bad"}', '{"attempts":[null]}']) {
    localStorage.setItem(THEORY_STORAGE_KEY, broken)
    assert.equal(visitStudio(THEORY_LEVELS).issue, 'damaged')
    assert.equal(recordAttempt(practice, THEORY_LEVELS[0], THEORY_LEVELS).saved, false)
    assert.equal(saveProgress(progress), false)
    assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), broken)
  }
  localStorage.setItem(MOCK_RESULT_KEY, '{bad')
  assert.equal(saveMockResult(result()), false)
  assert.equal(localStorage.getItem(MOCK_RESULT_KEY), '{bad')
})

test('一次读失败、跨页变化和真正没有存档各自处理', t => {
  assert.equal(readProgressSource().issue, null)
  const source = readProgressSource()
  assert.equal(saveProgress(progress), true)
  assert.equal(saveProgress(emptyProgress(), source), false)
  const proto = Object.getPrototypeOf(localStorage)
  const get = proto.getItem
  let fail = true
  t.mock.method(proto, 'getItem', function (key) {
    if (fail && key === THEORY_STORAGE_KEY) { fail = false; throw Error('读取被拒') }
    return get.call(this, key)
  })
  assert.equal(visitStudio(THEORY_LEVELS).issue, 'blocked')
  assert.deepEqual(loadProgress(), progress)
  fail = true
  assert.throws(backupRecovery, /存储权限/)
  assert.equal(recordAttempt(practice, THEORY_LEVELS[0]).saved, true)
  assert.equal(loadProgress().points, 26)
})

test('损坏的自编题可留原件，隔离其他键和草稿，可用副本能在空白环境恢复', async () => {
  saveProgress(progress)
  const mock = result()
  saveMockResult(mock)
  const broken = '{"有一段原文没有结束'
  localStorage.setItem(CUSTOM_LEVELS_KEY, broken)
  localStorage.setItem('unrelated', '请不要带走这行')
  sessionStorage.setItem(LEVEL_DRAFT_KEY, '私人草稿')
  assert.throws(exportBackup, /原始副本/)
  const { raw, portable, omitted } = backupRecovery()
  assert.deepEqual(omitted, ['自编题库'])
  assert.equal(JSON.parse(raw).records[CUSTOM_LEVELS_KEY], broken)
  assert.doesNotMatch(raw + portable, /请不要带走|私人草稿/)
  assert.throws(() => parseBackup(raw), /原始副本只供排查/)
  assert.equal(localStorage.getItem(CUSTOM_LEVELS_KEY), broken)
  assert.equal(parseBackup(portable).mock.correct, mock.total)
  await assert.rejects(importBackup(portable, () => {}), /合并已停止/)
  localStorage.clear()
  await importBackup(portable, () => {})
  assert.equal(loadProgress().points, 23)
  assert.equal(backupRecovery(), null)
  assert.equal(JSON.parse(localStorage.getItem(MOCK_RESULT_KEY)).correct, mock.total)
})

test('三份记录均无法解析时仅提供原始副本，明确拒绝用空文件冒充恢复', () => {
  for (const key of [THEORY_STORAGE_KEY, CUSTOM_LEVELS_KEY, MOCK_RESULT_KEY]) localStorage.setItem(key, '???')
  const { raw, portable, omitted } = backupRecovery()
  assert.equal(omitted.length, 3)
  assert.equal(portable, null)
  assert.deepEqual(Object.values(JSON.parse(raw).records), ['???', '???', '???'])
})

test('普通手机地址和本机使用相同的备份去重标识，切换环境不会重复入账', async () => {
  saveProgress(progress)
  const copy = exportBackup()
  localStorage.clear()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
  try {
    Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true })
    await importBackup(copy, () => {})
    assert.equal(loadProgress().points, 23)
  } finally {
    Object.defineProperty(globalThis, 'crypto', descriptor)
  }
  const after = loadProgress()
  assert.equal(after.importedBalances.length, 1)
  saveProgress({ ...after, points: 11 })
  await importBackup(copy, () => {})
  assert.equal(loadProgress().points, 11)
  assert.deepEqual(loadProgress().importedBalances, after.importedBalances)
})

test('外层 JSON 完整但琴房或逐题明细损坏时，跨日进店不冲掉原件，旧汇总仍可续练', () => {
  const yesterday = new Date(2026, 11, 28, 10)
  const today = new Date(2026, 11, 29, 10)
  const { studio } = visitStudio(THEORY_LEVELS, yesterday).progress
  const invalid = { ...practice, answers: [{ questionId: 'q1', correct: 'false' }] }
  for (const partial of [
    { studio: { ...studio, album: { 阿澄: 3, 小鱼: '2' } } },
    { studio: { ...studio, delivered: -1 } },
    { studio: { ...studio, orders: [studio.orders[0], studio.orders[0]] } },
    { studio: { ...studio, decor: { hidden: ['lamp'] } } },
    { studio: { ...studio, special: { mode: 'stage', orderId: '已失效' } } },
    { attempts: [invalid] },
    { archive: [invalid] },
    { archive: [{ ...practice, answers: {} }] },
    { attempts: [{ ...practice, correct: { error: '损坏的数值' } }] },
  ]) {
    const raw = JSON.stringify({ ...progress, ...partial })
    localStorage.setItem(THEORY_STORAGE_KEY, raw)
    assert.equal(visitStudio(THEORY_LEVELS, today).issue, 'damaged', JSON.stringify(partial))
    assert.equal(recordAttempt(practice).saved, false)
    assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), raw)
    assert.equal(JSON.parse(backupRecovery().raw).records[THEORY_STORAGE_KEY], raw)
  }
  const { answers, ...summary } = practice
  localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify({ ...progress, attempts: [summary], studio }))
  assert.equal(visitStudio(THEORY_LEVELS, today).issue, null)
  assert.equal(recordAttempt({ ...practice, finishedAt: today.toISOString() }).saved, true)
  assert.equal(parseBackup(exportBackup()).progress.attempts.length, 2)
})

test('旧模考成绩可读但明细已经损坏时保留原件，健康的旧卷可更新', () => {
  const score = result()
  for (const partial of [
    { topics: null }, { wrong: '丢失' }, { topics: [] },
    { total: score.total - 1, correct: score.correct - 1 },
  ]) {
    const raw = JSON.stringify({ ...score, ...partial })
    localStorage.setItem(MOCK_RESULT_KEY, raw)
    assert.equal(saveMockResult(score), false)
    assert.equal(localStorage.getItem(MOCK_RESULT_KEY), raw)
  }
  const old = { ...score, total: 20, correct: 20, topics: score.topics.slice(0, 20) }
  localStorage.setItem(MOCK_RESULT_KEY, JSON.stringify(old))
  assert.equal(saveMockResult(score), true)
  assert.equal(parseBackup(exportBackup()).mock.total, 40)
})

test('通知只同步既有课表，空记录和无课表的旧备份不会被改写，主动开门才排课', () => {
  const today = new Date(2026, 11, 30, 15)
  const tomorrow = new Date(2026, 11, 31, 9)
  assert.equal(visitStudio(THEORY_LEVELS, today, 'sync').progress.studio, undefined)
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), null)
  const legacy = JSON.stringify({ points: 12, attempts: [] })
  localStorage.setItem(THEORY_STORAGE_KEY, legacy)
  assert.equal(visitStudio(THEORY_LEVELS, today, 'sync').progress.points, 12)
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), legacy)
  const active = visitStudio(THEORY_LEVELS, today).progress
  assert.equal(active.studio.day, '2026-12-30')
  assert.deepEqual(visitStudio(THEORY_LEVELS, today, 'sync').progress, active)
  const next = visitStudio(THEORY_LEVELS, tomorrow, 'sync').progress
  assert.equal(next.studio.day, '2026-12-31')
  assert.equal(next.points, 12)
  assert.deepEqual(loadProgress(), next)
})
