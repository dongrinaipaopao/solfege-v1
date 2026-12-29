import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { dailyLedger } from './.build/apps/web/src/theory/ledger.js'
import { applyAttempt, emptyProgress } from './.build/apps/web/src/theory/room.js'
import { refreshOrders, orderReady, deliverOrder, scheduleSpecial } from './.build/apps/web/src/theory/studio.js'
import { loadProgress, recordAttempt, saveProgress } from './.build/apps/web/src/theory/storage.js'
import { THEORY_LEVELS as levels } from './.build/apps/web/src/theory/levels.js'
import { exportBackup, parseBackup } from './.build/apps/web/src/theory/backup.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
const [first, second, third] = levels
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute)
const now = at(28, 9)
function play(level, date = now, points = 8) {
  return {
    levelId: level.id, total: 5, correct: 4, stars: 2, maxCombo: 4, points, finishedAt: date.toISOString(),
    answers: level.questions.map((q, i) => ({ questionId: q.id, correct: i !== 0 })),
  }
}

test('当天 51 次跨越归档，分清隔夜、整关和单题，购买支出不冲减今日获得', () => {
  let progress = refreshOrders(emptyProgress(), levels, now)
  for (let i = 0; i < 51; i++) progress = applyAttempt(progress, play(first, at(28, 9, i), 2))
  progress = applyAttempt(progress, { ...play(first), kind: 'review', points: 0, total: 1, correct: 1, stars: 0 })
  progress = applyAttempt(progress, play(second, at(29, 0), 7))
  progress.points = 5
  const old = structuredClone(progress)
  assert.deepEqual(dailyLedger(progress, now), {
    day: '2026-12-28', sessions: 51, questions: 255, reviewed: 1, practice: 102,
    tuition: 0, unknown: 0, total: 102, done: 0, slots: 2,
  })
  assert.equal(dailyLedger(progress, at(29, 0)).total, 7)
  assert.equal(dailyLedger(progress, at(29, 0)).slots, 0)
  assert.deepEqual(progress, old)
})

test('只按交付时的小票入账，特别课不重算，旧单金额缺失与实际零点分开', () => {
  let progress = refreshOrders(emptyProgress(), levels, now)
  const order = progress.studio.orders[0]
  progress = scheduleSpecial(progress, order.id, 'coach').progress
  progress = applyAttempt(progress, play(first))
  assert.equal(dailyLedger(progress, now).tuition, 0)
  progress = deliverOrder(progress, order.id).progress
  progress.upgrades = { piano: 1, shelf: 1 }
  assert.equal(dailyLedger(progress, now).tuition, 5)
  const old = progress.studio.orders[1]
  old.delivered = true
  assert.equal(dailyLedger(progress, now).unknown, 1)
  assert.equal(dailyLedger(progress, now).total, 13)
  old.paid = 0
  assert.equal(dailyLedger(progress, now).unknown, 0)
  assert.equal(dailyLedger(progress, at(29, 1)).tuition, 0)
})

test('直接选关按结算前的进度排课，首次 80% 就能交付，不因新错题重排', () => {
  assert.equal(recordAttempt(play(first), first, levels).saved, true)
  const current = loadProgress()
  const expected = refreshOrders(emptyProgress(), levels, now).studio
  assert.deepEqual(current.studio, expected)
  assert.equal(orderReady(current, current.studio.orders[0]), true)
  assert.equal(deliverOrder(current, current.studio.orders[0].id).ok, true)
  recordAttempt(play(third, at(28, 10)), third, levels)
  assert.deepEqual(loadProgress().studio, expected)
})

test('隔夜结算不追溯昨天的课，同一天其他页面已排好的特别课保持不变', () => {
  const yesterday = refreshOrders(emptyProgress(), levels, at(27, 20))
  saveProgress(yesterday)
  recordAttempt(play(first), first, levels)
  const current = loadProgress()
  assert.equal(current.studio.day, '2026-12-28')
  const next = scheduleSpecial(current, current.studio.orders[1].id, 'stage').progress
  saveProgress(next)
  recordAttempt(play(second, at(28, 10)), second, levels)
  assert.deepEqual(loadProgress().studio, next.studio)
})

test('直接练了课表之外的关不提前排满，进店时优先安排新错题，进店前的成绩不追溯', () => {
  const chord = levels.find(level => level.id === 'theory-chord-01')
  assert.equal(recordAttempt(play(chord), chord, levels).saved, true)
  const current = loadProgress()
  assert.equal(current.studio, undefined)
  const visit = refreshOrders(current, levels, at(28, 10))
  const firstOrder = visit.studio.orders[0]
  assert.equal(firstOrder.levelId, chord.id)
  assert.equal(firstOrder.kind, 'wrong')
  assert.equal(orderReady(visit, firstOrder), false)
})

test('同一毫秒的不同结算不会让备份无法恢复', () => {
  recordAttempt(play(first), first, levels)
  recordAttempt(play(first, now, 6), first, levels)
  const restored = parseBackup(exportBackup()).progress
  assert.equal(restored.attempts.length, 2)
  assert.equal(restored.points, 14)
})
