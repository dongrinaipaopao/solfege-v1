import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemoIdentityStorage, DEMO_IDENTITY_KEY } from './.build/apps/web/src/auth/demoIdentity.js'
import { LOCAL_DEMO_SESSION } from './.build/apps/web/src/auth/session.js'

/** 内存 Storage，模拟 localStorage 的三种状态。 */
function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, v),
    removeItem: k => void map.delete(k),
    get size() { return map.size },
    raw: k => map.get(k),
  }
}

/** 每次访问都抛错的 Storage（隐私模式）。 */
const throwingStorage = {
  getItem() { throw new Error('SecurityError') },
  setItem() { throw new Error('SecurityError') },
  removeItem() { throw new Error('SecurityError') },
}

test('演示身份：存进去能读回来，且与会话对象一致', () => {
  const store = memoryStorage()
  const identity = createDemoIdentityStorage(store)

  assert.equal(identity.load(), null, '初始应为未登录')

  identity.save()
  const raw = JSON.parse(store.raw(DEMO_IDENTITY_KEY))
  assert.equal(raw.version, 1)
  assert.equal(raw.kind, 'local-demo')
  assert.deepEqual(identity.load(), LOCAL_DEMO_SESSION)
})

test('演示身份：key 独立于学习数据命名空间', () => {
  const store = memoryStorage()
  createDemoIdentityStorage(store).save()
  assert.ok(!DEMO_IDENTITY_KEY.includes('theory'), '身份键不能放进 solfege.theory.*')
  assert.equal(store.size, 1, '只应写入一个键')
})

test('演示身份：clear 之后回到未登录', () => {
  const store = memoryStorage()
  const identity = createDemoIdentityStorage(store)
  identity.save()
  identity.clear()
  assert.equal(identity.load(), null)
})

test('演示身份：版本不符时丢弃旧值，不抛错', () => {
  const store = memoryStorage({
    [DEMO_IDENTITY_KEY]: JSON.stringify({ version: 99, kind: 'local-demo' }),
  })
  const identity = createDemoIdentityStorage(store)
  assert.equal(identity.load(), null)
  assert.equal(store.raw(DEMO_IDENTITY_KEY), undefined, '脏值应被清除')
})

test('演示身份：结构损坏或非 JSON 时降级为未登录', () => {
  for (const bad of ['{not json', 'null', '[]', JSON.stringify({ version: 1 })]) {
    const store = memoryStorage({ [DEMO_IDENTITY_KEY]: bad })
    const identity = createDemoIdentityStorage(store)
    assert.equal(identity.load(), null, `损坏值 ${bad} 应降级`)
    assert.equal(store.raw(DEMO_IDENTITY_KEY), undefined)
  }
})

test('演示身份：存储在隐私模式下抛错时不崩溃', () => {
  const identity = createDemoIdentityStorage(throwingStorage)
  assert.doesNotThrow(() => identity.save())
  assert.equal(identity.load(), null)
  assert.doesNotThrow(() => identity.clear())
})

test('演示身份：无存储时静默降级', () => {
  const identity = createDemoIdentityStorage(null)
  assert.doesNotThrow(() => identity.save())
  assert.equal(identity.load(), null)
  assert.doesNotThrow(() => identity.clear())
})
