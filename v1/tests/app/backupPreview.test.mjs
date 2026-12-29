import '../challenge/support/dom.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as backup from './.build/apps/web/src/theory/backup.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { THEORY_STORAGE_KEY } from './.build/apps/web/src/theory/storage.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { LEVEL_DRAFT_KEY } from './.build/apps/web/src/theory/levelDraft.js'
import { CUSTOM_LEVELS_KEY } from './.build/apps/web/src/theory/customLevels.js'
import { drawMock, gradeMock, MOCK_DRAFT_KEY, MOCK_RESULT_KEY } from './.build/apps/web/src/theory/mock.js'
import { CSV_TEMPLATE, previewImport } from './.build/apps/web/src/theory/import.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
const progress = (values = {}) => ({ ...emptyProgress(), ...values })
const write = p => localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify(p))
const state = () => [localStorage.getItem(THEORY_STORAGE_KEY), localStorage.getItem(CUSTOM_LEVELS_KEY),
  localStorage.getItem(MOCK_RESULT_KEY), sessionStorage.getItem(LEVEL_DRAFT_KEY), sessionStorage.getItem(MOCK_DRAFT_KEY)]
const levelId = THEORY_LEVELS[0].id
const history = minute => ({
  levelId, total: 1, correct: 1, stars: 3, points: 3, maxCombo: 1,
  answers: [{ questionId: 'q1', correct: true }], finishedAt: new Date(1770000000000 + minute * 60000).toISOString(),
})
const payload = p => JSON.stringify({ ...JSON.parse(backup.exportBackup()), progress: p })

test('导入预览使用实际去重结果，预览和取消不改三项存档与两份草稿', async () => {
  write(progress({ points: 148, attempts: Array.from({ length: 50 }, (_, i) => history(i)) }))
  sessionStorage.setItem(LEVEL_DRAFT_KEY, '本关未答完')
  sessionStorage.setItem(MOCK_DRAFT_KEY, '模考草稿')
  const before = state()
  const incoming = JSON.parse(backup.exportBackup())
  incoming.progress = progress({ points: 60, attempts: [history(49), history(50)], bestStars: { [levelId]: 3 } })
  incoming.customLevels = previewImport(CSV_TEMPLATE).levels
  const plan = await backup.prepareBackup(JSON.stringify(incoming))
  assert.deepEqual(state(), before)
  assert.equal(plan.clearsLevel, true)
  assert.equal(plan.local.attempts, 50)
  assert.equal(plan.file.attempts, 2)
  assert.equal(plan.after.attempts, 51)
  assert.equal(plan.after.stars, 3)
  assert.equal(plan.after.points, 151)
  assert.equal(plan.after.custom, 1)
  let copies = 0
  plan.apply(copy => {
    copies++
    assert.equal(backup.parseBackup(copy).progress.points, 148)
    assert.doesNotMatch(copy, /本关未答完|模考草稿/)
    assert.deepEqual(state(), before)
  })
  const restored = backup.parseBackup(backup.exportBackup())
  assert.equal(restored.progress.attempts.length + restored.progress.archive.length, plan.after.attempts)
  assert.equal(restored.progress.points, plan.after.points)
  assert.equal(restored.customLevels.length, plan.after.custom)
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null)
  assert.equal(sessionStorage.getItem(MOCK_DRAFT_KEY), '模考草稿')
  assert.throws(() => plan.apply(() => copies++), /合并|更新/)
  assert.equal(copies, 1)
})

test('预览后进度、题库、成绩或关卡草稿有变化都阻止写回，不会下载旧副本', async () => {
  for (const [store, key] of [[localStorage, THEORY_STORAGE_KEY], [localStorage, CUSTOM_LEVELS_KEY],
    [localStorage, MOCK_RESULT_KEY], [sessionStorage, LEVEL_DRAFT_KEY]]) {
    localStorage.clear()
    sessionStorage.clear()
    const plan = await backup.prepareBackup(payload(progress({ points: 15 })))
    store.setItem(key, '刚被更新')
    const before = state()
    assert.throws(() => plan.apply(() => assert.fail('不应开始下载')), /更新|变化/)
    assert.deepEqual(state(), before)
  }
})

test('预览后发起下载失败或发起时另一页写入，本机原件、另页成绩和草稿各自保留', async () => {
  sessionStorage.setItem(LEVEL_DRAFT_KEY, '还有两道题')
  const before = state()
  const plan = await backup.prepareBackup(payload(progress({ points: 42 })))
  assert.throws(() => plan.apply(() => { throw Error('无法下载') }), /无法下载/)
  assert.deepEqual(state(), before)
  assert.throws(() => plan.apply(() => write(progress({ points: 5 }))), /更新|变化/)
  assert.equal(JSON.parse(state()[0]).points, 5)
  assert.deepEqual(state().slice(1), before.slice(1))
})

test('两台设备都有成绩和课表时明确保留本机模考与课表，累计交付取较大值', async () => {
  const paper = drawMock()
  const full = gradeMock(paper, paper.map(q => q.question.answer))
  const zero = gradeMock(paper, paper.map(q => (q.question.answer + 1) % 4))
  const studio = { day: '2026-12-28', delivered: 4, orders: [] }
  write(progress({ studio }))
  localStorage.setItem(MOCK_RESULT_KEY, JSON.stringify(full))
  const file = JSON.parse(backup.exportBackup())
  file.progress.studio = { ...studio, day: '2026-12-29', delivered: 9 }
  file.mock = zero
  const plan = await backup.prepareBackup(JSON.stringify(file))
  assert.equal(plan.local.mock, '40/40')
  assert.equal(plan.file.mock, '0/40')
  assert.equal(plan.after.mock, '40/40')
  assert.equal(plan.after.delivered, 9)
  assert.equal(plan.after.studioDay, studio.day)
  plan.apply(() => {})
  const actual = JSON.parse(backup.exportBackup())
  assert.deepEqual(actual.mock, full)
  assert.equal(actual.progress.studio.day, studio.day)
  assert.equal(actual.progress.studio.delivered, 9)
})
