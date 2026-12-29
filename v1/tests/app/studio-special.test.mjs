// 琴行特别课与小汐的手记（ADR-026）：排课、交付加成、锁定、存储与备份。
import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { applyAttempt, emptyProgress } from './.build/apps/web/src/theory/room.js'
import {
  buyFacility,
  deliverOrder,
  orderReady,
  refreshOrders,
  scheduleSpecial,
} from './.build/apps/web/src/theory/studio.js'
import {
  THEORY_STORAGE_KEY,
  loadProgress,
  openStudio,
  saveProgress,
} from './.build/apps/web/src/theory/storage.js'
import {
  exportBackup,
  importBackup,
  parseBackup,
  resetLearningData,
} from './.build/apps/web/src/theory/backup.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function localDay(offset = 0, hour = 9) {
  const date = new Date()
  date.setHours(hour, 0, 0, 0)
  date.setDate(date.getDate() + offset)
  return date
}

function plusMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60000)
}

function levelFor(order) {
  return THEORY_LEVELS.find(level => level.id === order.levelId)
}

function attemptFor(level, correct, finishedAt) {
  const total = level.questions.length
  return {
    levelId: level.id,
    correct,
    total,
    maxCombo: correct,
    stars: correct === total ? 3 : correct * 100 >= total * 80 ? 2 : 0,
    points: 0,
    finishedAt: finishedAt.toISOString(),
    answers: level.questions.map((question, index) => ({
      questionId: question.id,
      correct: index < correct,
    })),
  }
}

function reviewFor(level, finishedAt) {
  return {
    kind: 'review',
    levelId: level.id,
    correct: 1,
    total: 1,
    maxCombo: 0,
    stars: 0,
    points: 0,
    finishedAt: finishedAt.toISOString(),
    answers: [{ questionId: level.questions[0].id, correct: true }],
  }
}

test('新开店排课：选择、换人换课、取消，换日清空', () => {
  const opened = refreshOrders(emptyProgress(), THEORY_LEVELS, localDay(0))
  const [first, second] = opened.studio.orders
  assert.ok(first && second)

  const picked = scheduleSpecial(opened, first.id, 'coach')
  assert.equal(picked.ok, true)
  assert.deepEqual(picked.progress.studio.special, { orderId: first.id, mode: 'coach' })
  assert.deepEqual(
    refreshOrders(picked.progress, THEORY_LEVELS, localDay(0, 22)).studio.special,
    { orderId: first.id, mode: 'coach' },
  )

  const switched = scheduleSpecial(picked.progress, second.id, 'stage')
  assert.equal(switched.ok, true)
  assert.deepEqual(switched.progress.studio.special, { orderId: second.id, mode: 'stage' })

  const changed = scheduleSpecial(switched.progress, second.id, 'coach')
  assert.equal(changed.ok, true)
  assert.deepEqual(changed.progress.studio.special, { orderId: second.id, mode: 'coach' })

  const cancelled = scheduleSpecial(changed.progress, second.id, null)
  assert.equal(cancelled.ok, true)
  assert.equal(cancelled.progress.studio.special, undefined)

  const scheduledAgain = scheduleSpecial(cancelled.progress, first.id, 'stage')
  assert.equal(scheduledAgain.ok, true)
  const nextDay = refreshOrders(scheduledAgain.progress, THEORY_LEVELS, localDay(1))
  assert.notEqual(nextDay.studio.day, scheduledAgain.progress.studio.day)
  assert.equal(nextDay.studio.special, undefined)
  assert.equal(deliverOrder(nextDay, first.id).ok, false)
})

