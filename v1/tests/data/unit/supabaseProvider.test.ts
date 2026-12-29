import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AttemptInput } from '@solfege/core/practice'
import {
  AuthRequiredError,
  DataAccessError,
  DataConflictError,
  DataValidationError,
  SessionChangedError,
} from '../../../apps/web/src/data/errors'
import {
  ATTEMPT_COLUMNS,
  LEVEL_COLUMNS,
  SupabaseDataProvider,
  assertSupabaseClient,
  createSupabaseDataProvider,
  createSupabaseProfileLoader,
  parseAttemptRow,
  parseLevelRow,
  parseProfileRow,
} from '../../../apps/web/src/data/supabaseProvider'
import { createFakeSupabase, findCalls } from '../helpers/fakeSupabase'

const USER = 'a11ce000-0000-4000-8000-000000000002'
const OTHER_USER = 'a11ce000-0000-4000-8000-000000000003'
const SONG = '5a9f0000-0000-4000-8000-000000000001'
const SONG_2 = '5a9f0000-0000-4000-8000-000000000002'
const LEVEL = '1e7e1000-0000-4000-8000-000000000001'
const ATTEMPT = 'a7700000-0000-4000-8000-0000000000aa'
const CREATED_AT = '2025-09-01T08:00:00+00:00'

function attemptRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ATTEMPT,
    user_id: USER,
    song_id: SONG,
    level_id: LEVEL,
    mode: 'follow',
    score: 82,
    pitch_pct: 86,
    completeness: 100,
    rhythm_pct: 78,
    avg_cents: -12.4,
    created_at: CREATED_AT,
    ...overrides,
  }
}

function levelRow() {
  return {
    id: LEVEL,
    song_id: SONG,
    chapter: 1,
    index: 1,
    title: 'C 大调音阶（上行）',
    target_stars: 1,
  }
}

function input(overrides: Partial<AttemptInput> = {}): AttemptInput {
  return {
    id: ATTEMPT,
    mode: 'follow',
    songId: SONG,
    levelId: LEVEL,
    score: 82.126,
    pitchPct: 86,
    completeness: 100,
    rhythmPct: 78,
    avgCents: -12.4,
    ...overrides,
  }
}

test('getProfile：角色来自 profiles 行，按会话 user id 查询', async () => {
  const fake = createFakeSupabase({
    user: { id: USER, email: 'student@demo.local' },
    handler: () => ({ data: { id: USER, role: 'teacher', name: '张老师' }, error: null }),
  })
  const provider = new SupabaseDataProvider(fake.client, USER)
  const profile = await provider.getProfile()

  assert.deepEqual(profile, { id: USER, role: 'teacher', name: '张老师' })
  assert.equal(fake.calls[0].table, 'profiles')
  assert.deepEqual(fake.calls[0].filters, [['id', USER]])
})

test('getProfile：资料不存在返回 null；未登录抛 AuthRequiredError', async () => {
  const missing = createFakeSupabase({
    user: { id: USER },
    handler: () => ({ data: null, error: null }),
  })
  assert.equal(await new SupabaseDataProvider(missing.client, USER).getProfile(), null)

  const anonymous = createFakeSupabase({ user: null })
  await assert.rejects(
    () => new SupabaseDataProvider(anonymous.client, USER).getProfile(),
    AuthRequiredError,
  )
  assert.equal(anonymous.calls.length, 0)
})

test('列表读取：levels 用 snake_case 映射并按 index 排序', async () => {
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: () => ({
      data: [
        { ...levelRow(), id: '1e7e1000-0000-4000-8000-000000000002', index: 2, chapter: 1 },
        levelRow(),
      ],
      error: null,
    }),
  })
  const levels = await new SupabaseDataProvider(fake.client, USER).listLevels()

  assert.deepEqual(levels.map(level => level.index), [1, 2])
  assert.deepEqual(levels[0], {
    id: LEVEL,
    songId: SONG,
    chapter: 1,
    index: 1,
    title: 'C 大调音阶（上行）',
    targetStars: 1,
  })
  assert.equal(fake.calls[0].columns, LEVEL_COLUMNS)
  assert.deepEqual(fake.calls[0].order, { column: 'index', ascending: true })
})

