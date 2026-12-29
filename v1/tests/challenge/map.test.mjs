import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ChallengeMapView,
  buildChallengeProgress,
} from './.build/apps/web/src/challenge/index.js'
import { LEVELS, STUDENT, makeAttempt } from './support/fixtures.mjs'

const UNLOCKED_PROGRESS = buildChallengeProgress(LEVELS, [
  makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 80 }),
])

function readyData() {
  return {
    state: {
      status: 'ready',
      profile: STUDENT,
      levels: LEVELS,
      attempts: [
        makeAttempt({ levelId: 'level-1', songId: 'song-1', score: 80 }),
      ],
    },
    reload: () => {},
    sessionKey: 'test-session',
  }
}

function renderMap(overrides = {}) {
  return renderToStaticMarkup(
    createElement(ChallengeMapView, {
      data: readyData(),
      onStartPractice: () => {},
      notice: null,
      focusLevelId: null,
      onSelectLevel: () => {},
      ...overrides,
    }),
  )
}

function buttonTag(html, levelId) {
  const match = html.match(new RegExp(`<button[^>]*data-level-id="${levelId}"[^>]*>`))
  assert.ok(match, `missing button for ${levelId}`)
  return match[0]
}

test('renders all 20 levels in four chapters', () => {
  const html = renderMap()

  assert.equal((html.match(/data-level-id="/g) ?? []).length, 20)
  for (const chapter of ['第 1 章', '第 2 章', '第 3 章', '第 4 章']) {
    assert.ok(html.includes(chapter), `missing ${chapter}`)
  }
  assert.ok(html.includes('已解锁 2/20'))
  assert.ok(html.includes('最高星 2/60'))
})

test('locks levels that have not met the previous target', () => {
  const html = renderMap()

  const lockedTag = buttonTag(html, 'level-3')
  assert.match(lockedTag, /disabled=""/)
  assert.ok(html.includes('需第 2 关 1 星'))
  assert.match(html, /第 3 关 欢乐颂，未解锁/)

  const unlockedTag = buttonTag(html, 'level-2')
  assert.ok(!unlockedTag.includes('disabled'))
})

test('shows best stars and a replay action for cleared levels', () => {
  const html = renderMap()

  assert.match(html, /data-level-id="level-1"[\s\S]*?data-stars="2"/)
  assert.ok(html.includes('重练'))
  assert.ok(html.includes('最高 2 星'))
  assert.match(html, /第 1 关 小星星，最高 2 星，可重练/)
})

test('a wired practice module enables unlocked levels but not locked ones', () => {
  const html = renderMap({ onStartPractice: () => {} })
  assert.ok(!buttonTag(html, 'level-2').includes('disabled'))
  assert.match(buttonTag(html, 'level-3'), /disabled=""/)
})

test('without practice wiring the map states the real gap and disables starts', () => {
  const html = renderMap({ onStartPractice: undefined })

  assert.ok(html.includes('练习模块尚未接入，关卡可以查看，但暂时无法开始录唱。'))
  assert.ok(html.includes('待接入'))
  assert.match(buttonTag(html, 'level-2'), /disabled=""/)
  assert.match(buttonTag(html, 'level-3'), /disabled=""/)
})

test('renders a refusal notice as an alert', () => {
  const html = renderMap({
    notice: { kind: 'locked', message: '第 3 关尚未解锁：请先在第 2 关达到 1 星。' },
  })

  assert.match(html, /role="alert"/)
  assert.ok(html.includes('第 3 关尚未解锁'))
})

test('highlights a deep-linked level for the route to act on', () => {
  const html = renderMap({ focusLevelId: 'level-2' })
  assert.match(buttonTag(html, 'level-2'), /data-focused="true"/)
  assert.match(buttonTag(html, 'level-2'), /aria-current="step"/)
})

test('empty provider data renders an empty state instead of fake levels', () => {
  const html = renderMap({
    data: {
      state: { status: 'ready', profile: STUDENT, levels: [], attempts: [] },
      reload: () => {},
      sessionKey: 'test-session',
    },
  })
  assert.ok(html.includes('暂无关卡数据。'))
  assert.equal((html.match(/data-level-id="/g) ?? []).length, 0)
})

test('a save that outlived the settlement view is reported above the map', () => {
  const html = renderMap({
    pendingSave: {
      status: 'failed',
      message: '上一笔成绩保存失败：网络中断',
      onRetry: () => {},
      onDiscard: () => {},
    },
  })

  assert.match(html, /data-pending-save="failed"/)
  assert.ok(html.includes('上一笔成绩保存失败：网络中断'))
  assert.ok(html.includes('重试保存'))
  assert.ok(html.includes('丢弃这笔成绩'))
})

test('a saving pending report shows a status line, not a failure', () => {
  const html = renderMap({
    pendingSave: { status: 'saving', message: '上一笔成绩正在后台保存，完成后会自动刷新关卡进度。' },
  })

  assert.match(html, /data-pending-save="saving"/)
  assert.ok(html.includes('正在后台保存'))
  assert.ok(!html.includes('丢弃这笔成绩'))
})

test('progress used by the map matches the settlement star rule', () => {
  // Same core function on both sides: a normalized 75 is two stars.
  const progress = buildChallengeProgress(LEVELS, [
    makeAttempt({ levelId: 'level-1', score: 75 }),
  ])
  assert.equal(progress.levels[0].stars, 2)
  assert.equal(UNLOCKED_PROGRESS.levels[0].stars, 2)
})