test('陪练 80% 加 2 并叠加钢琴一次；锁定后不能改课换人或取消，也不能二次交付', () => {
  let progress = refreshOrders(
    { ...emptyProgress(), points: 20 },
    THEORY_LEVELS,
    localDay(-1),
  )
  const bought = buyFacility(progress, 'piano', THEORY_LEVELS)
  assert.equal(bought.ok, true)
  progress = bought.progress
  const [order, other] = progress.studio.orders
  const level = levelFor(order)

  const scheduled = scheduleSpecial(progress, order.id, 'coach')
  assert.equal(scheduled.ok, true)
  progress = scheduled.progress

  progress = applyAttempt(progress, attemptFor(level, 4, plusMinutes(new Date(order.issuedAt), 10)))
  assert.equal(orderReady(progress, order), true)

  for (const [orderId, mode] of [[order.id, 'stage'], [other.id, 'coach'], [order.id, null]]) {
    const blocked = scheduleSpecial(progress, orderId, mode)
    assert.equal(blocked.ok, false)
    assert.deepEqual(blocked.progress.studio.special, { orderId: order.id, mode: 'coach' })
  }

  const before = progress.points
  const delivered = deliverOrder(progress, order.id)
  assert.equal(delivered.ok, true)
  const expected = order.reward + 2 + 1
  assert.equal(delivered.progress.points - before, expected)
  const done = delivered.progress.studio.orders.find(item => item.id === order.id)
  assert.equal(done.delivered, true)
  assert.equal(done.paid, expected)
  assert.equal(delivered.progress.studio.delivered, progress.studio.delivered + 1)

  for (const [orderId, mode] of [[order.id, 'stage'], [other.id, 'stage'], [order.id, null]]) {
    assert.equal(scheduleSpecial(delivered.progress, orderId, mode).ok, false)
  }
  const again = deliverOrder(delivered.progress, order.id)
  assert.equal(again.ok, false)
  assert.equal(again.progress.points, delivered.progress.points)
  assert.equal(again.progress.studio.delivered, delivered.progress.studio.delivered)
  assert.equal(again.progress.studio.orders.find(item => item.id === order.id).paid, expected)
})

test('挑战课 80% 只给基础，重练全对才加 5，复习不算', () => {
  const day = localDay(-1)
  const setup = () => {
    const opened = refreshOrders(emptyProgress(), THEORY_LEVELS, day)
    const order = opened.studio.orders[0]
    const scheduled = scheduleSpecial(opened, order.id, 'stage')
    assert.equal(scheduled.ok, true)
    return { order, level: levelFor(order), progress: scheduled.progress }
  }

  {
    let { order, level, progress } = setup()
    progress = applyAttempt(progress, reviewFor(level, plusMinutes(new Date(order.issuedAt), 1)))
    assert.equal(orderReady(progress, order), false)
    assert.equal(deliverOrder(progress, order.id).ok, false)

    progress = applyAttempt(progress, attemptFor(level, 4, plusMinutes(new Date(order.issuedAt), 2)))
    progress = applyAttempt(progress, reviewFor(level, plusMinutes(new Date(order.issuedAt), 3)))
    const before = progress.points
    const delivered = deliverOrder(progress, order.id)
    assert.equal(delivered.ok, true)
    assert.equal(delivered.progress.points - before, order.reward)
    assert.equal(delivered.progress.studio.orders.find(item => item.id === order.id).paid, order.reward)
  }

  {
    let { order, level, progress } = setup()
    progress = applyAttempt(progress, attemptFor(level, 4, plusMinutes(new Date(order.issuedAt), 1)))
    progress = applyAttempt(progress, attemptFor(level, 5, plusMinutes(new Date(order.issuedAt), 2)))
    const before = progress.points
    const delivered = deliverOrder(progress, order.id)
    assert.equal(delivered.ok, true)
    const expected = order.reward + 5
    assert.equal(delivered.progress.points - before, expected)
    assert.equal(delivered.progress.studio.orders.find(item => item.id === order.id).paid, expected)
  }
})

