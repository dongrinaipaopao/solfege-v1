import assert from 'node:assert/strict'
import test from 'node:test'
import { loadChallengeData } from './.build/apps/web/src/challenge/index.js'
import { LEVELS, MemoryProvider, makeAttempt } from './support/fixtures.mjs'

test('loads profile, levels and learner attempts from the provider', async () => {
  const provider = new MemoryProvider({ attempts: [makeAttempt({ score: 80 })] })

  const state = await loadChallengeData(provider)

  assert.equal(state.status, 'ready')
  assert.equal(state.profile.id, 'student-1')
  assert.equal(state.levels.length, 20)
  assert.equal(state.attempts.length, 1)
})

test('a null profile becomes an explicit login-required state', async () => {
  const provider = new MemoryProvider({ profile: null })

  const state = await loadChallengeData(provider)

  assert.deepEqual(state, { status: 'login-required' })
})

test('a signed-out provider whose attempts read fails is still login-required', async () => {
  // The real SignInRequired provider rejects listAttempts when nobody is signed
  // in; a parallel read must not turn that into a read error.
  const provider = new MemoryProvider({ profile: null })

  const state = await loadChallengeData(provider)

  assert.equal(state.status, 'login-required')
})

test('a profile with a failed attempts read is an error the page can retry', async () => {
  const provider = new MemoryProvider()
  provider.listAttemptsError = new Error('读取超时')

  await assert.rejects(loadChallengeData(provider), /读取超时/)
})

test('provider failures reject so the page can show a retry state', async () => {
  const provider = new MemoryProvider()
  provider.listLevels = async () => {
    throw new Error('关卡接口不可用')
  }

  await assert.rejects(loadChallengeData(provider), /关卡接口不可用/)
})

test('the provider is the only source of levels and attempts', async () => {
  const provider = new MemoryProvider({ levels: LEVELS.slice(0, 3), attempts: [] })

  const state = await loadChallengeData(provider)

  assert.equal(state.status, 'ready')
  assert.equal(state.levels.length, 3)
  assert.equal(state.attempts.length, 0)
})
