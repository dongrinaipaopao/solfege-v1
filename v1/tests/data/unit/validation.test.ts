import assert from 'node:assert/strict'
import { test } from 'node:test'
import { starsForScore } from '@solfege/core/practice'
import { DataValidationError } from '../../../apps/web/src/data/errors'
import {
  assertLevelSongMatch,
  normalizeAttemptInput,
  normalizeUuid,
  parseAttemptInput,
  parseUuid,
  sameAttemptContent,
} from '../../../apps/web/src/data/validation'

const SONG = '5a9f0000-0000-4000-8000-000000000001'
const LEVEL = '1e7e1000-0000-4000-8000-000000000001'
const ID = 'a7700000-0000-4000-8000-0000000000aa'

function input(overrides: Record<string, unknown> = {}) {
  return {
    id: ID,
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

test('合法输入通过校验：UUID 统一小写，数值保持评分引擎精度（不舍入）', () => {
  const parsed = normalizeAttemptInput(
    input({ score: 82.126, pitchPct: 86.004, completeness: 99.999, rhythmPct: 77.777, avgCents: -12.444 }),
  )
  assert.deepEqual(parsed, {
    id: ID,
    mode: 'follow',
    songId: SONG,
    levelId: LEVEL,
    score: 82.126,
    pitchPct: 86.004,
    completeness: 99.999,
    rhythmPct: 77.777,
    avgCents: -12.444,
  })
})

test('临界分数不被舍入放大：59.6 仍是 0 星，59.999 不会变成 60', () => {
  const parsed = normalizeAttemptInput(input({ score: 59.6 }))
  assert.equal(parsed.score, 59.6)
  assert.equal(starsForScore(parsed.score), 0)

  const almost = normalizeAttemptInput(input({ score: 59.999 }))
  assert.equal(almost.score, 59.999)
  assert.equal(starsForScore(almost.score), 0)

  // 契约上的 60 分仍然是一星。
  assert.equal(starsForScore(normalizeAttemptInput(input({ score: 60 })).score), 1)
})

test('UUID 大小写：校验接受任意大小写，规范化后统一小写', () => {
  assert.equal(parseUuid(ID.toUpperCase(), 'id'), ID)
  assert.equal(normalizeUuid('A7700000-0000-4000-8000-0000000000AA'), ID)

  const parsed = normalizeAttemptInput(
    input({
      id: ID.toUpperCase(),
      songId: SONG.toUpperCase(),
      levelId: LEVEL.toUpperCase(),
    }),
  )
  assert.equal(parsed.id, ID)
  assert.equal(parsed.songId, SONG)
  assert.equal(parsed.levelId, LEVEL)

  const upper = parseAttemptInput(input({ levelId: null }))
  // 空关卡不做大小写处理。
  assert.equal(upper.levelId, null)
})

test('独立练习允许 levelId=null，时值与音分可为 null/省略', () => {
  const parsed = parseAttemptInput(
    input({ levelId: null, rhythmPct: null, avgCents: null }),
  )
  assert.equal(parsed.levelId, null)
  assert.equal(parsed.rhythmPct, null)
  assert.equal(parsed.avgCents, null)

  const omitted = parseAttemptInput({
    ...input(),
    levelId: undefined,
    rhythmPct: undefined,
    avgCents: undefined,
  })
  assert.equal(omitted.levelId, null)
  assert.equal(omitted.rhythmPct, null)
  assert.equal(omitted.avgCents, null)
})

test('百分比越界、NaN、Infinity、字符串数字都被拒绝', () => {
  for (const field of ['score', 'pitchPct', 'completeness', 'rhythmPct']) {
    for (const value of [-1, 101, Number.NaN, Number.POSITIVE_INFINITY, '80', true]) {
      assert.throws(
        () => parseAttemptInput(input({ [field]: value })),
        (error: unknown) =>
          error instanceof DataValidationError && error.field === field,
        `${field}=${String(value)}`,
      )
    }
  }
  assert.throws(
    () => parseAttemptInput(input({ avgCents: Number.NaN })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'avgCents',
  )
})

test('ID / mode / 对象形状错误被拒绝', () => {
  assert.throws(() => parseAttemptInput(null), DataValidationError)
  assert.throws(() => parseAttemptInput([]), DataValidationError)
  assert.throws(
    () => parseAttemptInput(input({ id: 'not-a-uuid' })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'id',
  )
  assert.throws(
    () => parseAttemptInput(input({ songId: '5a9f' })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'songId',
  )
  assert.throws(
    () => parseAttemptInput(input({ levelId: 'x' })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'levelId',
  )
  assert.throws(
    () => parseAttemptInput(input({ mode: 'karaoke' })),
    (error: unknown) => error instanceof DataValidationError && error.field === 'mode',
  )
})

test('level/song 一致性：空关卡放行，未知关卡与不匹配拒绝（大小写不敏感）', () => {
  const base = parseAttemptInput(input())
  assert.doesNotThrow(() => assertLevelSongMatch({ ...base, levelId: null }, null))
  assert.doesNotThrow(() => assertLevelSongMatch(base, SONG))
  assert.doesNotThrow(() => assertLevelSongMatch(base, SONG.toUpperCase()))
  assert.throws(
    () => assertLevelSongMatch(base, null),
    (error: unknown) => error instanceof DataValidationError && error.field === 'levelId',
  )
  assert.throws(
    () => assertLevelSongMatch(base, '5a9f0000-0000-4000-8000-000000000002'),
    (error: unknown) => error instanceof DataValidationError && error.field === 'songId',
  )
})

test('重复提交比较只看内容，不看 userId/createdAt；UUID 大小写不敏感、数值精确比较', () => {
  const base = parseAttemptInput(input())
  const existing = {
    ...base,
    userId: 'a11ce000-0000-4000-8000-000000000002',
    createdAt: '2025-01-01T00:00:00.000Z',
  }
  assert.equal(sameAttemptContent(existing, base), true)
  assert.equal(sameAttemptContent({ ...existing, score: 90 }, base), false)
  assert.equal(sameAttemptContent({ ...existing, rhythmPct: null }, base), false)
  assert.equal(sameAttemptContent({ ...existing, levelId: null }, base), false)

  // PostgreSQL 回读小写；调用方可能拿大写重试 → 仍是同一份内容。
  assert.equal(
    sameAttemptContent({ ...existing, id: ID.toUpperCase(), songId: SONG.toUpperCase() }, base),
    true,
  )

  // 两份不同的原始输入不能被舍入成“同一份”。
  assert.equal(
    sameAttemptContent({ ...existing, score: 82.121 }, { ...base, score: 82.129 }),
    false,
  )
})
