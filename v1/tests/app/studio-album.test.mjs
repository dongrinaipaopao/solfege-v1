// 学员来信（ADR-027）：每位学员前 3 次成功交付各留 1 封，换日保留，备份严格校验并按人取最大。
import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { applyAttempt, emptyProgress } from './.build/apps/web/src/theory/room.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import {
  deliverOrder,
  LETTERS_PER_STUDENT,
  refreshOrders,
  STUDENTS,
} from './.build/apps/web/src/theory/studio.js'
import { STUDENT_LETTERS } from './.build/apps/web/src/theory/studentLetters.js'
import { loadProgress, saveProgress, THEORY_STORAGE_KEY } from './.build/apps/web/src/theory/storage.js'
import { exportBackup, importBackup } from './.build/apps/web/src/theory/backup.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

const day = offset => new Date(2026, 11, 1 + offset, 9)
const levelOf = id => THEORY_LEVELS.find(level => level.id === id)
const attempt = (level, at) => ({
  levelId: level.id,
  correct: 4,
  total: 5,
  maxCombo: 4,
  stars: 2,
  points: 0,
  finishedAt: at.toISOString(),
  answers: level.questions.map((q, i) => ({ questionId: q.id, correct: i < 4 })),
})

function openWithStudent(progress, student, offset) {
  const opened = refreshOrders(progress, THEORY_LEVELS, day(offset))
  const order = { ...opened.studio.orders[0], student }
  return {
    progress: { ...opened, studio: { ...opened.studio, orders: [order, ...opened.studio.orders.slice(1)] } },
    order,
  }
}

function deliverFor(progress, student, offset) {
  const { progress: opened, order } = openWithStudent(progress, student, offset)
  const next = applyAttempt(opened, attempt(levelOf(order.levelId), new Date(2026, 11, 1 + offset, 12)))
  const result = deliverOrder(next, order.id)
  assert.equal(result.ok, true)
  return result.progress
}

test('交付达标前无信，首次成功留 1 封，重复交付不计，旧 delivered 不反推', () => {
  const { progress: opened, order } = openWithStudent(emptyProgress(), '小鱼', 0)
  assert.equal(opened.studio.album?.['小鱼'] ?? 0, 0)
  const ready = applyAttempt(opened, attempt(levelOf(order.levelId), new Date(2026, 11, 1, 12)))
  assert.equal(ready.studio.album?.['小鱼'] ?? 0, 0)

  const done = deliverOrder(ready, order.id)
  assert.equal(done.ok, true)
  assert.equal(done.progress.studio.album['小鱼'], 1)
  const again = deliverOrder(done.progress, order.id)
  assert.equal(again.ok, false)
  assert.equal(again.progress.studio.album['小鱼'], 1)

  // 旧存档只有累计 delivered：下一次交付只给当前学员记 1 封，不反推已交付的学员。
  const openedNext = refreshOrders(emptyProgress(), THEORY_LEVELS, day(1))
  const [first, second, ...rest] = openedNext.studio.orders
  const oldOrder = { ...first, student: '阿澄', delivered: true, paid: first.reward }
  const nextOrder = { ...second, student: '小鱼' }
  const legacy = {
    ...openedNext,
    studio: { ...openedNext.studio, delivered: 3, orders: [oldOrder, nextOrder, ...rest] },
  }
  const legacyReady = applyAttempt(legacy, attempt(levelOf(nextOrder.levelId), new Date(2026, 11, 2, 12)))
  const delivered = deliverOrder(legacyReady, nextOrder.id)
  assert.equal(delivered.ok, true)
  assert.deepEqual(delivered.progress.studio.album, { 小鱼: 1 })
})

