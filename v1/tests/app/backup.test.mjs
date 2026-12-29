import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { exportBackup, importBackup, resetLearningData } from './.build/apps/web/src/theory/backup.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { LEVEL_DRAFT_KEY } from './.build/apps/web/src/theory/levelDraft.js'
import { drawMock, gradeMock, MOCK_DRAFT_KEY, MOCK_RESULT_KEY } from './.build/apps/web/src/theory/mock.js'
import { THEORY_STORAGE_KEY as progressKey } from './.build/apps/web/src/theory/storage.js'
import { CUSTOM_LEVELS_KEY } from './.build/apps/web/src/theory/customLevels.js'
import { CSV_TEMPLATE, previewImport } from './.build/apps/web/src/theory/import.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })

test.beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
const builtin = THEORY_LEVELS[0]
function attempt(minute) {
  return { levelId: builtin.id, finishedAt: new Date(1700000000000 + minute * 60000).toISOString(),
    total: 1, correct: 1, points: 3, maxCombo: 1, stars: 3, answers: [{ questionId: 'q1', correct: true }] }
}
const copy = () => JSON.parse(exportBackup())
const merge = b => importBackup(JSON.stringify(b), () => {})
test('两份独立进度合并星级、余额、导入题、最近模考与最近五十条结算，重复导入不重复入账', async () => {
  const incoming = copy()
  incoming.progress.points = 75
  incoming.progress.bestStars[builtin.id] = 3
  incoming.progress.attempts = Array.from({ length: 25 }, (_, i) => attempt(i))
  incoming.customLevels = previewImport(CSV_TEMPLATE).levels
  const paper = drawMock()
  incoming.mock = gradeMock(paper, paper.map(item => item.question.answer))
  const local = copy().progress
  local.points = 80
  local.bestStars[builtin.id] = 2
  local.attempts = Array.from({ length: 30 }, (_, i) => attempt(i + 25))
  localStorage.setItem(progressKey, JSON.stringify(local))
  await merge(incoming)
  const result = copy()
  assert.equal(result.progress.points, 155)
  assert.equal(result.progress.bestStars[builtin.id], 3)
  assert.equal(result.progress.attempts.length, 50)
  assert.deepEqual(result.progress.attempts[0], attempt(5))
  assert.deepEqual(result.customLevels, incoming.customLevels)
  assert.deepEqual(result.mock, incoming.mock)
  await merge(incoming)
  assert.deepEqual(copy().progress, result.progress)
})

test('坏 JSON、版本、缺字段、非法题号与冲突题库均在备份后拒绝，四个键保持原值', async () => {
  localStorage.setItem(CUSTOM_LEVELS_KEY, JSON.stringify(previewImport(CSV_TEMPLATE).levels))
  const original = copy()
  const variants = ['{', '{}', JSON.stringify({...original, version: 2})]
  for (const mutate of [
    b => delete b.progress.points,
    b => { b.progress.archive = [{ ...attempt(0), points: -1 }] },
    b => { b.progress.attempts = [{ ...attempt(0), kind: 'review' }] },
    b => { b.progress.archive = [attempt(0)]; b.progress.attempts = [attempt(0)] },
    b => { b.customLevels[0].questions[0].answer = 8 },
    b => { b.customLevels[0].title = '同编号的不同题库' },
    b => { const a = attempt(1); a.answers[0].questionId = 'missing'; b.progress.attempts = [a] },
    b => { b.mock = {total: 40, correct: 39, topics: [], wrong: []} },
  ]) {
    const b = structuredClone(original); mutate(b); variants.push(JSON.stringify(b))
  }
  const raw = localStorage.getItem(CUSTOM_LEVELS_KEY)
  sessionStorage.setItem('solfege.theory.mock.draft.v1', 'existing draft')
  for (const v of variants) {
    let saved
    await assert.rejects(importBackup(v, s => { saved = JSON.parse(s) }))
    assert.deepEqual(saved.customLevels, original.customLevels)
    assert.equal(localStorage.getItem(CUSTOM_LEVELS_KEY), raw)
    assert.equal(localStorage.getItem(progressKey), null)
    assert.equal(localStorage.getItem(MOCK_RESULT_KEY), null)
    assert.equal(sessionStorage.getItem('solfege.theory.mock.draft.v1'), 'existing draft')
  }
})

test('写第二个存储键失败时回滚已写进度', async () => {
  const incoming = copy()
  incoming.progress.points = 11
  const proto = Object.getPrototypeOf(localStorage), set = proto.setItem
  proto.setItem = function (key, value) {
    if (key === CUSTOM_LEVELS_KEY) throw new Error('quota')
    return set.call(this,key,value)
  }
  try { await assert.rejects(merge(incoming), /quota/) } finally { proto.setItem = set }
  assert.equal(localStorage.getItem(progressKey), null)
  resetLearningData()
})

test('清空时模考草稿删除失败，已移除的关卡草稿和进度一起回滚', t => {
  const progress = JSON.stringify(copy().progress)
  localStorage.setItem(progressKey, progress)
  sessionStorage.setItem(LEVEL_DRAFT_KEY, 'level')
  sessionStorage.setItem(MOCK_DRAFT_KEY, 'mock')
  const proto = Object.getPrototypeOf(sessionStorage)
  const remove = proto.removeItem
  t.mock.method(proto, 'removeItem', function (key) {
    if (key === MOCK_DRAFT_KEY) {
      assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null)
      throw new Error('denied')
    }
    return remove.call(this, key)
  })
  assert.throws(resetLearningData, /denied/)
  assert.equal(localStorage.getItem(progressKey), progress)
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), 'level')
  assert.equal(sessionStorage.getItem(MOCK_DRAFT_KEY), 'mock')
})

test('恢复备份成功才清理关卡草稿，备份文件不包含草稿', async () => {
  sessionStorage.setItem(LEVEL_DRAFT_KEY, 'pending-level')
  assert.doesNotMatch(exportBackup(), /pending-level/)
  await assert.rejects(merge({}))
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), 'pending-level')
  await merge(copy())
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null)
})
