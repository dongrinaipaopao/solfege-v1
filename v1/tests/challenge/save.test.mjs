import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AttemptInputError,
  buildChallengeProgress,
  saveChallengeAttempt,
  starsForStoredScore,
} from './.build/apps/web/src/challenge/index.js'
import {
  LEVELS,
  MemoryProvider,
  OTHER_STUDENT,
  makeAttempt,
  makeInput,
  uuid,
} from './support/fixtures.mjs'

test('saves the exact attempt input and reports a new best', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ score: 92 })

  const result = await saveChallengeAttempt(provider, input)

  assert.deepEqual(provider.saveCalls, [input])
  assert.equal(result.attempt.id, input.id)
  assert.equal(result.stars, 3)
  assert.equal(result.previousBest, 0)
  assert.equal(result.bestStars, 3)
  assert.equal(result.isNewBest, true)
  assert.equal(result.appliesToChallenge, true)
  assert.equal(result.progressWarning, null)
  assert.equal(provider.listAttemptsCalls, 1)
})

test('compares against the historical best for the same level only', async () => {
  const provider = new MemoryProvider({
    attempts: [
      makeAttempt({ levelId: 'level-1', score: 80 }),
      makeAttempt({ levelId: 'level-2', songId: 'song-2', score: 100 }),
      makeAttempt({ levelId: null, score: 100 }),
    ],
  })
  const input = makeInput({ score: 78, levelId: 'level-1' })

  const result = await saveChallengeAttempt(provider, input)

  assert.equal(result.stars, 2)
  assert.equal(result.previousBest, 2)
  assert.equal(result.bestStars, 2)
  assert.equal(result.isNewBest, false)
})

test('stars come from the provider-normalized score, not the raw report', async () => {
  const provider = new MemoryProvider()
  // The local provider stores two decimals, so 74.999 is persisted as 75.
  const input = makeInput({ score: 74.999, levelId: 'level-1', songId: 'song-1' })

  const result = await saveChallengeAttempt(provider, input)

  assert.equal(result.attempt.score, 75)
  assert.equal(result.stars, 2)
  assert.equal(result.bestStars, 2)

  // The map derives its stars from the same stored attempt.
  const progress = buildChallengeProgress(LEVELS, provider.attempts)
  assert.equal(progress.levels[0].stars, 2)
  assert.equal(progress.levels[1].unlocked, true)
})

test('a provider score outside 0-100 yields unknown stars instead of throwing', async () => {
  const provider = new MemoryProvider({ normalizeScore: () => 140 })
  const result = await saveChallengeAttempt(provider, makeInput())

  assert.equal(result.stars, null)
  assert.equal(result.bestStars, null)
  assert.equal(result.isNewBest, false)
  assert.equal(starsForStoredScore(140), null)
})

test('a failed save rejects and the retry reuses the same attempt id', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ id: uuid(9) })
  provider.saveError = new Error('网络中断')

  await assert.rejects(saveChallengeAttempt(provider, input), /网络中断/)

  provider.saveError = null
  const result = await saveChallengeAttempt(provider, input)

  assert.equal(provider.saveCalls.length, 2)
  assert.equal(provider.saveCalls[0].id, input.id)
  assert.equal(provider.saveCalls[1].id, input.id)
  assert.equal(provider.attempts.filter(attempt => attempt.id === input.id).length, 1)
  assert.equal(result.attempt.id, input.id)
})

test('the same id with identical content is idempotent, different content conflicts', async () => {
  const id = uuid(11)
  const provider = new MemoryProvider({
    attempts: [makeAttempt({ id, levelId: 'level-1', score: 85, pitchPct: 85 })],
  })

  const resubmitted = makeInput({
    id,
    levelId: 'level-1',
    songId: 'song-1',
    score: 85,
    pitchPct: 85,
    completeness: 90,
    rhythmPct: 70,
    avgCents: 12,
    mode: 'follow',
  })
  const same = await saveChallengeAttempt(provider, resubmitted)
  assert.equal(same.attempt.id, id)
  assert.equal(provider.attempts.length, 1)

  const conflicting = { ...resubmitted, pitchPct: 40, completeness: 20 }
  await assert.rejects(
    saveChallengeAttempt(provider, conflicting),
    error => /冲突/.test(error.message),
  )
  assert.equal(provider.attempts.length, 1)
})

test('only the current learner history counts and is visible', async () => {
  const provider = new MemoryProvider({
    attempts: [
      makeAttempt({ userId: OTHER_STUDENT.id, levelId: 'level-1', score: 100 }),
      makeAttempt({ userId: 'student-1', levelId: 'level-1', score: 61 }),
    ],
  })

  const result = await saveChallengeAttempt(provider, makeInput({ score: 80, levelId: 'level-1' }))

  // The other learner's 100 would make this a 3-star baseline; it is invisible.
  assert.equal(result.previousBest, 1)
  assert.equal(result.bestStars, 2)
  assert.equal(result.isNewBest, true)

  provider.setProfile(OTHER_STUDENT)
  const otherView = await provider.listAttempts()
  assert.equal(otherView.length, 1)
  assert.equal(otherView[0].userId, OTHER_STUDENT.id)
})

test('a progress refresh failure keeps the save successful but leaves history unknown', async () => {
  const provider = new MemoryProvider()
  const input = makeInput()
  provider.listAttemptsError = new Error('读取超时')

  const result = await saveChallengeAttempt(provider, input)

  assert.equal(result.attempt.id, input.id)
  assert.equal(provider.attempts.length, 1)
  assert.match(result.progressWarning, /成绩已保存/)
  assert.match(result.progressWarning, /读取超时/)
  // No history means no "this level's best" claim.
  assert.equal(result.previousBest, null)
  assert.equal(result.bestStars, null)
  assert.equal(result.isNewBest, false)
})

test('invalid input never reaches the provider', async () => {
  const provider = new MemoryProvider()
  await assert.rejects(
    saveChallengeAttempt(provider, makeInput({ score: 140 })),
    error => error instanceof AttemptInputError,
  )
  await assert.rejects(
    saveChallengeAttempt(provider, makeInput({ id: 'attempt-input-1' })),
    error => error instanceof AttemptInputError && /UUID/.test(error.message),
  )
  assert.equal(provider.saveCalls.length, 0)
})

test('independent practice is saved but does not claim a challenge best', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ levelId: null, score: 95 })

  const result = await saveChallengeAttempt(provider, input)

  assert.equal(result.appliesToChallenge, false)
  assert.equal(result.isNewBest, false)
  assert.equal(result.stars, 3)
  assert.equal(result.bestStars, 3)
  assert.equal(provider.attempts.length, 1)
})
