import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SettlementPanel } from './.build/apps/web/src/challenge/index.js'
import { LEVELS, makeAttempt, makeInput } from './support/fixtures.mjs'

function renderPanel({ state, level = LEVELS[0], input = makeInput(), ...callbacks }) {
  return renderToStaticMarkup(
    createElement(SettlementPanel, {
      input,
      level,
      state,
      ...callbacks,
    }),
  )
}

function savedState(overrides = {}) {
  return {
    kind: 'saved',
    attempt: makeAttempt({ id: makeInput().id, score: 96 }),
    stars: 3,
    previousBest: 2,
    bestStars: 3,
    isNewBest: true,
    appliesToChallenge: true,
    progressWarning: null,
    ...overrides,
  }
}

test('renders score, stars and all sub-scores from the practice report', () => {
  const html = renderPanel({ state: { kind: 'saving' }, input: makeInput({ score: 92.5 }) })

  assert.ok(html.includes('练习结算'))
  assert.ok(html.includes('92.5'))
  assert.ok(html.includes('本次 3 星'))
  assert.ok(html.includes('音准'))
  assert.ok(html.includes('完整度'))
  assert.ok(html.includes('时值'))
  assert.ok(html.includes('平均音分'))
  assert.ok(html.includes('正在保存成绩'))
})

test('renders a retry action for a failed save and explains the stable id', () => {
  const html = renderPanel({
    state: { kind: 'failed', message: '网络中断' },
    onRetry: () => {},
  })

  assert.match(html, /role="alert"/)
  assert.ok(html.includes('保存失败：网络中断'))
  assert.ok(html.includes('重试保存'))
  assert.ok(html.includes('重试会沿用同一次成绩，不会重复计分'))
})

test('an invalid report shows its errors first and offers only a way back', () => {
  const html = renderPanel({
    input: null,
    state: { kind: 'invalid', errors: ['音准必须是 0–100 的百分值', '成绩 id 必须是练习开始时生成的 UUID'] },
    onBack: () => {},
    onRetry: () => {},
    onReplay: () => {},
  })

  assert.match(html, /data-settlement-state="invalid"/)
  assert.ok(html.includes('成绩数据不合法，无法保存。'))
  assert.ok(html.includes('音准必须是 0–100 的百分值'))
  // The error is rendered before the score card, and no score card exists.
  assert.ok(html.indexOf('成绩数据不合法') < html.indexOf('返回关卡地图'))
  assert.ok(!html.includes('本次 3 星'))
  assert.ok(!html.includes('重试保存'))
  assert.ok(!html.includes('重练本关'))
  assert.ok(html.includes('本次没有向数据源写入任何成绩'))
})

test('a stale report cannot be retried or replayed', () => {
  const html = renderPanel({
    input: null,
    state: { kind: 'stale', message: '会话已变更，这笔成绩已作废。' },
    onBack: () => {},
    onRetry: () => {},
  })

  assert.match(html, /data-settlement-state="stale"/)
  assert.ok(html.includes('这笔成绩已作废，不能保存。'))
  assert.ok(html.includes('会话已变更，这笔成绩已作废。'))
  assert.ok(!html.includes('重试保存'))
})

test('a malformed report cannot crash the panel', () => {
  const broken = makeInput()
  delete broken.pitchPct
  broken.avgCents = '12'

  const html = renderPanel({ input: broken, state: { kind: 'saving' } })

  assert.match(html, /data-settlement-state="saving"/)
  assert.ok(html.includes('音准'))
  assert.ok(html.includes('—'))
  assert.ok(!html.includes('undefined'))
  assert.ok(!html.includes('NaN'))
})

test('renders the saved state with best stars and a new record', () => {
  const id = makeInput().id
  const html = renderPanel({
    state: savedState({ attempt: makeAttempt({ id, score: 96 }) }),
    input: makeInput({ id, score: 96 }),
    onBack: () => {},
    onReplay: () => {},
  })

  assert.match(html, /role="status"/)
  assert.ok(html.includes('已保存'))
  assert.ok(html.includes('本关最高 3 星'))
  assert.ok(html.includes('新纪录'))
  assert.ok(html.includes('返回关卡地图'))
  assert.ok(html.includes('重练本关'))
  assert.ok(html.includes(id))
})

test('a saved attempt with unknown history never claims the level best', () => {
  const id = makeInput().id
  const html = renderPanel({
    state: savedState({
      attempt: makeAttempt({ id, score: 96 }),
      previousBest: null,
      bestStars: null,
      isNewBest: false,
      progressWarning: '成绩已保存，但重新读取进度失败：读取超时',
    }),
    input: makeInput({ id, score: 96 }),
    onRefreshProgress: () => {},
  })

  assert.ok(html.includes('已保存'))
  assert.ok(html.includes('本关最高星数暂不可用'))
  assert.ok(!html.includes('本关最高 3 星'))
  assert.ok(html.includes('成绩已保存，但重新读取进度失败：读取超时'))
  assert.ok(html.includes('重新读取进度'))
})

test('a saved attempt whose stored score is unusable shows unknown stars', () => {
  const html = renderPanel({
    state: savedState({ stars: null, bestStars: null, previousBest: null, isNewBest: false }),
  })

  assert.ok(html.includes('已保存'))
  assert.ok(html.includes('本次星数待确认'))
  assert.ok(html.includes('服务端返回的分数不在 0–100 内'))
})

test('labels independent practice and refuses to show challenge progress', () => {
  const html = renderPanel({
    state: savedState({ appliesToChallenge: false, isNewBest: false, previousBest: 0, bestStars: 3 }),
    level: null,
    input: makeInput({ levelId: null }),
  })

  assert.ok(html.includes('独立练习'))
  assert.ok(html.includes('独立练习不计入闯关进度。'))
  assert.ok(!html.includes('本关最高'))
})

test('a refused replay is explained without replacing the saved state', () => {
  const html = renderPanel({
    state: savedState(),
    onReplay: () => {},
    actionNotice: '第 2 关尚未解锁：请先在第 1 关达到 1 星。',
  })

  assert.ok(html.includes('已保存'))
  assert.ok(html.includes('第 2 关尚未解锁'))
})
