import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount } from '../challenge/support/react.mjs'
import { App } from './.build/apps/web/src/App.js'
import { exportBackup, parseBackup, importBackup } from './.build/apps/web/src/theory/backup.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { LEVEL_DRAFT_KEY, loadLevelDraft } from './.build/apps/web/src/theory/levelDraft.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import {
  drawMock, lastMockScore, loadMockDraft, MOCK_DRAFT_KEY, MOCK_RESULT_KEY, MOCK_TOTAL, saveMockDraft,
} from './.build/apps/web/src/theory/mock.js'
import { loadProgress, recordAttempt, THEORY_STORAGE_KEY } from './.build/apps/web/src/theory/storage.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

const level = THEORY_LEVELS[0]
const roundId = '081309d23572accb1eeef655a7bcb120'
const at = minutes => new Date(1760000000000 + minutes * 60000).toISOString()
const earned = minute => ({
  roundId, levelId: level.id, total: 5, correct: 5, stars: 3, points: 15, maxCombo: 5,
  answers: level.questions.map(q => ({ questionId: q.id, correct: true })), finishedAt: at(minute),
})
const enter = (path = '/theory/' + level.id) =>
  mount(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)))

test('已结算的关卡副本在近期和历史里都只算一次，新的独立练习仍可同毫秒结算', () => {
  assert.ok(recordAttempt(earned(0)).saved)
  const before = localStorage.getItem(THEORY_STORAGE_KEY)
  const duplicate = recordAttempt(earned(1))
  assert.equal(duplicate.saved, false)
  assert.equal(duplicate.duplicate, true)
  assert.equal(duplicate.correctedTriad, false)
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), before)
  const progress = loadProgress()
  progress.archive = progress.attempts
  progress.attempts = []
  localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify(progress))
  assert.equal(recordAttempt(earned(2)).duplicate, true)
  assert.ok(recordAttempt({ ...earned(0), roundId: '2'.repeat(32) }).saved)
  assert.equal(loadProgress().points, 30)
  assert.equal(loadProgress().attempts.length, 1)
  assert.notEqual(loadProgress().attempts[0].finishedAt, at(0))
  assert.equal(parseBackup(exportBackup()).progress.archive[0].roundId, roundId)
})

test('双页由同一关卡草稿打开，第二页能查看本次结果，只有第一份成绩入账', async t => {
  const a = await enter()
  t.after(() => a.unmount())
  await a.click('开始 5 题')
  for (const [index, q] of level.questions.entries()) {
    await a.click(q.options[q.answer])
    if (index < 4) await a.click('下一题')
  }
  const raw = sessionStorage.getItem(LEVEL_DRAFT_KEY)
  const b = await enter()
  t.after(() => b.unmount())
  await a.click('看结果')
  const saved = localStorage.getItem(THEORY_STORAGE_KEY)
  sessionStorage.setItem(LEVEL_DRAFT_KEY, raw)
  await b.click('看结果')
  assert.equal(loadProgress().attempts.length, 1)
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), saved)
  assert.match(b.text, /已经结算/)
  assert.doesNotMatch(b.text, /重新保存成绩|错题已记录|小汐来信/)
  assert.equal(loadLevelDraft(level.id), null)
  await b.click('再练一次')
  await b.click('G 谱号')
  const next = loadLevelDraft(level.id)
  assert.match(next.roundId, /^[0-9a-f]{32}$/)
  assert.notEqual(next.roundId, JSON.parse(raw).roundId)
})

test('清除已交草稿失败，首页和关卡不会再次邀请交卷，旧草稿仍按原规则续答', async t => {
  const draft = { version: 1, roundId, levelId: level.id, index: 4,
    answers: Object.fromEntries(level.questions.map(q => [q.id, q.answer])) }
  sessionStorage.setItem(LEVEL_DRAFT_KEY, JSON.stringify(draft))
  const first = await enter()
  const storage = Object.getPrototypeOf(sessionStorage)
  const remove = storage.removeItem
  t.mock.method(storage, 'removeItem', function (k) {
    if (this === sessionStorage && k === LEVEL_DRAFT_KEY) throw new Error('blocked')
    return remove.call(this, k)
  })
  await first.click('看结果')
  await first.unmount()
  assert.ok(sessionStorage.getItem(LEVEL_DRAFT_KEY))
  const home = await enter('/')
  const homeText = home.text
  await home.unmount()
  assert.doesNotMatch(homeText, /继续上次练习/)
  const second = await enter()
  const lessonText = second.text
  await second.unmount()
  assert.doesNotMatch(lessonText, /看结果/)
  delete draft.roundId
  sessionStorage.setItem(LEVEL_DRAFT_KEY, JSON.stringify(draft))
  const legacy = await enter()
  t.after(() => legacy.unmount())
  assert.match(legacy.text, /看结果/)
})