test('已达标不能事后排课，未达标仍可改排，未知订单拒绝', () => {
  const opened = refreshOrders(emptyProgress(), THEORY_LEVELS, localDay(0))
  const [first, second] = opened.studio.orders
  const level = levelFor(first)

  const unknown = scheduleSpecial(opened, 'missing-order', 'coach')
  assert.equal(unknown.ok, false)
  assert.equal(unknown.progress.studio.special, undefined)

  const initial = scheduleSpecial(opened, first.id, 'coach')
  assert.equal(initial.ok, true)
  const unknownWhileScheduled = scheduleSpecial(initial.progress, 'missing-order', 'stage')
  assert.equal(unknownWhileScheduled.ok, false)
  assert.deepEqual(unknownWhileScheduled.progress.studio.special, {
    orderId: first.id,
    mode: 'coach',
  })

  let progress = applyAttempt(
    initial.progress,
    attemptFor(level, 3, plusMinutes(new Date(first.issuedAt), 1)),
  )
  assert.equal(orderReady(progress, first), false)
  const switched = scheduleSpecial(progress, second.id, 'stage')
  assert.equal(switched.ok, true)
  assert.deepEqual(switched.progress.studio.special, { orderId: second.id, mode: 'stage' })

  const changed = scheduleSpecial(switched.progress, second.id, 'coach')
  assert.equal(changed.ok, true)
  assert.deepEqual(changed.progress.studio.special, { orderId: second.id, mode: 'coach' })

  const cancelled = scheduleSpecial(changed.progress, second.id, null)
  assert.equal(cancelled.ok, true)
  assert.equal(cancelled.progress.studio.special, undefined)

  const qualified = applyAttempt(
    opened,
    attemptFor(level, 4, plusMinutes(new Date(first.issuedAt), 1)),
  )
  assert.equal(orderReady(qualified, first), true)
  for (const mode of ['coach', 'stage']) {
    const late = scheduleSpecial(qualified, first.id, mode)
    assert.equal(late.ok, false)
    assert.equal(late.progress.studio.special, undefined)
  }
})

test('存储与备份：排课往返，非法 mode 或不存在订单的 special 被丢弃/拒绝', async () => {
  const opened = openStudio(THEORY_LEVELS, localDay(0))
  const order = opened.studio.orders[0]
  const scheduled = scheduleSpecial(opened, order.id, 'coach')
  assert.equal(scheduled.ok, true)
  assert.equal(saveProgress(scheduled.progress), true)
  assert.deepEqual(loadProgress().studio.special, { orderId: order.id, mode: 'coach' })

  const raw = exportBackup()
  assert.deepEqual(parseBackup(raw).progress.studio.special, { orderId: order.id, mode: 'coach' })
  resetLearningData()
  await importBackup(raw, () => {})
  assert.deepEqual(loadProgress().studio.special, { orderId: order.id, mode: 'coach' })

  const withBadMode = structuredClone(scheduled.progress)
  withBadMode.studio.special = { orderId: order.id, mode: 'workshop' }
  localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify(withBadMode))
  const loadedBadMode = loadProgress()
  assert.equal(loadedBadMode.studio?.special, undefined)
  assert.equal(loadedBadMode.studio?.orders.length, opened.studio.orders.length)

  const withMissingOrder = structuredClone(scheduled.progress)
  withMissingOrder.studio.special = { orderId: 'missing-order', mode: 'stage' }
  localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify(withMissingOrder))
  const loadedMissing = loadProgress()
  assert.equal(loadedMissing.studio?.special, undefined)
  assert.equal(loadedMissing.studio?.orders.length, opened.studio.orders.length)

  const backup = JSON.parse(raw)
  const badModeBackup = structuredClone(backup)
  badModeBackup.progress.studio.special.mode = 'workshop'
  assert.throws(() => parseBackup(JSON.stringify(badModeBackup)))

  const missingOrderBackup = structuredClone(backup)
  missingOrderBackup.progress.studio.special = { orderId: 'missing-order', mode: 'coach' }
  assert.throws(() => parseBackup(JSON.stringify(missingOrderBackup)))
})