test('listAttempts：只按当前用户过滤，snake_case → camelCase，非法行报错', async () => {
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: () => ({
      data: [attemptRow(), attemptRow({ id: 'a7700000-0000-4000-8000-0000000000bb', level_id: null, rhythm_pct: null, avg_cents: null })],
      error: null,
    }),
  })
  const attempts = await new SupabaseDataProvider(fake.client, USER).listAttempts()

  assert.equal(attempts.length, 2)
  assert.equal(attempts[0].userId, USER)
  assert.equal(attempts[0].pitchPct, 86)
  assert.equal(attempts[1].levelId, null)
  assert.equal(attempts[1].rhythmPct, null)
  assert.equal(attempts[1].avgCents, null)
  assert.equal(fake.calls[0].columns, ATTEMPT_COLUMNS)
  assert.deepEqual(fake.calls[0].filters, [['user_id', USER]])

  fake.setHandler(() => ({ data: [attemptRow({ user_id: OTHER_USER })], error: null }))
  await assert.rejects(
    () => new SupabaseDataProvider(fake.client, USER).listAttempts(),
    DataAccessError,
  )
})

test('saveAttempt：user_id/created_at 不进入 payload，由会话与数据库决定', async () => {
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table === 'levels') return { data: { id: LEVEL, song_id: SONG }, error: null }
      return { data: attemptRow({ score: 82.126 }), error: null }
    },
  })
  const provider = new SupabaseDataProvider(fake.client, USER)
  const saved = await provider.saveAttempt(input())

  assert.equal(saved.userId, USER)
  assert.equal(saved.createdAt, CREATED_AT)
  assert.equal(saved.score, 82.126)

  const inserts = findCalls(fake, 'attempts', 'insert')
  assert.equal(inserts.length, 1)
  const payload = inserts[0].payload
  assert.ok(payload)
  assert.equal('user_id' in payload, false)
  assert.equal('created_at' in payload, false)
  assert.deepEqual(payload, {
    id: ATTEMPT,
    song_id: SONG,
    level_id: LEVEL,
    mode: 'follow',
    score: 82.126,
    pitch_pct: 86,
    completeness: 100,
    rhythm_pct: 78,
    avg_cents: -12.4,
  })
})

test('saveAttempt：非法输入不会触达 Supabase；未登录不会写入', async () => {
  const invalid = createFakeSupabase({ user: { id: USER } })
  await assert.rejects(
    () => new SupabaseDataProvider(invalid.client, USER).saveAttempt(input({ score: -1 })),
    DataValidationError,
  )
  assert.equal(invalid.calls.length, 0)

  const anonymous = createFakeSupabase({ user: null })
  await assert.rejects(
    () => new SupabaseDataProvider(anonymous.client, USER).saveAttempt(input()),
    AuthRequiredError,
  )
  assert.equal(anonymous.calls.length, 0)
})

test('saveAttempt：关卡与曲目不匹配时在写库前拒绝', async () => {
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: () => ({ data: { id: LEVEL, song_id: SONG_2 }, error: null }),
  })
  await assert.rejects(
    () => new SupabaseDataProvider(fake.client, USER).saveAttempt(input()),
    (error: unknown) => error instanceof DataValidationError && error.field === 'songId',
  )
  assert.equal(findCalls(fake, 'attempts', 'insert').length, 0)
})

test('重复提交同一内容：主键冲突后返回原记录', async () => {
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table === 'levels') return { data: { id: LEVEL, song_id: SONG }, error: null }
      if (call.op === 'insert') {
        return { data: null, error: { code: '23505', message: 'duplicate key value' } }
      }
      return { data: attemptRow({ score: 82.126 }), error: null }
    },
  })
  const saved = await new SupabaseDataProvider(fake.client, USER).saveAttempt(input())

  assert.equal(saved.id, ATTEMPT)
  assert.equal(saved.score, 82.126)
  const reads = findCalls(fake, 'attempts', 'select')
  assert.equal(reads.length, 1)
  assert.deepEqual(reads[0].filters, [['id', ATTEMPT]])
})

test('同一 ID 内容不同 / 原记录不可见：抛冲突', async () => {
  const conflict = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table === 'levels') return { data: { id: LEVEL, song_id: SONG }, error: null }
      if (call.op === 'insert') return { data: null, error: { code: '23505', message: 'dup' } }
      return { data: attemptRow({ score: 90 }), error: null }
    },
  })
  await assert.rejects(
    () => new SupabaseDataProvider(conflict.client, USER).saveAttempt(input()),
    DataConflictError,
  )

  const hidden = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table === 'levels') return { data: { id: LEVEL, song_id: SONG }, error: null }
      if (call.op === 'insert') return { data: null, error: { code: '23505', message: 'dup' } }
      return { data: null, error: null }
    },
  })
  await assert.rejects(
    () => new SupabaseDataProvider(hidden.client, USER).saveAttempt(input()),
    DataConflictError,
  )
})

