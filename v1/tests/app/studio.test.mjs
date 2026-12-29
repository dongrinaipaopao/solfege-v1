// 琴行经营（ADR-025）：订单只从学习情况生成，练到 80% 才能交付，口碑买不来。
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { applyAttempt, emptyProgress } from './.build/apps/web/src/theory/room.js'
import {
  buyFacility,
  deliverOrder,
  orderReady,
  orderSlots,
  pickOrderLevels,
  refreshOrders,
  reputation,
  tierIndex,
} from './.build/apps/web/src/theory/studio.js'
import { loadProgress, openStudio, saveProgress } from './.build/apps/web/src/theory/storage.js'
import { TheoryRoom } from './.build/apps/web/src/theory/TheoryRoom.js'
import { mount } from '../challenge/support/react.mjs'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

const [A, B, C] = THEORY_LEVELS
const attempt = (level, correct, at, extra = {}) => ({
  levelId: level.id, correct, total: 5, maxCombo: correct, stars: correct === 5 ? 3 : correct === 4 ? 2 : 0,
  points: 0, finishedAt: at,
  answers: level.questions.map((q, i) => ({ questionId: q.id, correct: i < correct })),
  ...extra,
})

test('订单选题：错题优先，其次未掌握，再到没练过', () => {
  let progress = applyAttempt(emptyProgress(), attempt(A, 3, '2026-12-14T01:00:00.000Z'))
  progress = applyAttempt(progress, attempt(B, 5, '2026-12-14T02:00:00.000Z'))
  const picked = pickOrderLevels(progress, THEORY_LEVELS, 3)
  assert.deepEqual(picked.map(p => [p.level.id, p.kind]), [[A.id, 'wrong'], [C.id, 'new'], [THEORY_LEVELS[3].id, 'new']])
  assert.equal(pickOrderLevels(emptyProgress(), THEORY_LEVELS, 2)[0].level.id, A.id)
})

test('同一天不重刷订单，换日重刷并作废未交付', () => {
  const day1 = new Date(2026, 11, 15, 9)
  const first = refreshOrders(emptyProgress(), THEORY_LEVELS, day1)
  assert.equal(first.studio.orders.length, orderSlots(0))
  assert.equal(refreshOrders(first, THEORY_LEVELS, new Date(2026, 11, 15, 22)), first)
  const day2 = refreshOrders(first, THEORY_LEVELS, new Date(2026, 11, 16, 9))
  assert.notEqual(day2.studio.day, first.studio.day)
  assert.ok(day2.studio.orders.every(order => !order.delivered && order.id.startsWith(day2.studio.day)))
})

test('交付：下单后整关 ≥80% 才算，入账一次，错题专项不算', () => {
  let progress = refreshOrders(emptyProgress(), THEORY_LEVELS, new Date('2026-12-15T01:00:00.000Z'))
  const order = progress.studio.orders[0]
  // 下单之前的结算不算
  progress = applyAttempt(progress, attempt(A, 5, '2026-12-15T00:00:00.000Z'))
  assert.equal(orderReady(progress, order), false)
  progress = applyAttempt(progress, { ...attempt(A, 1, '2026-12-15T02:00:00.000Z'), kind: 'review', total: 1, correct: 1, answers: [{ questionId: A.questions[0].id, correct: true }] })
  assert.equal(deliverOrder(progress, order.id).reason, 'not-ready')
  progress = applyAttempt(progress, attempt(A, 3, '2026-12-15T03:00:00.000Z'))
  assert.equal(orderReady(progress, order), false)
  progress = applyAttempt(progress, attempt(A, 4, '2026-12-15T04:00:00.000Z'))
  const before = progress.points
  const done = deliverOrder(progress, order.id)
  assert.equal(done.ok, true)
  assert.equal(done.progress.points, before + order.reward)
  assert.equal(done.progress.studio.delivered, 1)
  assert.equal(deliverOrder(done.progress, order.id).reason, 'delivered')
})

test('口碑与设施：口碑按学习推导，设施按等级解锁、只买一次、给订单加成', () => {
  assert.equal(tierIndex(0), 0)
  assert.equal(tierIndex(15), 1)
  assert.equal(tierIndex(999), 4)
  let progress = applyAttempt(emptyProgress(), attempt(A, 5, '2026-12-14T01:00:00.000Z'))
  // 3 星 + 1 个已掌握 × 3
  assert.equal(reputation(progress, THEORY_LEVELS), 6)
  progress = { ...progress, points: 100 }
  assert.equal(buyFacility(progress, 'metronome', THEORY_LEVELS).reason, 'locked')
  const bought = buyFacility(progress, 'piano', THEORY_LEVELS)
  assert.equal(bought.ok, true)
  assert.equal(bought.progress.points, 88)
  assert.equal(buyFacility(bought.progress, 'piano', THEORY_LEVELS).reason, 'owned')
  assert.equal(buyFacility({ ...progress, points: 5 }, 'piano', THEORY_LEVELS).reason, 'not-enough-points')

  let withOrder = refreshOrders(bought.progress, THEORY_LEVELS, new Date('2026-12-15T01:00:00.000Z'))
  const order = withOrder.studio.orders[0]
  withOrder = applyAttempt(withOrder, attempt(THEORY_LEVELS.find(l => l.id === order.levelId), 5, '2026-12-15T02:00:00.000Z'))
  const paid = deliverOrder(withOrder, order.id)
  assert.equal(paid.progress.points, withOrder.points + order.reward + 1)
})

test('存储：经营字段可读回，坏订单被丢弃', () => {
  const opened = openStudio(THEORY_LEVELS, new Date(2026, 11, 15, 9))
  assert.ok(opened.studio.orders.length > 0)
  assert.deepEqual(loadProgress().studio, opened.studio)
  saveProgress({ ...opened, studio: { ...opened.studio, delivered: -3, orders: [{ id: 1 }, ...opened.studio.orders] } })
  const loaded = loadProgress()
  assert.equal(loaded.studio.delivered, 0)
  assert.equal(loaded.studio.orders.length, opened.studio.orders.length)
})

test('琴房页面：显示口碑等级、今日学员与设施', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/theory/room'] }, createElement(TheoryRoom)))
  t.after(() => host.unmount())
  assert.ok(host.text.includes('街角琴房'))
  assert.ok(host.text.includes('今日学员'))
  assert.ok(host.text.includes('立式钢琴'))
  assert.ok(host.text.includes('去备课'))
  assert.ok(loadProgress().studio.orders.length === 2)
})
