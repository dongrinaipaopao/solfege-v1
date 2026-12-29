// Composition tests with real effects: the settlement replaces the map while a
// report is being settled, invalid handoffs are refused before any save, and the
// map is reachable again afterwards.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import {
  ChallengePage,
  createChallengeSession,
  createSettlementHandoff,
} from './.build/apps/web/src/challenge/index.js'
import { LEVELS, MemoryProvider, STUDENT, deferred, makeInput } from './support/fixtures.mjs'
import { mount } from './support/react.mjs'

const SESSION = createChallengeSession('local:student-1#1', STUDENT.id)

function props(overrides = {}) {
  return {
    provider: new MemoryProvider(),
    session: SESSION,
    onStartPractice: () => {},
    ...overrides,
  }
}

test('the map page shows a loading state before provider data arrives', async () => {
  const provider = new MemoryProvider()
  const readGate = deferred()

  // Hold the level read so the loading branch is observable.
  provider.listLevels = async () => {
    await readGate.promise
    return LEVELS.map(level => ({ ...level }))
  }

  const host = await mount(createElement(ChallengePage, props({ provider })))

  assert.ok(host.text.includes('关卡地图'))
  assert.ok(host.text.includes('正在读取闯关进度'))

  await host.unmount()
})

test('the composed page settles a practice report instead of showing the map', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ id: '99999999-9999-4999-8999-999999999999' })
  const gate = provider.gateFor(input.id)

  const host = await mount(
    createElement(
      ChallengePage,
      props({ provider, handoff: createSettlementHandoff(SESSION, input, LEVELS[0]) }),
    ),
  )

  assert.match(host.html, /data-settlement-state="saving"/)
  assert.ok(host.text.includes('第 1 关 · 小星星'))
  assert.equal(host.queryAll('[data-level-id]').length, 0)

  await host.release(gate)
  assert.match(host.html, /data-settlement-state="saved"/)

  await host.unmount()
})

test('back from the settlement returns to the map without resettling', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })
  const gate = provider.gateFor(input.id)
  const settled = []
  const handoff = createSettlementHandoff(SESSION, input, LEVELS[0])

  const host = await mount(
    createElement(
      ChallengePage,
      props({
        provider,
        handoff,
        onAttemptSaved: event => settled.push(event),
      }),
    ),
  )
  await host.release(gate)
  await host.click('返回关卡地图')

  assert.equal(host.queryAll('[data-level-id]').length, 20)
  assert.equal(settled.length, 1)

  // Re-rendering with the same (stale) handoff object must not settle it again.
  await host.rerender(
    createElement(
      ChallengePage,
      props({ provider, handoff, onAttemptSaved: event => settled.push(event) }),
    ),
  )
  assert.equal(provider.saveCalls.length, 1)
  assert.equal(settled.length, 1)

  await host.unmount()
})
