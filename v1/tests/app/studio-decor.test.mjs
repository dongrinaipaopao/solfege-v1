import '../challenge/support/dom.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { THEORY_LEVELS as levels } from './.build/apps/web/src/theory/levels.js'
import * as rules from './.build/apps/web/src/theory/studio.js'
import * as storage from './.build/apps/web/src/theory/storage.js'
import { exportBackup, importBackup, parseBackup } from './.build/apps/web/src/theory/backup.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function setup() {
  const progress = rules.refreshOrders({ ...emptyProgress(), points: 32, upgrades: { piano: 1 } }, levels, new Date())
  progress.studio.delivered = 18
  storage.saveProgress(progress)
  return progress
}

test('布置仅限已买的设施和已解锁的房型，收纳不影响收入，次日保留', () => {
  const initial = setup()
  assert.equal(rules.roomIndex(initial.studio, 1), 1)
  for (const decor of [{ room: 2 }, { room: -1 }, { hidden: ['lamp'] }, { hidden: ['room'] }]) {
    assert.equal(storage.saveStudioDecor(decor, levels).ok, false)
    assert.deepEqual(storage.loadProgress(), initial)
  }

  const decor = { room: 0, hidden: ['piano'] }
  const result = storage.saveStudioDecor(decor, levels)
  assert.ok(result.ok)
  const latest = storage.loadProgress()
  assert.deepEqual(latest.studio.decor, decor)
  assert.equal(rules.roomIndex(latest.studio, 1), 0)
  assert.equal(rules.orderBonus(latest), 1)
  assert.equal(latest.points, 32)
  assert.deepEqual(rules.displayedFacilities(latest), [])

  const tomorrow = rules.refreshOrders(latest, levels, new Date(Date.now() + 86400000))
  assert.deepEqual(tomorrow.studio.decor, decor)
  assert.equal(tomorrow.studio.orders.length, 3)
  const reset = storage.saveStudioDecor({}, levels).progress
  assert.equal(rules.roomIndex(reset.studio, 1), 1)
  assert.deepEqual(rules.displayedFacilities(reset), ['piano'])
})

test('常用房型暂不可用时回到当前最高房型，跨标签页保存不覆盖金额，写入失败不假报成功', () => {
  const initial = setup()
  storage.saveProgress({ ...initial, points: 11 })
  const { progress } = storage.saveStudioDecor({ room: 1 }, levels)
  assert.equal(progress.points, 11)
  assert.equal(rules.roomIndex(progress.studio, 0), 0)
  assert.equal(rules.roomIndex(progress.studio, 2), 1)

  const saved = globalThis.localStorage
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => saved.getItem(key),
    setItem: () => { throw Error('quota') },
  } })
  try {
    const result = storage.saveStudioDecor({ room: 0 }, levels)
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'storage')
    assert.deepEqual(result.progress, progress)
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: saved })
  }
})

test('合并保留本机布置，空白设备还原原布置，损坏的房型和收纳表无法导入', async () => {
  setup()
  storage.saveStudioDecor({ room: 1, hidden: ['piano'] }, levels)
  const copy = exportBackup()
  storage.saveStudioDecor({ room: 0 }, levels)
  await importBackup(copy, () => {})
  assert.deepEqual(storage.loadProgress().studio.decor, { room: 0 })
  assert.equal(storage.loadProgress().points, 32)

  localStorage.clear()
  await importBackup(copy, () => {})
  assert.deepEqual(storage.loadProgress().studio.decor, { room: 1, hidden: ['piano'] })

  const badDecors = [
    true, null, [], { room: 5 }, { room: 0.1 }, { room: '0' },
    { hidden: ['unknown'] }, { hidden: 'piano' }, { hidden: ['piano', 'piano'] }, { hidden: ['lamp'] },
  ]
  for (const decor of badDecors) {
    const bad = JSON.parse(copy)
    bad.progress.studio.decor = decor
    assert.throws(() => parseBackup(JSON.stringify(bad)))
  }
})

test('新机未进店可布置并生成当天订单，隔夜切换刷新订单，口碑回落沿用原房型并可收纳', () => {
  const now = new Date()
  const today = rules.dayKey(now)
  const yesterday = rules.dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const fresh = storage.saveStudioDecor({ room: 0 }, levels)
  assert.equal(fresh.ok, true)
  assert.equal(fresh.progress.studio.day, today)
  assert.equal(fresh.progress.studio.orders.length, 2)
  assert.ok(fresh.progress.studio.orders.every(order => order.id.startsWith(today)))
  assert.deepEqual(fresh.progress.studio.decor, { room: 0 })
  assert.deepEqual(storage.loadProgress().studio, fresh.progress.studio)

  const base = { ...emptyProgress(), points: 11, upgrades: { piano: 1 } }
  storage.saveProgress({
    ...base,
    studio: { day: yesterday, orders: [], delivered: 2, album: { 小鱼: 2 } },
  })
  const rolled = storage.saveStudioDecor({ room: 0, hidden: ['piano'] }, levels)
  assert.equal(rolled.ok, true)
  assert.equal(rolled.progress.studio.day, today)
  assert.equal(rolled.progress.studio.orders.length, 2)
  assert.ok(rolled.progress.studio.orders.every(order => order.id.startsWith(today)))
  assert.deepEqual(rolled.progress.studio.album, { 小鱼: 2 })
  assert.equal(rolled.progress.points, 11)
  assert.deepEqual(rolled.progress.upgrades, { piano: 1 })
  assert.deepEqual(rolled.progress.studio.decor, { room: 0, hidden: ['piano'] })

  storage.saveProgress({
    ...base,
    studio: {
      day: today,
      orders: [],
      delivered: 16,
      album: { 小鱼: 2 },
      decor: { room: 2 },
    },
  })
  const kept = storage.saveStudioDecor({ room: 2, hidden: ['piano'] }, levels)
  assert.equal(kept.ok, true)
  assert.deepEqual(kept.progress.studio.decor, { room: 2, hidden: ['piano'] })
  assert.deepEqual(rules.displayedFacilities(kept.progress), [])
  const tier = rules.tierIndex(rules.reputation(kept.progress, levels))
  assert.equal(tier, 1)
  assert.equal(rules.roomIndex(kept.progress.studio, tier), 1)

  const shown = storage.saveStudioDecor({ room: 2 }, levels)
  assert.equal(shown.ok, true)
  assert.deepEqual(rules.displayedFacilities(shown.progress), ['piano'])
  assert.equal(rules.roomIndex(shown.progress.studio, tier), 1)
})
