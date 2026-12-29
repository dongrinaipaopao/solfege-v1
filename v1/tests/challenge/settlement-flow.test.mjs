// Real React DOM tests for the settlement lifecycle: report switching, retry
// snapshots, leaving while a save is in flight, and invalid input.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement, useEffect } from 'react'
import {
  ChallengePage,
  ChallengeSettlementPage,
  createChallengeSession,
  createSettlementHandoff,
  useSettlementController,
} from './.build/apps/web/src/challenge/index.js'
import { LEVELS, MemoryProvider, STUDENT, makeInput } from './support/fixtures.mjs'
import { mount } from './support/react.mjs'

const SESSION = createChallengeSession('local:student-1', STUDENT.id)

function handoff(input, level = LEVELS[0]) {
  return createSettlementHandoff(SESSION, input, level)
}

function pageProps(overrides = {}) {
  return {
    provider: new MemoryProvider(),
    session: SESSION,
    onStartPractice: () => {},
    ...overrides,
  }
}

test('settles a handed-in report and shows the provider-normalized stars', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ score: 74.999, levelId: 'level-1', songId: 'song-1' })
  const gate = provider.gateFor(input.id)
  const saved = []

  const host = await mount(
    createElement(
      ChallengePage,
      pageProps({ provider, handoff: handoff(input), onAttemptSaved: event => saved.push(event) }),
    ),
  )

  assert.match(host.html, /data-settlement-state="saving"/)
  assert.ok(host.text.includes('正在保存成绩'))

  await host.release(gate)

  assert.match(host.html, /data-settlement-state="saved"/)
  assert.ok(host.text.includes('已保存'))
  // 74.999 is stored as 75 by the provider, so both the settlement and the map
  // must call it two stars.
  assert.ok(host.text.includes('本次 2 星'))
  assert.ok(host.text.includes('本关最高 2 星'))
  assert.equal(saved.length, 1)
  assert.equal(saved[0].attempt.score, 75)
  assert.equal(provider.saveCalls.length, 1)

  await host.unmount()
})

test('a late first report never overwrites the report on screen', async () => {
  const provider = new MemoryProvider()
  const first = makeInput({ id: '11111111-1111-4111-8111-111111111111', score: 65 })
  const second = makeInput({ id: '22222222-2222-4222-8222-222222222222', score: 95 })
  const firstGate = provider.gateFor(first.id)
  const secondGate = provider.gateFor(second.id)
  const saved = []

  const host = await mount(
    createElement(
      ChallengePage,
      pageProps({ provider, handoff: handoff(first), onAttemptSaved: event => saved.push(event) }),
    ),
  )
  assert.ok(host.text.includes('65'))

  await host.rerender(
    createElement(
      ChallengePage,
      pageProps({ provider, handoff: handoff(second), onAttemptSaved: event => saved.push(event) }),
    ),
  )
  assert.ok(host.text.includes('95'))
  assert.equal(host.query('[data-settlement-state]').dataset.attemptId, second.id)

  // The second report finishes first and is the one the learner sees.
  await host.release(secondGate)
  assert.ok(host.text.includes('本次 3 星'))
  assert.ok(host.text.includes('本关最高 3 星'))
  assert.equal(host.query('[data-settlement-state]').dataset.attemptId, second.id)

  // The first report completes afterwards and must not touch the screen.
  await host.release(firstGate)
  assert.ok(host.text.includes('95'))
  assert.ok(host.text.includes('本次 3 星'))
  assert.equal(host.query('[data-settlement-state]').dataset.attemptId, second.id)
  assert.ok(!host.text.includes('本次 1 星'))
  assert.ok(!host.text.includes('保存失败'))

  assert.equal(provider.attempts.length, 2, 'both real saves are kept')
  assert.equal(saved.length, 2, 'the host is told about both saved reports')
  assert.equal(saved[0].token.includes(second.id), true)

  await host.unmount()
})

test('a late failure of a replaced report does not become the current failure', async () => {
  const provider = new MemoryProvider()
  const first = makeInput({ id: '33333333-3333-4333-8333-333333333333', score: 65 })
  const second = makeInput({ id: '44444444-4444-4444-8444-444444444444', score: 95 })
  const firstGate = provider.gateFor(first.id)
  const secondGate = provider.gateFor(second.id)

  const host = await mount(
    createElement(ChallengePage, pageProps({ provider, handoff: handoff(first) })),
  )
  await host.rerender(
    createElement(ChallengePage, pageProps({ provider, handoff: handoff(second) })),
  )

  await host.release(secondGate)
  assert.ok(host.text.includes('已保存'))

  await host.fail(firstGate, new Error('网络中断'))
  assert.ok(host.text.includes('已保存'))
  assert.ok(host.text.includes('95'))
  assert.ok(!host.text.includes('保存失败：网络中断'))

  await host.unmount()
})