test('数据库错误映射：约束错误 → 校验错误，权限/未知错误 → 访问错误', async () => {
  for (const [code, expected] of [
    ['23503', DataValidationError],
    ['23514', DataValidationError],
    ['22P02', DataValidationError],
    ['42501', DataAccessError],
    ['XX000', DataAccessError],
  ] as const) {
    const fake = createFakeSupabase({
      user: { id: USER },
      handler: call => {
        if (call.table === 'levels') return { data: { id: LEVEL, song_id: SONG }, error: null }
        return { data: null, error: { code, message: `db error ${code}` } }
      },
    })
    await assert.rejects(
      () => new SupabaseDataProvider(fake.client, USER).saveAttempt(input()),
      expected,
      code,
    )
  }
})

test('行映射拒绝异常数据', () => {
  assert.throws(() => parseProfileRow({ id: USER, role: 'admin', name: 'x' }), DataAccessError)
  assert.throws(() => parseProfileRow({ id: 'nope', role: 'student', name: 'x' }), DataAccessError)
  assert.throws(() => parseLevelRow({ ...levelRow(), index: 21 }), DataAccessError)
  assert.throws(() => parseLevelRow({ ...levelRow(), target_stars: 0 }), DataAccessError)
  assert.throws(() => parseAttemptRow(attemptRow({ score: Number.NaN })), DataAccessError)
  assert.throws(() => parseAttemptRow(attemptRow({ created_at: 'not-a-date' })), DataAccessError)
  assert.throws(() => parseAttemptRow(attemptRow({ mode: 'karaoke' })), DataAccessError)
})

test('profile loader 复用同一映射并拒绝非法 userId', async () => {
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: () => ({ data: { id: USER, role: 'student', name: '李同学' }, error: null }),
  })
  const load = createSupabaseProfileLoader(fake.client)
  assert.deepEqual(await load(USER), { id: USER, role: 'student', name: '李同学' })
  await assert.rejects(() => load('not-a-uuid'), DataValidationError)
})

test('assertSupabaseClient 拒绝缺少 auth/from 的对象', () => {
  assert.throws(() => assertSupabaseClient(null), DataAccessError)
  assert.throws(() => assertSupabaseClient({}), DataAccessError)
  assert.throws(() => assertSupabaseClient({ auth: {}, from() {} }), DataAccessError)
})

test('provider 必须绑定会话 user id：非法 id 在构造时拒绝', () => {
  const fake = createFakeSupabase({ user: { id: USER } })
  assert.throws(
    () => new SupabaseDataProvider(fake.client, 'not-a-uuid'),
    (error: unknown) => error instanceof DataValidationError && error.field === 'sessionUserId',
  )
  const provider = createSupabaseDataProvider(fake.client, USER.toUpperCase())
  assert.equal(provider.sessionUserId, USER)
  assert.equal(provider.isStale, false)
})

test('换号后旧 provider 立即失效：不会再发出读写，也不会把报告写到新账号名下', async () => {
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table === 'levels') return { data: { id: LEVEL, song_id: SONG }, error: null }
      return { data: attemptRow(), error: null }
    },
  })
  const provider = new SupabaseDataProvider(fake.client, USER)

  // 换号发生在操作之前：写入前就拒绝，一个 insert 都不发。
  fake.setUser({ id: OTHER_USER })
  const beforeWrite = fake.calls.length
  await assert.rejects(() => provider.saveAttempt(input()), SessionChangedError)
  assert.equal(findCalls(fake, 'attempts', 'insert').length, 0)
  assert.equal(provider.isStale, true)
  assert.ok(fake.calls.length >= beforeWrite)

  // 一旦失效就永久 fail-closed：连 getUser / select 都不再发。
  const afterStale = fake.calls.length
  fake.setUser({ id: USER })
  await assert.rejects(() => provider.listAttempts(), SessionChangedError)
  await assert.rejects(() => provider.getProfile(), SessionChangedError)
  await assert.rejects(() => provider.saveAttempt(input()), SessionChangedError)
  assert.equal(fake.calls.length, afterStale)
})

