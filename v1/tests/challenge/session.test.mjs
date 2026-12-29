// Session binding: signing out, switching account or switching data source must
// invalidate the old map read, the old settlement and the old handoff, and the
// replay entry must re-check the unlock guard in the current session.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import {
  ChallengeMapPage,
  ChallengePage,
  createChallengeSession,
  createSettlementHandoff,
  isAttemptId,
} from './.build/apps/web/src/challenge/index.js'
import {
  LEVELS,
  MemoryProvider,
  OTHER_STUDENT,
  STUDENT,
  deferred,
  makeAttempt,
  makeInput,
} from './support/fixtures.mjs'
import { mount } from './support/react.mjs'

const SESSION_A = createChallengeSession('local:student-1#1', STUDENT.id)
const SESSION_B = createChallengeSession('cloud:student-2#1', OTHER_STUDENT.id)

function handoff(session, input, level = LEVELS[0]) {
  return createSettlementHandoff(session, input, level)
}

test('a session change immediately replaces the previous learner', async () => {
  const providerA = new MemoryProvider()
  const providerB = new MemoryProvider({ profile: OTHER_STUDENT })

  const host = await mount(
    createElement(ChallengePage, {
      provider: providerA,
      session: SESSION_A,
      onStartPractice: () => {},
    }),
  )
  assert.ok(host.text.includes('测试学生'))

  await host.rerender(
    createElement(ChallengePage, {
      provider: providerB,
      session: SESSION_B,
      onStartPractice: () => {},
    }),
  )

  assert.ok(host.text.includes('另一位学生'))
  assert.ok(!host.text.includes('测试学生'))
  assert.equal(host.queryAll('[data-level-id]').length, 20)

  await host.unmount()
})

test('while the new session is still loading, the old learner is not shown', async () => {
  const providerA = new MemoryProvider()
  const providerB = new MemoryProvider({
    profile: OTHER_STUDENT,
    levels: LEVELS.slice(0, 3),
  })
  const readGate = deferred()
  providerB.listLevels = async () => {
    await readGate.promise
    return LEVELS.slice(0, 3).map(level => ({ ...level }))
  }

  const host = await mount(
    createElement(ChallengePage, {
      provider: providerA,
      session: SESSION_A,
      onStartPractice: () => {},
    }),
  )
  assert.ok(host.text.includes('测试学生'))

  await host.rerender(
    createElement(ChallengePage, {
      provider: providerB,
      session: SESSION_B,
      onStartPractice: () => {},
    }),
  )

  // The new session has not answered yet: the previous learner must be gone.
  assert.ok(host.text.includes('正在读取闯关进度'))
  assert.ok(!host.text.includes('测试学生'))
  assert.equal(host.queryAll('[data-level-id]').length, 0)

  await host.release(readGate)
  assert.ok(host.text.includes('另一位学生'))
  assert.ok(host.text.includes('已解锁 1/3'))

  await host.unmount()
})

test('a late read from the previous session cannot overwrite the new one', async () => {
  const staleGate = deferred()
  const staleProvider = new MemoryProvider()
  staleProvider.listLevels = async () => {
    await staleGate.promise
    return LEVELS.map(level => ({ ...level }))
  }
  const currentProvider = new MemoryProvider({
    profile: OTHER_STUDENT,
    levels: LEVELS.slice(0, 3),
  })

  const host = await mount(
    createElement(ChallengePage, {
      provider: staleProvider,
      session: SESSION_A,
      onStartPractice: () => {},
    }),
  )
  assert.ok(host.text.includes('正在读取闯关进度'))

  await host.rerender(
    createElement(ChallengePage, {
      provider: currentProvider,
      session: SESSION_B,
      onStartPractice: () => {},
    }),
  )
  assert.ok(host.text.includes('另一位学生'))
  assert.ok(host.text.includes('已解锁 1/3'))

  staleGate.resolve()
  await host.release(staleGate)
  // The old session's 20 levels must not come back.
  assert.ok(host.text.includes('已解锁 1/3'))
  assert.ok(host.text.includes('另一位学生'))
  assert.ok(!host.text.includes('测试学生'))

  await host.unmount()
})

test('signing out on the same provider shows the login state, not the old map', async () => {
  const provider = new MemoryProvider()
  const signedOut = createChallengeSession('signed-out#2', null)

  const host = await mount(
    createElement(ChallengePage, {
      provider,
      session: SESSION_A,
      onStartPractice: () => {},
    }),
  )
  assert.ok(host.text.includes('测试学生'))

  // The host signs out but keeps the same provider instance alive.
  provider.setProfile(null)
  await host.rerender(
    createElement(ChallengePage, {
      provider,
      session: signedOut,
      onStartPractice: () => {},
    }),
  )

  assert.ok(host.text.includes('请先登录或进入演示身份'))
  assert.ok(!host.text.includes('测试学生'))
  assert.equal(host.queryAll('[data-level-id]').length, 0)

  await host.unmount()
})