test('关卡编号不会混同轮次，备份拒绝重复和非法轮次，失败不覆盖原进度', async () => {
  const progress = { ...emptyProgress(), points: 15, attempts: [earned(0)] }
  localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify(progress))
  const incoming = JSON.parse(exportBackup())
  incoming.progress.attempts.push(earned(1))
  assert.throws(() => parseBackup(JSON.stringify(incoming)), /重复|轮次/)
  incoming.progress.attempts = [earned(1)]
  await assert.rejects(importBackup(JSON.stringify(incoming), () => {}), /重复|轮次/)
  assert.deepEqual(loadProgress(), progress)
  const wrong = { ...earned(0), roundId: 0 }
  incoming.progress.attempts = [wrong]
  assert.throws(() => parseBackup(JSON.stringify(incoming)), /轮次/)
  const old = { ...earned(3) }
  delete old.roundId
  incoming.progress.attempts = [old]
  assert.equal(parseBackup(JSON.stringify(incoming)).progress.attempts.length, 1)
})

function mockReady() {
  const paper = drawMock()
  saveMockDraft({ paper, answers: paper.map(item => item.question.answer), index: paper.length - 1 })
}
function blockWrite(t, both = false) {
  const storage = Object.getPrototypeOf(localStorage)
  const set = storage.setItem
  t.mock.method(storage, 'setItem', function (k, value) {
    if (k === MOCK_RESULT_KEY || (both && k === MOCK_DRAFT_KEY)) throw new DOMException('已满', 'QuotaExceededError')
    return set.call(this, k, value)
  })
}

test('模考交卷写入受阻，重进先看待保存的成绩，主动重存后才清草稿', async t => {
  mockReady()
  const before = await enter('/theory/mock')
  blockWrite(t)
  await before.click('交卷')
  await before.unmount()
  t.mock.restoreAll()
  assert.equal(loadMockDraft()?.pendingSave, true)
  const after = await enter('/theory/mock')
  t.after(() => after.unmount())
  assert.match(after.text, /得分 40\/40/)
  assert.doesNotMatch(after.text, /已恢复上次未交卷/)
  assert.equal(lastMockScore(), null, '读取草稿时不可自动覆盖成绩')
  await after.click('再考一次')
  assert.ok(after.button('保留成绩'))
  await after.click('保留成绩')
  await after.click('重新保存成绩')
  assert.equal(lastMockScore(), MOCK_TOTAL)
  assert.equal(loadMockDraft(), null)
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), null)
})

test('模考未答完时忽略异常待存标志，双存储不可写时不删除旧答案', async t => {
  mockReady()
  const all = sessionStorage.getItem(MOCK_DRAFT_KEY)
  const partial = JSON.parse(all)
  partial.answers[3] = null
  partial.pendingSave = true
  sessionStorage.setItem(MOCK_DRAFT_KEY, JSON.stringify(partial))
  assert.ok(!loadMockDraft().pendingSave)
  sessionStorage.setItem(MOCK_DRAFT_KEY, all)
  const host = await enter('/theory/mock')
  t.after(() => host.unmount())
  blockWrite(t, true)
  await host.click('交卷')
  assert.equal(sessionStorage.getItem(MOCK_DRAFT_KEY), all)
  assert.match(host.text, /留在本页/)
  await host.click('再考一次')
  t.mock.restoreAll()
  await host.click('放弃成绩并再考')
  assert.equal(loadMockDraft().answers.filter(n => n !== null).length, 0)
  assert.ok(!loadMockDraft().pendingSave)
})