test('retry reuses the snapshot taken when the save failed', async () => {
  const provider = new MemoryProvider()
  const id = '55555555-5555-4555-8555-555555555555'
  const original = makeInput({ id, score: 80, levelId: 'level-1', songId: 'song-1' })
  const firstGate = provider.gateFor(id)

  const host = await mount(
    createElement(ChallengePage, pageProps({ provider, handoff: handoff(original) })),
  )
  await host.fail(firstGate, new Error('网络中断'))
  assert.match(host.html, /data-settlement-state="failed"/)

  // The host re-renders with the same attempt id but different metrics; a
  // retry must still send the failing snapshot, not the new numbers.
  const replaced = { ...original, score: 99, pitchPct: 99 }
  await host.rerender(
    createElement(ChallengePage, pageProps({ provider, handoff: handoff(replaced) })),
  )
  assert.equal(provider.saveCalls.length, 1, 'same report id must not auto-save again')

  const retryGate = provider.gateFor(id)
  await host.click('重试保存')
  assert.equal(provider.saveCalls.length, 2)
  assert.equal(provider.saveCalls[1].score, 80)
  assert.equal(provider.saveCalls[1].id, id)

  await host.release(retryGate)
  assert.match(host.html, /data-settlement-state="saved"/)
  assert.equal(provider.attempts.length, 1)

  await host.unmount()
})

test('leaving while saving keeps the save running and refreshes the map', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ score: 92, levelId: 'level-1', songId: 'song-1' })
  const gate = provider.gateFor(input.id)
  const saved = []

  const host = await mount(
    createElement(
      ChallengePage,
      pageProps({ provider, handoff: handoff(input), onAttemptSaved: event => saved.push(event) }),
    ),
  )
  assert.match(host.html, /data-settlement-state="saving"/)

  await host.click('返回关卡地图')

  // Back on the map: the level still shows the pre-save progress, but the
  // in-flight save is visible instead of silently dropped.
  assert.match(host.html, /data-pending-save="saving"/)
  assert.ok(host.text.includes('上一笔成绩正在后台保存'))
  assert.match(host.query('[data-level-id="level-2"]').outerHTML, /disabled=""/)

  await host.release(gate)

  assert.equal(saved.length, 1)
  assert.equal(provider.attempts.length, 1)
  assert.ok(!host.text.includes('正在后台保存'), 'the pending banner clears after the save')
  assert.ok(!host.query('[data-level-id="level-2"]').outerHTML.includes('disabled'))
  assert.ok(host.text.includes('已解锁 2/20'))

  await host.unmount()
})

test('a save that fails after leaving is recoverable from the map', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ id: '66666666-6666-4666-8666-666666666666', score: 92 })
  const firstGate = provider.gateFor(input.id)

  const host = await mount(
    createElement(ChallengePage, pageProps({ provider, handoff: handoff(input) })),
  )
  await host.click('返回关卡地图')
  await host.fail(firstGate, new Error('网络中断'))

  assert.match(host.html, /data-pending-save="failed"/)
  assert.ok(host.text.includes('上一笔成绩保存失败：网络中断'))
  assert.match(host.query('[data-level-id="level-2"]').outerHTML, /disabled=""/)

  const retryGate = provider.gateFor(input.id)
  await host.click('重试保存')
  assert.equal(provider.saveCalls.length, 2)
  assert.equal(provider.saveCalls[1].id, input.id)

  await host.release(retryGate)
  assert.ok(!host.text.includes('上一笔成绩保存失败'))
  assert.ok(!host.query('[data-level-id="level-2"]').outerHTML.includes('disabled'))

  await host.unmount()
})

test('a discarded pending report is dropped without another save', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ id: '77777777-7777-4777-8777-777777777777' })
  const gate = provider.gateFor(input.id)

  const host = await mount(
    createElement(ChallengePage, pageProps({ provider, handoff: handoff(input) })),
  )
  await host.click('返回关卡地图')
  await host.fail(gate, new Error('网络中断'))
  await host.click('丢弃这笔成绩')

  assert.ok(!host.text.includes('上一笔成绩保存失败'))
  assert.equal(provider.saveCalls.length, 1)

  await host.unmount()
})

