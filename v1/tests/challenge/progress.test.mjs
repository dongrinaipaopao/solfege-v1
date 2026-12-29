import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildChallengeProgress,
  levelAccessMessage,
  planLevelEntry,
  resolveLevelAccess,
  resolveLevelAccessFromProgress,
} from './.build/apps/web/src/challenge/index.js'
import { LEVELS, makeAttempt } from './support/fixtures.mjs'

test('groups 20 levels into chapters in index order', () => {
  const progress = buildChallengeProgress([...LEVELS].reverse(), [])

  assert.equal(progress.totalLevels, 20)
  assert.equal(progress.starsTotal, 60)
  assert.deepEqual(
    progress.levels.map(view => view.level.index),
    Array.from({ length: 20 }, (_, index) => index + 1),
  )
  assert.deepEqual(
    progress.chapters.map(chapter => chapter.chapter),
    [1, 2, 3, 4],
  )
  assert.deepEqual(
    progress.chapters.map(chapter => chapter.levels.length),
    [5, 5, 5, 5],
  )
  assert.equal(progress.unlockedCount, 1)
  assert.equal(progress.levels[0].unlocked, true)
  assert.equal(progress.levels[1].unlocked, false)
})

test('unlocks the next level only after the target stars are met', () => {
  const progress = buildChallengeProgress(LEVELS, [
    makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 80 }),
  ])

  assert.equal(progress.levels[0].stars, 2)
  assert.equal(progress.levels[0].unlocked, true)
  assert.equal(progress.levels[1].stars, 0)
  assert.equal(progress.levels[1].unlocked, true)
  assert.equal(progress.levels[2].unlocked, false)
  assert.equal(progress.levels[2].requiredLevel.id, 'level-2')
  assert.equal(progress.levels[2].requiredStars, 1)
  assert.equal(progress.frontier.id, 'level-2')
  assert.equal(progress.unlockedCount, 2)
})

test('a level with a two-star target keeps the next level locked at one star', () => {
  const levels = [
    { ...LEVELS[0], targetStars: 2 },
    { ...LEVELS[1] },
  ]
  const progress = buildChallengeProgress(levels, [
    makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 65 }),
  ])

  assert.equal(progress.levels[0].stars, 1)
  assert.equal(progress.levels[0].unlocked, true)
  assert.equal(progress.levels[1].unlocked, false)
  assert.equal(progress.levels[1].requiredLevel.id, 'level-1')
  assert.equal(progress.levels[1].requiredStars, 2)
})

test('highest stars come from the best attempt and never regress on replay', () => {
  const high = makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 95 })
  const low = makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 40 })
  const progress = buildChallengeProgress(LEVELS, [high, low])

  assert.equal(progress.levels[0].stars, 3)
  assert.equal(progress.levels[0].bestAttempt.score, 95)
  assert.equal(progress.levels[1].unlocked, true)
})

test('independent practice attempts do not affect challenge progress', () => {
  const progress = buildChallengeProgress(LEVELS, [
    makeAttempt({ levelId: null, score: 100 }),
  ])

  assert.equal(progress.levels[0].stars, 0)
  assert.equal(progress.levels[0].bestAttempt, null)
  assert.equal(progress.unlockedCount, 1)
  assert.equal(progress.starsEarned, 0)
})

test('missing level ids are refused instead of defaulting to the first level', () => {
  const access = resolveLevelAccess(LEVELS, [], 'level-nope')
  assert.deepEqual(access, { kind: 'missing', levelId: 'level-nope' })

  const plan = planLevelEntry(buildChallengeProgress(LEVELS, []), 'level-nope', true)
  assert.equal(plan.kind, 'missing')
  assert.match(plan.message, /未找到关卡/)
})

test('locked levels never plan a practice start and explain the blocker', () => {
  const progress = buildChallengeProgress(LEVELS, [
    makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 80 }),
  ])

  const access = resolveLevelAccessFromProgress(progress, 'level-3')
  assert.equal(access.kind, 'locked')
  assert.match(levelAccessMessage(access), /第 2 关达到 1 星/)

  const plan = planLevelEntry(progress, 'level-3', true)
  assert.equal(plan.kind, 'locked')
  assert.equal(plan.level.id, 'level-3')
  assert.equal(plan.requiredLevel.id, 'level-2')
  assert.equal(plan.selection, undefined)
})

test('unlocked levels hand level, songId, mode and a fresh attempt id to practice', () => {
  const progress = buildChallengeProgress(LEVELS, [
    makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 80 }),
  ])

  const plan = planLevelEntry(progress, 'level-2', true, {
    mode: 'continuous',
    createId: () => 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  })
  assert.equal(plan.kind, 'start')
  assert.deepEqual(plan.selection, {
    level: LEVELS[1],
    songId: 'song-2',
    mode: 'continuous',
    attemptId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  })
})

test('each planned start carries its own attempt id', () => {
  const progress = buildChallengeProgress(LEVELS, [])
  const first = planLevelEntry(progress, 'level-1', true)
  const second = planLevelEntry(progress, 'level-1', true)

  assert.equal(first.kind, 'start')
  assert.equal(second.kind, 'start')
  assert.match(first.selection.attemptId, /^[0-9a-f-]{36}$/i)
  assert.notEqual(first.selection.attemptId, second.selection.attemptId)
})

test('a missing id generator is an explicit start failure, not a silent start', () => {
  const progress = buildChallengeProgress(LEVELS, [])
  const plan = planLevelEntry(progress, 'level-1', true, {
    createId: () => {
      throw new Error('当前环境不支持 crypto.randomUUID，无法生成练习 id')
    },
  })

  assert.equal(plan.kind, 'practice-error')
  assert.match(plan.message, /无法开始练习/)
})

test('missing practice wiring is an explicit state, not a fake score', () => {
  const progress = buildChallengeProgress(LEVELS, [])
  const plan = planLevelEntry(progress, 'level-1', false)

  assert.equal(plan.kind, 'practice-unavailable')
  assert.equal(plan.selection.songId, 'song-1')
  assert.match(plan.message, /练习模块尚未接入/)
})