test('同一学员成功交付 4 次封顶 3，换日保留，内置 STUDENTS 每人三封独立来信', () => {
  let progress = emptyProgress()
  for (let i = 0; i < 4; i += 1) {
    progress = deliverFor(progress, '小鱼', i)
    assert.equal(progress.studio.album['小鱼'], Math.min(i + 1, 3))
  }
  assert.equal(refreshOrders(progress, THEORY_LEVELS, day(10)).studio.album['小鱼'], 3)

  assert.deepEqual(
    Object.keys(STUDENT_LETTERS).sort(),
    STUDENTS.map(student => student.name).sort(),
  )
  assert.equal(LETTERS_PER_STUDENT, 3)
  const all = []
  for (const { name } of STUDENTS) {
    const letters = STUDENT_LETTERS[name]
    assert.equal(letters.length, LETTERS_PER_STUDENT)
    assert.equal(new Set(letters).size, LETTERS_PER_STUDENT)
    assert.ok(letters.every(text => typeof text === 'string' && text.trim().length > 0))
    all.push(...letters)
  }
  assert.equal(new Set(all).size, STUDENTS.length * LETTERS_PER_STUDENT)
})

test('进度与备份往返保留来信，仅来信不同且积分相同合并不重复入账，重复导入保持余额与逐人最大封数', async () => {
  saveProgress({
    ...emptyProgress(),
    points: 18,
    studio: {
      day: '2026-12-17',
      orders: [],
      delivered: 2,
      album: { 小鱼: 2, 阿澄: 1 },
    },
  })
  assert.deepEqual(loadProgress().studio.album, { 小鱼: 2, 阿澄: 1 })
  const exported = JSON.parse(exportBackup())
  assert.deepEqual(exported.progress.studio.album, { 小鱼: 2, 阿澄: 1 })

  const incoming = structuredClone(exported)
  incoming.progress.studio.album = { 小鱼: 1, 阿澄: 3, 珊珊: 2 }
  const raw = JSON.stringify(incoming)
  await importBackup(raw, () => {})
  let merged = loadProgress()
  assert.equal(merged.points, 18)
  assert.equal(merged.studio.day, '2026-12-17')
  assert.deepEqual(merged.studio.album, { 小鱼: 2, 阿澄: 3, 珊珊: 2 })

  await importBackup(raw, () => {})
  merged = loadProgress()
  assert.equal(merged.points, 18)
  assert.deepEqual(merged.studio.album, { 小鱼: 2, 阿澄: 3, 珊珊: 2 })
})

test('混合坏值本地读取保留有效来信，备份严格拒绝异常来信且不改本机', async () => {
  saveProgress({
    ...emptyProgress(),
    points: 42,
    upgrades: { room: 1 },
    studio: {
      day: '2026-12-17',
      orders: [],
      delivered: 1,
      album: { 小鱼: 1 },
    },
  })
  const original = localStorage.getItem(THEORY_STORAGE_KEY)
  const base = JSON.parse(exportBackup())
  const mixed = JSON.parse('{"小鱼":2,"陌生人":1,"阿澄":0,"珊珊":4,"海川":1.5,"小鸥":[1],"__proto__":1}')
  const badAlbums = [
    { 陌生人: 1 },
    { 小鱼: 0 },
    { 小鱼: 4 },
    { 小鱼: 1.5 },
    JSON.parse('{"__proto__":1,"constructor":1,"prototype":1}'),
    { 小鱼: [1] },
    [],
    mixed,
  ]
  for (const album of badAlbums) {
    const backup = structuredClone(base)
    backup.progress.studio.album = album
    await assert.rejects(importBackup(JSON.stringify(backup), () => {}))
    assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), original)
  }

  localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify({
    points: 42,
    upgrades: { room: 1 },
    bestStars: {},
    attempts: [],
    members: [],
    studio: { day: '2026-12-17', orders: [], delivered: 1, album: mixed },
  }))
  const loaded = loadProgress()
  assert.equal(loaded.points, 42)
  assert.deepEqual(loaded.upgrades, { room: 1 })
  assert.equal(loaded.studio.day, '2026-12-17')
  assert.equal(loaded.studio.delivered, 1)
  assert.deepEqual(loaded.studio.album, { 小鱼: 2 })
  assert.equal(Object.hasOwn(loaded.studio.album, '__proto__'), false)

  localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify({
    points: 42,
    studio: { day: '2026-12-17', orders: [], delivered: 0, album: [] },
  }))
  const loadedArray = loadProgress()
  assert.equal(loadedArray.points, 42)
  assert.ok(!Array.isArray(loadedArray.studio?.album))
})