test('discarding a newer pending report keeps older settlements hidden', async () => {
  const provider = new MemoryProvider()
  const first = makeInput({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', score: 95 })
  const firstGate = provider.gateFor(first.id)
  const second = makeInput({ id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', score: 70 })
  const secondGate = provider.gateFor(second.id)

  const host = await mount(
    createElement(ChallengePage, pageProps({ provider, handoff: handoff(first) })),
  )
  await host.release(firstGate)
  await host.click('返回关卡地图')
  assert.ok(host.query('[data-level-id="level-1"]'))

  await host.rerender(
    createElement(ChallengePage, pageProps({ provider, handoff: handoff(second) })),
  )
  await host.click('返回关卡地图')
  await host.fail(secondGate, new Error('网络中断'))
  await host.click('丢弃这笔成绩')

  // The earlier, already dismissed settlement must not come back.
  assert.ok(host.query('[data-level-id="level-1"]'))
  assert.ok(!host.text.includes('练习结算'))
  assert.ok(!host.text.includes(first.id))

  await host.unmount()
})

test('a report that does not match its level never reaches the provider', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ levelId: 'level-2', songId: 'song-2' })
  const saved = []

  const host = await mount(
    createElement(
      ChallengePage,
      pageProps({
        provider,
        handoff: {
          sessionKey: SESSION.key,
          learnerId: SESSION.learnerId,
          input,
          level: LEVELS[0],
        },
        onAttemptSaved: event => saved.push(event),
      }),
    ),
  )

  assert.match(host.html, /data-settlement-state="invalid"/)
  assert.ok(host.text.includes('成绩数据不合法'))
  assert.ok(host.text.includes('与当前关卡'))
  assert.ok(!host.text.includes('正在保存成绩'))
  assert.equal(provider.saveCalls.length, 0)

  await host.click('返回关卡地图')
  assert.match(host.html, /data-level-id="level-1"/)
  assert.equal(saved.length, 0)

  await host.unmount()
})

test('a report with a missing metric is rejected at the handoff boundary', async () => {
  const provider = new MemoryProvider()
  const broken = makeInput()
  delete broken.pitchPct
  const rejected = []

  const host = await mount(
    createElement(
      ChallengePage,
      pageProps({
        provider,
        handoff: {
          sessionKey: SESSION.key,
          learnerId: SESSION.learnerId,
          input: broken,
          level: LEVELS[0],
        },
        onHandoffRejected: rejection => rejected.push(rejection),
      }),
    ),
  )

  assert.match(host.html, /data-level-id="level-1"/, 'the map is shown, not a broken settlement')
  assert.ok(host.text.includes('无法解析练习成绩'))
  assert.match(host.html, /role="alert"/)
  assert.equal(provider.saveCalls.length, 0)
  assert.equal(rejected.length, 1)
  assert.equal(rejected[0].reason, 'invalid-handoff')

  await host.unmount()
})

test('a standalone settlement page refuses a malformed report without saving', async () => {
  const provider = new MemoryProvider()
  const broken = makeInput()
  delete broken.pitchPct
  broken.avgCents = '12'

  const host = await mount(
    createElement(ChallengeSettlementPage, {
      provider,
      session: SESSION,
      input: broken,
      level: LEVELS[0],
      onBack: () => {},
    }),
  )

  assert.match(host.html, /data-settlement-state="invalid"/)
  assert.ok(host.text.includes('音准必须是 0–100 的百分值'))
  assert.ok(!host.text.includes('undefined'))
  assert.equal(provider.saveCalls.length, 0)

  await host.unmount()
})

// A host that replays its effect (React StrictMode double-invoke, or a route
// remount) must not save the same report twice.
function BeginProbe({ provider, session, input, level }) {
  const controller = useSettlementController({ provider, session })
  useEffect(() => {
    controller.begin(input, level)
    controller.begin(input, level)
  }, [controller.begin, input, level])
  return createElement('p', null, `entries:${controller.entries.length}`)
}

test('beginning the same report twice keeps one entry and one save', async () => {
  const provider = new MemoryProvider()
  const input = makeInput({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' })
  const gate = provider.gateFor(input.id)

  const host = await mount(
    createElement(BeginProbe, {
      provider,
      session: SESSION,
      input,
      level: LEVELS[0],
    }),
  )

  assert.equal(host.text, 'entries:1')
  assert.equal(provider.saveCalls.length, 1)

  await host.release(gate)
  assert.equal(provider.attempts.length, 1)

  await host.unmount()
})