test('换号后列表按绑定身份过滤：读不到新账号的数据', async () => {
  let servedUser = USER
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table !== 'attempts') return { data: null, error: null }
      return { data: [attemptRow({ user_id: servedUser })], error: null }
    },
  })
  const provider = new SupabaseDataProvider(fake.client, USER)
  assert.equal((await provider.listAttempts()).length, 1)

  // SDK 已经换成另一个账号：旧 provider 不再读取，也不会把 B 的记录返回给 A 的页面。
  servedUser = OTHER_USER
  fake.setUser({ id: OTHER_USER })
  await assert.rejects(() => provider.listAttempts(), SessionChangedError)
  assert.equal(findCalls(fake, 'attempts', 'select').length, 1)
})

test('保存期间换号：写回的行不属于绑定身份时报会话变更，而不是当成成功', async () => {
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table === 'levels') return { data: { id: LEVEL, song_id: SONG }, error: null }
      // 模拟校验通过后、insert 之间 SDK 换了账号，数据库按 auth.uid() 写到了新账号。
      fake.setUser({ id: OTHER_USER })
      return { data: attemptRow({ user_id: OTHER_USER }), error: null }
    },
  })
  const provider = new SupabaseDataProvider(fake.client, USER)
  await assert.rejects(
    () => provider.saveAttempt(input()),
    (error: unknown) => error instanceof SessionChangedError && /保存期间/.test(error.message),
  )
  assert.equal(provider.isStale, true)
  await assert.rejects(() => provider.listAttempts(), SessionChangedError)
})

test('固定 UUID 大小写不同：写入用规范小写，重试读回同一条记录', async () => {
  const upper = ATTEMPT.toUpperCase()
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table === 'levels') return { data: { id: LEVEL.toUpperCase(), song_id: SONG.toUpperCase() }, error: null }
      if (call.op === 'insert') {
        return { data: null, error: { code: '23505', message: 'duplicate key value' } }
      }
      // PostgreSQL 回读的是小写 UUID 与同一组原始数值。
      return { data: attemptRow({ score: 82.126 }), error: null }
    },
  })

  const saved = await new SupabaseDataProvider(fake.client, USER).saveAttempt(
    input({ id: upper, songId: SONG.toUpperCase(), levelId: LEVEL.toUpperCase() }),
  )
  assert.equal(saved.id, ATTEMPT)

  const inserts = findCalls(fake, 'attempts', 'insert')
  assert.equal(inserts.length, 1)
  assert.equal(inserts[0].payload?.id, ATTEMPT)
  assert.equal(inserts[0].payload?.song_id, SONG)
  assert.equal(inserts[0].payload?.level_id, LEVEL)

  const levelReads = findCalls(fake, 'levels', 'select')
  assert.deepEqual(levelReads[0].filters, [['id', LEVEL]])
  const reads = findCalls(fake, 'attempts', 'select')
  assert.deepEqual(reads[0].filters, [['id', ATTEMPT]])
})

test('两账号切换：新会话的 provider 只读自己的行，旧 provider 同时失效', async () => {
  const rowsByUser: Record<string, Record<string, unknown>> = {
    [USER]: attemptRow({ id: 'a7700000-0000-4000-8000-0000000000a1', user_id: USER }),
    [OTHER_USER]: attemptRow({ id: 'a7700000-0000-4000-8000-0000000000b1', user_id: OTHER_USER }),
  }
  const fake = createFakeSupabase({
    user: { id: USER },
    handler: call => {
      if (call.table !== 'attempts') return { data: null, error: null }
      const filter = call.filters.find(([column]) => column === 'user_id')
      const user = typeof filter?.[1] === 'string' ? filter[1] : ''
      return { data: rowsByUser[user] ? [rowsByUser[user]] : [], error: null }
    },
  })

  const providerA = new SupabaseDataProvider(fake.client, USER)
  assert.deepEqual((await providerA.listAttempts()).map(row => row.userId), [USER])

  // 切换到账号 B：新会话拿到新 provider，旧 provider 立即失效。
  fake.setUser({ id: OTHER_USER })
  const providerB = new SupabaseDataProvider(fake.client, OTHER_USER)
  assert.deepEqual((await providerB.listAttempts()).map(row => row.userId), [OTHER_USER])

  await assert.rejects(() => providerA.listAttempts(), SessionChangedError)
  assert.equal(providerA.isStale, true)
  assert.equal(providerB.isStale, false)

  // B 的写入不会因为 A 的旧页面而丢失身份校验。
  const before = findCalls(fake, 'attempts', 'insert').length
  await assert.rejects(
    () => providerA.saveAttempt(input({ id: 'a7700000-0000-4000-8000-0000000000a2' })),
    SessionChangedError,
  )
  assert.equal(findCalls(fake, 'attempts', 'insert').length, before)
})
