import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { buildReport } from './.build/apps/web/src/theory/report.js'
import { reviewPlan } from './.build/apps/web/src/theory/review.js'
import { pickDaily } from './.build/apps/web/src/theory/daily.js'
import { worksheetItems } from './.build/apps/web/src/theory/worksheet.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { readEditableLevels, saveCustomLevels } from './.build/apps/web/src/theory/customLevels.js'
import * as imports from './.build/apps/web/src/theory/importPlan.js'
import { parseBackup, exportBackup } from './.build/apps/web/src/theory/backup.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
const [a, b] = THEORY_LEVELS
const old = { ...a, id: 'custom-x', title: '看谱听音', concept: { ...a.concept, image: 'old.svg' },
  questions: [{ ...a.questions[0], image: 'old.svg' }, a.questions[1]] }
const at = new Date(2026, 11, 29)
const later = new Date(2026, 11, 31)
const attempt = (subject, correct) => ({
  levelId: subject.id, total: 2, maxCombo: 0, stars: 0, points: 0, correct,
  answers: subject.questions.slice(0, 2).map((q, i) => ({ questionId: q.id, correct: i < correct })),
  finishedAt: at.toISOString(),
})
const progress = { ...emptyProgress(), attempts: [attempt(old, 0), attempt(a, 1)] }
const choices = new Map([[-1, 'chord-minor.svg'], [0, 'interval-third.svg']])
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  saveCustomLevels([old])
})

test('失效题保留原记录。错题、回顾与打印按题暂缓，整关推荐绕开缺图课', () => {
  const levels = [a, b, old]
  const report = buildReport(progress, levels)
  assert.equal(report.weakest.level, old)
  assert.equal(report.answered, 4)
  assert.equal(report.suggestion.level, a)
  assert.equal(pickDaily(levels, progress), a)
  const unavailable = reviewPlan(progress, later, levels)
  assert.equal(unavailable.paused.length, 1)
  assert.equal(unavailable.mistakes.length, 2)
  assert.equal(worksheetItems(progress, later, levels).length, 2)
  const corrected = { ...progress, attempts: [...progress.attempts, attempt(old, 2)] }
  const pending = reviewPlan(corrected, later, levels)
  assert.equal(pending.paused.length, 1)
  assert.equal(pending.due.length, 1)
  assert.equal(pending.due[0].question.id, old.questions[1].id)
  const other = buildReport({ ...progress, attempts: [attempt(a, 2), attempt(old, 0)] }, levels)
  assert.equal(other.suggestion.level, b)
  const complete = buildReport({ ...progress, attempts: [attempt(a, 2)] }, [a, old])
  assert.equal(complete.suggestion, null)
  assert.equal(complete.needsScores, true)
})

test('缺图按位置逐张处理，原题和已有副本均不覆盖，另存可复用和备份', () => {
  assert.throws(() => imports.prepareRepair(old, new Map(), progress), /谱例/)
  assert.throws(() => imports.prepareRepair(old, new Map([...choices, [0, '../icon.svg']]), progress), /谱例/)
  const preview = imports.prepareRepair(old, choices, emptyProgress())
  assert.equal(preview.items[0].action, 'copy')
  assert.deepEqual(readEditableLevels(), [old])
  const [original, copy] = imports.commitImport(preview, emptyProgress())
  assert.deepEqual(original, old)
  assert.equal(copy.id, 'custom-x-2')
  assert.equal(copy.concept.image, choices.get(-1))
  assert.deepEqual(copy.questions, [{ ...old.questions[0], image: choices.get(0) }, old.questions[1]])
  assert.equal(imports.prepareRepair(old, choices, progress).items[0].action, 'same')
  const alternative = imports.prepareRepair(old, new Map([...choices, [0, 'interval-sixth.svg']]), progress)
  assert.equal(alternative.items[0].level.id, 'custom-x-3')
  assert.deepEqual(parseBackup(exportBackup()).customLevels, [old, copy])
})

test('另页改题、删除、占用编号或新增历史时拒绝沿用旧的修订预览', () => {
  const preview = imports.prepareRepair(old, choices, progress)
  for (const list of [[], [{ ...old, title: '已更名' }], [old, { ...b, id: 'custom-x-2' }]]) {
    saveCustomLevels(list)
    assert.throws(() => imports.commitImport(preview, progress), /变化/)
    assert.deepEqual(readEditableLevels(), list)
    if (list.length <= 1) assert.throws(() => imports.prepareRepair(old, choices, progress), /变化/)
  }
  saveCustomLevels([old])
  assert.throws(() => imports.commitImport(preview, { ...progress, bestStars: { 'custom-x-2': 1 } }), /变化/)
  assert.deepEqual(readEditableLevels(), [old])
})
