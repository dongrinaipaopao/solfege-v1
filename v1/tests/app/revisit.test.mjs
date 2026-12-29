import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount } from '../challenge/support/react.mjs'
import { exportBackup, importBackup, resetLearningData } from './.build/apps/web/src/theory/backup.js'
import { saveCustomLevels } from './.build/apps/web/src/theory/customLevels.js'
import { CHORD_LEVEL, INTERVAL_LEVEL } from './.build/apps/web/src/theory/levels.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import * as review from './.build/apps/web/src/theory/review.js'
import * as storage from './.build/apps/web/src/theory/storage.js'
import { TheoryReview } from './.build/apps/web/src/theory/TheoryReview.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

const local = (day, hour = 12) => new Date(2026, 11, day, hour)
function attempt(at, correct, level = CHORD_LEVEL, ids = ['q1']) {
  return {
    levelId: level.id, total: ids.length, correct: correct ? ids.length : 0,
    maxCombo: 0, points: 0, stars: 0, finishedAt: at.toISOString(),
    answers: ids.map(questionId => ({ questionId, correct })),
  }
}
const plan = (attempts, today) => review.reviewPlan({ ...emptyProgress(), attempts }, today)
const fixed = [attempt(local(30), false), attempt(local(31, 23), true)]
function yesterday(n) {
  const date = new Date()
  date.setDate(date.getDate() - n)
  date.setHours(12, 0, 0, 0)
  return date
}
function seed(level = CHORD_LEVEL, ids = ['q1']) {
  storage.saveProgress({
    ...emptyProgress(), points: 31, members: ['pitch'], bestStars: { [level.id]: 3 },
    attempts: [attempt(yesterday(3), false, level, ids), attempt(yesterday(2), true, level, ids)],
  })
  return review.reviewPlan(storage.loadProgress())
}

test('订正到第三次回顾按当地日历的第 1、3、7 天推进，跨年、提前练与重复练都不跳轮', () => {
  assert.equal(plan([fixed[1]], local(55)).due.length, 0, '从没答错不排回顾')
  assert.equal(plan(fixed, local(31, 23)).upcoming[0].dueOn, '2027-01-01')
  const history = [...fixed]
  for (const [round, day] of [[1, 32], [2, 34], [3, 38]]) {
    assert.equal(plan(history, local(day - 1, 23)).due.length, 0)
    const current = plan(history, local(day, 0))
    assert.equal(current.due[0].round, round)
    assert.equal(current.mistakes.length, 0)
    history.push(attempt(local(day, 1), true), attempt(local(day, 2), true))
  }
  assert.equal(plan(history, local(67)).due.length, 0)
  assert.equal(plan(history, local(67)).upcoming.length, 0)
})

test('逾期从实际作答日重排，整关也能回顾，答错只回到待订正，订正后重新约到次日', () => {
  const late = [...fixed, attempt(local(40), true)]
  assert.equal(plan(late, local(40)).upcoming[0].dueOn, '2027-01-11')
  const missed = [...late, attempt(local(42), false)]
  assert.equal(plan(missed, local(45)).due.length, 0)
  assert.equal(plan(missed, local(45)).mistakes.length, 1)
  assert.equal(plan([...missed, attempt(local(45), true)], local(46)).due[0].round, 1)
})

test('近期之外的订正也能排回顾，忽略只有汇总的历史、已删题和同名题号', () => {
  const progress = { ...emptyProgress(), archive: fixed,
    attempts: [attempt(local(32), true, INTERVAL_LEVEL), attempt(local(32), false, INTERVAL_LEVEL, ['q2']),
      attempt(local(33), false, CHORD_LEVEL, ['gone']), { ...fixed[0], answers: [] }],
  }
  const result = review.reviewPlan(progress, local(33))
  assert.deepEqual(result.due.map(e => e.levelId), [CHORD_LEVEL.id])
  assert.deepEqual(result.mistakes.map(e => e.question.id), ['q2'])
})

test('写前复核回顾轮次，重复点击不重复记，单题计掌握度且两种草稿、奖励、备份不变形', async () => {
  const current = seed()
  for (const key of ['level', 'mock']) sessionStorage.setItem('solfege.theory.' + key + '.draft.v1', key)
  const item = current.due[0]
  assert.equal(storage.recordRecall(item, true), true)
  assert.equal(storage.recordRecall(item, false), false)
  const progress = storage.loadProgress()
  assert.equal(progress.points, 31)
  assert.deepEqual(progress.bestStars, { [CHORD_LEVEL.id]: 3 })
  assert.deepEqual(progress.members, ['pitch'])
  assert.equal(progress.attempts.length, 3)
  assert.equal(progress.attempts.at(-1).kind, 'review')
  assert.equal(review.masteryFor(progress, CHORD_LEVEL.id).percent, 67)
  for (const key of ['level', 'mock']) assert.equal(sessionStorage.getItem('solfege.theory.' + key + '.draft.v1'), key)
  const copy = exportBackup()
  resetLearningData()
  await importBackup(copy, () => {})
  assert.equal(review.reviewPlan(storage.loadProgress()).upcoming[0].round, 2)
})

test('回顾失败不假装完成，旧页面不能覆盖别处的订正或同题号的新题目', t => {
  const item = seed().due[0]
  const denied = t.mock.method(window.Storage.prototype, 'setItem', () => { throw Error('quota') })
  assert.equal(storage.recordRecall(item, true), false)
  denied.mock.restore()
  assert.equal(review.reviewPlan(storage.loadProgress()).due.length, 1)
  assert.equal(storage.recordRecall(item, false), true)
  assert.equal(storage.recordRecall(item, true), false)
  assert.equal(review.wrongEntries(storage.loadProgress()).length, 1)
  const custom = { ...CHORD_LEVEL, id: 'custom-study' }
  saveCustomLevels([custom])
  const original = seed(custom).due[0]
  saveCustomLevels([{ ...custom, questions: custom.questions.map(q => ({ ...q, prompt: '同题号替换' })) }])
  assert.equal(storage.recordRecall(original, true), false)
  saveCustomLevels([])
  assert.equal(review.reviewPlan(storage.loadProgress()).due.length, 0)
})

test('入口不展示到期题答案，回顾 D-01 成功不会重复发小汐来信', async t => {
  seed()
  const host = await mount(createElement(MemoryRouter, null, createElement(TheoryReview)))
  t.after(() => host.unmount())
  assert.doesNotMatch(host.text, /正确答案|大三和弦/)
  await host.click('开始回顾')
  assert.match(host.text, /隔天回顾/)
  assert.doesNotMatch(host.text, /正确答案/)
  await host.click('大三和弦')
  assert.match(host.text, /答对了/)
  await host.click('完成复习')
  assert.doesNotMatch(host.text, /小汐来信/)
  assert.match(host.text, /本组答对 1\/1/)
})
