import assert from 'node:assert/strict'
import { test } from 'node:test'
import { IDBFactory as FakeIDBFactory } from 'fake-indexeddb'
import type { AttemptInput, Profile } from '@solfege/core/practice'
import {
  LOCAL_DEMO_PROFILE,
  LOCAL_DEMO_USER_ID,
  LocalDataProvider,
} from '../../../apps/web/src/data/localProvider'
import { DataConflictError, DataValidationError } from '../../../apps/web/src/data/errors'

const SONG = '5a9f0000-0000-4000-8000-000000000001'
const LEVEL = '1e7e1000-0000-4000-8000-000000000001'
const ATTEMPT_ID = 'a7700000-0000-4000-8000-0000000000aa'
const ATTEMPT_ID_2 = 'a7700000-0000-4000-8000-0000000000bb'
const FIXED_NOW = '2025-09-01T08:00:00.000Z'

let counter = 0

function makeProvider(options: {
  indexedDB?: unknown
  dbName?: string
  identity?: Profile
} = {}) {
  counter += 1
  return new LocalDataProvider({
    indexedDB: (options.indexedDB ?? new FakeIDBFactory()) as unknown as IDBFactory,
    dbName: options.dbName ?? `solfege-test-${counter}`,
    identity: options.identity,
    now: () => new Date(FIXED_NOW),
  })
}

function input(overrides: Partial<AttemptInput> = {}): AttemptInput {
  return {
    id: ATTEMPT_ID,
    mode: 'follow',
    songId: SONG,
    levelId: LEVEL,
    score: 82,
    pitchPct: 86,
    completeness: 100,
    rhythmPct: 78,
    avgCents: -12.4,
    ...overrides,
  }
}

test('本机身份与目录：默认学生身份，20 关按 index 升序', async () => {
  const provider = makeProvider()
  const profile = await provider.getProfile()
  assert.equal(profile.id, LOCAL_DEMO_USER_ID)
  assert.equal(profile.role, 'student')
  assert.equal(profile.name, LOCAL_DEMO_PROFILE.name)

  const levels = await provider.listLevels()
  assert.equal(levels.length, 20)
  assert.deepEqual(
    levels.map(level => level.index),
    Array.from({ length: 20 }, (_, i) => i + 1),
  )
})

test('保存报告：userId 来自本机身份，createdAt 由 provider 写入，列表按时间升序', async () => {
  const provider = makeProvider()
  const saved = await provider.saveAttempt(input())

  assert.equal(saved.userId, LOCAL_DEMO_USER_ID)
  assert.equal(saved.createdAt, FIXED_NOW)
  assert.equal(saved.score, 82)

  const attempts = await provider.listAttempts()
  assert.equal(attempts.length, 1)
  assert.deepEqual(attempts[0], saved)
})

test('保存报告：百分值保留评分引擎原始精度，不做舍入', async () => {
  const provider = makeProvider()
  const saved = await provider.saveAttempt(
    input({ score: 82.126, pitchPct: 86.004, completeness: 99.999, avgCents: -12.444 }),
  )
  assert.equal(saved.score, 82.126)
  assert.equal(saved.pitchPct, 86.004)
  assert.equal(saved.completeness, 99.999)
  assert.equal(saved.avgCents, -12.444)
})

test('保存报告：不同原始分数不会被当成同一份内容（临界分数不被抬高）', async () => {
  const provider = makeProvider()
  const low = await provider.saveAttempt(input({ score: 59.6 }))
  assert.equal(low.score, 59.6)

  await assert.rejects(
    () => provider.saveAttempt(input({ score: 59.61 })),
    DataConflictError,
  )

  const attempts = await provider.listAttempts()
  assert.equal(attempts.length, 1)
  assert.equal(attempts[0].score, 59.6)
})

test('固定 UUID 重试：大小写不同的同一 ID 复用同一记录，不产生第二条', async () => {
  const provider = makeProvider()
  const first = await provider.saveAttempt(input())
  const retried = await provider.saveAttempt(
    input({ id: ATTEMPT_ID.toUpperCase(), songId: SONG.toUpperCase(), levelId: LEVEL.toUpperCase() }),
  )

  assert.equal(retried.id, ATTEMPT_ID)
  assert.equal(retried.createdAt, first.createdAt)
  const attempts = await provider.listAttempts()
  assert.equal(attempts.length, 1)
  assert.equal(attempts[0].id, ATTEMPT_ID)
})

