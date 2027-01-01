import assert from 'node:assert/strict'
import test from 'node:test'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import * as studio from './.build/apps/web/src/theory/studio.js'
import * as storage from './.build/apps/web/src/theory/storage.js'
import { CUSTOM_LEVELS_KEY, saveCustomLevels } from './.build/apps/web/src/theory/customLevels.js'
import { exportBackup, parseBackup } from './.build/apps/web/src/theory/backup.js'
import '../challenge/support/react.mjs'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
const [A, B, C] = THEORY_LEVELS
const custom = { ...A, id: 'custom-a', title: '自编课' }
const broken = { ...custom, questions: [{ ...A.questions[0], image: 'invalid.svg' }] }
const withCustom = [...THEORY_LEVELS, custom]
const setup = (date = new Date()) => {
  const progress = studio.refreshOrders(emptyProgress(), [custom, A], date)
  const [old, other] = progress.studio.orders
  progress.upgrades.piano = 1
  progress.studio.special = { orderId: old.id, mode: 'stage' }
  return { progress, old, other }
}
const attempt = (order, correct, target = order.levelId) => ({
  levelId: target, correct, total: 5, points: 0, stars: 0, maxCombo: 0, finishedAt: order.issuedAt, answers: [],
})

test('新课表跳过未知图，旧页面照旧，只有无法继续且未达标的课可以换', () => {
  const { progress, old, other } = setup()
  assert.deepEqual(studio.pickOrderLevels(progress, [broken, A, B], 2).map(x => x.level.id), [A.id, B.id])
  assert.equal(studio.refreshOrders(progress, THEORY_LEVELS, new Date(old.issuedAt)), progress)
  assert.equal(studio.swapOffer(progress, old.id, withCustom), null)
  assert.equal(studio.swapOffer(progress, other.id, THEORY_LEVELS), null)
  assert.equal(studio.swapOffer(progress, 'unknown', THEORY_LEVELS), null)
  assert.equal(studio.swapOffer(progress, old.id, [...THEORY_LEVELS, broken]).replacement.levelId, B.id)
  progress.attempts.push(attempt(old, 4))
  assert.equal(studio.swapOffer(progress, old.id, THEORY_LEVELS), null)
  assert.equal(studio.deliverOrder(progress, old.id).ok, true)
  progress.attempts = []
  old.delivered = true
  assert.equal(studio.swapOffer(progress, old.id, THEORY_LEVELS), null)
})

test('换课保留学员、出单时间和特别课，不动旁单，旧编号失效，达标只入账一次', () => {
  const { progress, old, other } = setup()
  progress.attempts.push(attempt(old, 2, C.id))
  const prior = structuredClone(progress)
  const offer = studio.swapOffer(progress, old.id, THEORY_LEVELS)
  assert.equal(offer.base, 5)
  const result = studio.swapLesson(progress, offer, THEORY_LEVELS)
  assert(result.ok)
  assert.deepEqual(progress, prior)
  const next = result.progress
  const [changed] = next.studio.orders
  assert.notEqual(changed.id, old.id)
  assert.deepEqual(changed, { ...old, id: changed.id, levelId: C.id, kind: 'weak', reward: 4 })
  assert.deepEqual(next, { ...prior, studio: { ...prior.studio, orders: [changed, other],
    special: { orderId: changed.id, mode: 'stage' } } })
  assert(!studio.swapLesson(next, offer, THEORY_LEVELS).ok)
  assert(!studio.scheduleSpecial(next, old.id, 'coach').ok)
  assert(!studio.deliverOrder(next, old.id).ok)
  assert(!studio.deliverOrder(next, changed.id).ok)
  next.attempts.push(attempt(changed, 5))
  const paid = studio.deliverOrder(next, changed.id)
  assert.equal(paid.progress.points, 10)
  assert.equal(paid.progress.studio.delivered, 1)
  assert(!studio.deliverOrder(paid.progress, changed.id).ok)
})

test('新课在出单后练到 80% 可直接交付，不追发特别课加成，不释放别人的名额', () => {
  const { progress, old, other } = setup()
  progress.attempts.push(attempt(old, 4, B.id))
  progress.studio.special.mode = 'coach'
  for (const target of [old, other]) {
    progress.studio.special.orderId = target.id
    const offer = studio.swapOffer(progress, old.id, THEORY_LEVELS)
    assert.equal(offer.best, 80)
    const next = studio.swapLesson(progress, offer, THEORY_LEVELS).progress
    const changed = next.studio.orders[0]
    assert.deepEqual(next.studio.special, target === old ? undefined : progress.studio.special)
    assert(studio.orderReady(next, changed))
    assert.equal(studio.deliverOrder(next, changed.id).progress.points, 5)
  }
})

test('确认时核对题库、存储、出单日和预览的报酬，换课后的课表可备份', () => {
  const { progress, old } = setup()
  storage.saveProgress(progress)
  const offer = studio.swapOffer(progress, old.id, THEORY_LEVELS)
  saveCustomLevels([custom])
  assert(!storage.swapStudioLesson(offer).ok)
  localStorage.setItem(CUSTOM_LEVELS_KEY, '{broken')
  assert.equal(storage.swapStudioLesson(offer).reason, 'storage')
  assert.equal(localStorage.getItem(CUSTOM_LEVELS_KEY), '{broken')
  assert.deepEqual(storage.loadProgress(), progress)
  localStorage.removeItem(CUSTOM_LEVELS_KEY)
  storage.saveProgress({ ...progress, upgrades: {} })
  assert(!storage.swapStudioLesson(offer).ok)
  storage.saveProgress({ ...progress, studio: { ...progress.studio, day: '2026-01-01' } })
  assert(!storage.swapStudioLesson(offer).ok)
  storage.saveProgress(progress)
  const changed = storage.swapStudioLesson(offer)
  assert(changed.ok)
  assert(!storage.swapStudioLesson(offer).ok)
  assert.deepEqual(parseBackup(exportBackup()).progress, changed.progress)
})
