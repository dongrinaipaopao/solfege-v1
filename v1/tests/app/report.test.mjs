import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount } from '../challenge/support/react.mjs'
import { CHORD_LEVEL, INTERVAL_LEVEL } from './.build/apps/web/src/theory/levels.js'
import { buildReport } from './.build/apps/web/src/theory/report.js'
import { masteryFor, wrongEntries } from './.build/apps/web/src/theory/review.js'
import { exportBackup, importBackup, resetLearningData } from './.build/apps/web/src/theory/backup.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { loadProgress, recordAttempt, recordReview, saveProgress } from './.build/apps/web/src/theory/storage.js'
import { TheoryReportPage } from './.build/apps/web/src/theory/TheoryReport.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

const legacy = {
  levelId: INTERVAL_LEVEL.id, correct: 2, total: 5, maxCombo: 2, stars: 0, points: 6,
  finishedAt: '2026-12-01T10:00:00.000Z',
}

test('专项复习只订正待复习题，按题计入报告，不重复发星和练习点', async () => {
  const level = INTERVAL_LEVEL
  const id = level.questions[0].id
  recordAttempt({ ...legacy, correct: 4, stars: 2,
    answers: level.questions.map((q, i) => ({ questionId: q.id, correct: i !== 0 })) })
  assert.equal(recordReview(level.id, id, false), true)
  assert.equal(wrongEntries(loadProgress()).length, 1)
  assert.equal(recordReview(level.id, id, true), true)
  assert.equal(recordReview(level.id, id, true), false)
  const copy = exportBackup()
  resetLearningData()
  await importBackup(copy, () => {})
  const progress = loadProgress()
  assert.deepEqual(wrongEntries(progress), [])
  assert.equal(progress.bestStars[level.id], 2)
  assert.equal(progress.points, legacy.points)
  assert.deepEqual(masteryFor(progress, level.id), { answered: 7, correct: 5, percent: 71 })
  assert.equal(buildReport(progress, [level]).recent[0].kind, 'review')
})

test('第 51 局保留早期错题与统计，跨备份去重，订正后移出', async () => {
  const play = (n, level, right) => recordAttempt({
    ...legacy, levelId: level.id, correct: right ? 5 : 4, stars: right ? 3 : 2,
    finishedAt: new Date(Date.UTC(2026, 7, n)).toISOString(),
    answers: level.questions.map((q, i) => ({ questionId: q.id, correct: right || i > 0 })),
  })
  play(1, INTERVAL_LEVEL, false)
  const early = exportBackup()
  for (let n = 2; n <= 51; n++) play(n, CHORD_LEVEL, true)
  const check = () => {
    const p = loadProgress()
    assert.equal(p.attempts.length, 50)
    assert.equal(p.points, 306)
    assert.equal(masteryFor(p, INTERVAL_LEVEL.id).percent, 80)
    assert.equal(wrongEntries(p).length, 1)
    const report = buildReport(p, [INTERVAL_LEVEL, CHORD_LEVEL])
    assert.equal(report.answered, 255)
    assert.equal(report.days, 51)
    assert.equal(report.recent.length, 5)
  }
  check()
  const all = exportBackup()
  resetLearningData()
  await importBackup(all, () => {})
  await importBackup(early, () => {})
  await importBackup(all, () => {})
  check()
  play(52, INTERVAL_LEVEL, true)
  assert.equal(wrongEntries(loadProgress()).length, 0)
  assert.equal(masteryFor(loadProgress(), INTERVAL_LEVEL.id).percent, 90)
})

test('学习报告页面：只有旧版结算汇总也展示统计和重练入口', async t => {
  saveProgress({ ...emptyProgress(), attempts: [legacy] })
  const host = await mount(createElement(MemoryRouter, null, createElement(TheoryReportPage)))
  t.after(() => host.unmount())
  assert.doesNotMatch(host.text, /还没有练习记录|去练今日一练/)
  assert.match(host.text, /答题5正确率40%/)
  assert.ok(host.text.includes(`最弱知识点：${INTERVAL_LEVEL.title} · 掌握度 40%`))
  assert.equal(host.link('下一步练').getAttribute('href'), `/theory/${INTERVAL_LEVEL.id}`)
})

test('学习报告：空数组和缺少逐题字段的记录均按题量参与累计和最弱排序', () => {
  const progress = {
    ...emptyProgress(),
    attempts: [
      { ...legacy, answers: [] },
      { ...legacy, levelId: CHORD_LEVEL.id, total: 3 },
      {
        ...legacy, total: 2, stars: 3, finishedAt: '2026-12-02T10:00:00.000Z',
        answers: [{ questionId: 'q1', correct: true }, { questionId: 'q2', correct: true }],
      },
    ],
  }
  const report = buildReport(progress, [INTERVAL_LEVEL, CHORD_LEVEL])
  assert.equal(report.answered, 10)
  assert.equal(report.correct, 6)
  assert.equal(report.accuracy, 60)
  assert.equal(report.weakest?.level.id, INTERVAL_LEVEL.id)
  assert.deepEqual(report.weakest.mastery, { answered: 7, correct: 4, percent: 57 })
  assert.equal(report.levels[1].mastery.percent, 67)
  assert.deepEqual(wrongEntries(progress), [])
})

test('学习报告：旧汇总的答对数超过题数时，正确率和掌握度最多为 100%', () => {
  const progress = { ...emptyProgress(), attempts: [{ ...legacy, correct: 6 }] }
  const report = buildReport(progress, [INTERVAL_LEVEL])
  assert.equal(report.correct, 5)
  assert.equal(report.accuracy, 100)
  assert.deepEqual(report.levels[0].mastery, { answered: 5, correct: 5, percent: 100 })
  assert.equal(report.suggestion, null, '所有现存关卡已掌握')
  assert.equal(buildReport(emptyProgress(), [CHORD_LEVEL]).suggestion, null, '没有作答时保留空状态')

  const formerCustom = { ...emptyProgress(), attempts: [{ ...legacy, levelId: 'custom-removed' }] }
  const afterRemoval = buildReport(formerCustom, [INTERVAL_LEVEL, CHORD_LEVEL])
  assert.equal(afterRemoval.answered, 5, '保留被删除关卡的历史统计')
  assert.equal(afterRemoval.weakest, null, '不建议重练已不存在的关卡')
  assert.equal(afterRemoval.suggestion?.level.id, INTERVAL_LEVEL.id)
})