test('an in-flight save from an old session is not counted for the new learner', async () => {
  const providerA = new MemoryProvider()
  const providerB = new MemoryProvider({ profile: OTHER_STUDENT })
  const input = makeInput({ id: '88888888-8888-4888-8888-888888888888', score: 95 })
  const gate = providerA.gateFor(input.id)
  const saved = []
  const rejected = []

  const host = await mount(
    createElement(ChallengePage, {
      provider: providerA,
      session: SESSION_A,
      onStartPractice: () => {},
      handoff: handoff(SESSION_A, input),
      onAttemptSaved: event => saved.push(event),
      onHandoffRejected: rejection => rejected.push(rejection),
    }),
  )
  assert.match(host.html, /data-settlement-state="saving"/)

  await host.rerender(
    createElement(ChallengePage, {
      provider: providerB,
      session: SESSION_B,
      onStartPractice: () => {},
      // The host still holds the old navigation state: it must be rejected.
      handoff: handoff(SESSION_A, input),
      onAttemptSaved: event => saved.push(event),
      onHandoffRejected: rejection => rejected.push(rejection),
    }),
  )

  await host.release(gate)

  assert.equal(saved.length, 0, 'a save finishing after the switch must not notify the new session')
  assert.equal(providerB.saveCalls.length, 0, 'the old report is never sent to the new session')
  assert.equal(providerB.attempts.length, 0)
  // The write that was already in flight landed in the old learner's storage.
  assert.equal(providerA.attempts.length, 1)
  assert.ok(rejected.some(rejection => rejection.reason === 'session-mismatch'))
  assert.ok(host.text.includes('另一位学生'))
  assert.ok(!host.text.includes('88888888-8888-4888-8888-888888888888'))

  await host.unmount()
})

test('a learner mismatch is rejected even when the session key matches', async () => {
  const provider = new MemoryProvider()
  const input = makeInput()
  const rejected = []

  const host = await mount(
    createElement(ChallengePage, {
      provider,
      session: SESSION_A,
      onStartPractice: () => {},
      handoff: {
        sessionKey: SESSION_A.key,
        learnerId: OTHER_STUDENT.id,
        input,
        level: LEVELS[0],
      },
      onHandoffRejected: rejection => rejected.push(rejection),
    }),
  )

  assert.equal(provider.saveCalls.length, 0)
  assert.equal(rejected.length, 1)
  assert.equal(rejected[0].reason, 'learner-mismatch')
  assert.ok(host.text.includes('登录身份已变更'))

  await host.unmount()
})

test('a successful settlement consumes the handoff so a reload cannot resettle it', async () => {
  const provider = new MemoryProvider()
  const input = makeInput()
  const gate = provider.gateFor(input.id)
  let consumed = 0

  const host = await mount(
    createElement(ChallengePage, {
      provider,
      session: SESSION_A,
      onStartPractice: () => {},
      handoff: handoff(SESSION_A, input),
      onHandoffConsumed: () => {
        consumed += 1
      },
    }),
  )
  await host.release(gate)

  assert.equal(consumed, 1)
  assert.equal(provider.saveCalls.length, 1)

  await host.unmount()
})

test('replay re-checks the unlock guard and hands over a fresh attempt id', async () => {
  const provider = new MemoryProvider({
    attempts: [makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 90 })],
  })
  const input = makeInput({ levelId: 'level-2', songId: 'song-2', score: 95 })
  const gate = provider.gateFor(input.id)
  const replay = []

  const host = await mount(
    createElement(ChallengePage, {
      provider,
      session: SESSION_A,
      onStartPractice: () => {},
      handoff: handoff(SESSION_A, input, LEVELS[1]),
      onReplay: selection => replay.push(selection),
    }),
  )
  await host.release(gate)

  await host.click('重练本关')

  assert.equal(replay.length, 1)
  assert.equal(replay[0].level.id, 'level-2')
  assert.equal(replay[0].songId, 'song-2')
  assert.equal(replay[0].mode, 'follow')
  assert.equal(isAttemptId(replay[0].attemptId), true)
  assert.notEqual(replay[0].attemptId, input.id)

  await host.unmount()
})

test('replay is refused for a level that is locked in the current session', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ levelId: 'level-3', songId: 'song-3', score: 95 })
  const gate = provider.gateFor(input.id)
  const replay = []

  const host = await mount(
    createElement(ChallengePage, {
      provider,
      session: SESSION_A,
      onStartPractice: () => {},
      handoff: handoff(SESSION_A, input, LEVELS[2]),
      onReplay: selection => replay.push(selection),
    }),
  )
  await host.release(gate)

  await host.click('重练本关')

  assert.equal(replay.length, 0)
  assert.ok(host.text.includes('尚未解锁'))
  assert.ok(host.text.includes('已保存'), 'the saved result stays visible')

  await host.unmount()
})

test('replay is not offered for independent practice', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ levelId: null, score: 95 })
  const gate = provider.gateFor(input.id)

  const host = await mount(
    createElement(ChallengePage, {
      provider,
      session: SESSION_A,
      onStartPractice: () => {},
      handoff: handoff(SESSION_A, input, null),
      onReplay: () => {
        throw new Error('independent practice must not replay a level')
      },
    }),
  )
  await host.release(gate)

  assert.equal(host.button('返回关卡地图') instanceof Object, true)
  assert.equal(host.text.includes('重练本关'), false)

  await host.unmount()
})

test('a deep link to a locked level is refused by the map guard', async () => {
  const provider = new MemoryProvider()

  const host = await mount(
    createElement(ChallengeMapPage, {
      provider,
      session: SESSION_A,
      onStartPractice: () => {},
      focusLevelId: 'level-4',
    }),
  )

  assert.match(host.html, /role="alert"/)
  assert.ok(host.text.includes('第 4 关尚未解锁'))

  await host.unmount()
})