test('输入验证：越界百分比 / 未知曲目 / 关卡曲目不匹配都拒绝且不落库', async () => {
  const provider = makeProvider()

  await assert.rejects(
    () => provider.saveAttempt(input({ score: 101 })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'score',
  )
  await assert.rejects(
    () => provider.saveAttempt(input({ songId: '5a9f0000-0000-4000-8000-00000000ffff' })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'songId',
  )
  await assert.rejects(
    () => provider.saveAttempt(input({ songId: '5a9f0000-0000-4000-8000-000000000002' })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'songId',
  )
  await assert.rejects(
    () => provider.saveAttempt(input({ levelId: '1e7e1000-0000-4000-8000-0000000000ff' })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'levelId',
  )

  assert.deepEqual(await provider.listAttempts(), [])
})

test('独立练习允许 levelId=null，并保存时值/音分为 null', async () => {
  const provider = makeProvider()
  const saved = await provider.saveAttempt(
    input({ levelId: null, rhythmPct: null, avgCents: null }),
  )
  assert.equal(saved.levelId, null)
  assert.equal(saved.rhythmPct, null)
  assert.equal(saved.avgCents, null)
  assert.equal((await provider.listAttempts()).length, 1)
})

test('重复提交同一 ID + 同一内容：返回原记录，不新增', async () => {
  const provider = makeProvider()
  const first = await provider.saveAttempt(input())
  const second = await provider.saveAttempt(input())
  const third = await provider.saveAttempt(input({ score: 82.0 }))

  assert.deepEqual(second, first)
  assert.deepEqual(third, first)
  assert.equal((await provider.listAttempts()).length, 1)
  assert.equal(third.createdAt, first.createdAt)
})

test('同一 ID 但内容不同：抛冲突，原记录保持不变', async () => {
  const provider = makeProvider()
  const first = await provider.saveAttempt(input())

  await assert.rejects(
    () => provider.saveAttempt(input({ score: 90 })),
    DataConflictError,
  )

  const attempts = await provider.listAttempts()
  assert.equal(attempts.length, 1)
  assert.deepEqual(attempts[0], first)
})

test('离线持久化：新 provider 实例读取同一 IndexedDB 仍有记录', async () => {
  const factory = new FakeIDBFactory()
  const dbName = 'solfege-persistence-test'
  const firstProvider = makeProvider({ indexedDB: factory, dbName })
  const saved = await firstProvider.saveAttempt(input())

  const secondProvider = makeProvider({ indexedDB: factory, dbName })
  const attempts = await secondProvider.listAttempts()
  assert.equal(attempts.length, 1)
  assert.deepEqual(attempts[0], saved)
})

test('本机身份隔离：不同身份共享数据库时看不到彼此记录，也不能复用对方 ID', async () => {
  const factory = new FakeIDBFactory()
  const dbName = 'solfege-identity-test'
  const other: Profile = {
    id: '10ca1d00-0000-4000-8000-000000000002',
    role: 'student',
    name: '另一个本机身份',
  }

  const studentA = makeProvider({ indexedDB: factory, dbName })
  const studentB = makeProvider({ indexedDB: factory, dbName, identity: other })

  const savedA = await studentA.saveAttempt(input())
  assert.deepEqual(await studentB.listAttempts(), [])

  // 同一 attempt ID、同一内容，但属于另一个身份 → 冲突，不能读到 A 的记录。
  await assert.rejects(() => studentB.saveAttempt(input()), DataConflictError)

  const savedB = await studentB.saveAttempt(input({ id: ATTEMPT_ID_2, levelId: null }))
  assert.equal(savedB.userId, other.id)
  assert.deepEqual((await studentA.listAttempts()).map(a => a.id), [savedA.id])
  assert.deepEqual((await studentB.listAttempts()).map(a => a.id), [savedB.id])
})
