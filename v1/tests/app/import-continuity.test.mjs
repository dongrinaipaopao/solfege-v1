import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as csv from './.build/apps/web/src/theory/import.js'
import { prepareImport, commitImport } from './.build/apps/web/src/theory/importPlan.js'
import * as custom from './.build/apps/web/src/theory/customLevels.js'
import * as backup from './.build/apps/web/src/theory/backup.js'
import { allLevels } from './.build/apps/web/src/theory/levels.js'
import { loadProgress, recordAttempt } from './.build/apps/web/src/theory/storage.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
const key = custom.CUSTOM_LEVELS_KEY
const header = 'level_id,level_title,prompt,option_a,option_b,answer,explanation'
const [first] = csv.previewImport(csv.CSV_TEMPLATE).levels
const replacement = { ...first, questions: first.questions.slice(1) }
const attempt = {
  levelId: first.id, total: 2, correct: 1, maxCombo: 1, points: 2, stars: 0,
  finishedAt: '2026-12-27T02:00:00.000Z', answers: first.questions.map((q, i) => ({ questionId: q.id, correct: i === 1 })),
}
test.beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

test('带引号的换行、空行和回车保持原始行号，重复表头和未配对引号给出明确提示', () => {
  const ok = csv.previewImport(header + '\r\n\r\nx,音程,"题干\n换行",a,b,A,"提示，""举例"""\r\n')
  assert.equal(ok.questionCount, 1)
  assert.deepEqual(ok.errors, [])
  assert.equal(ok.levels[0].questions[0].explanation, '提示，"举例"')
  assert.equal(csv.previewImport(header + '\n\nx,音程,"上\n下",a,b,A,\nx,音程,题干,a,b,Z,').errors[0].row, 5)
  assert.equal(csv.previewImport(header + '\rx,音程,题干,a,b,A,').questionCount, 1)
  assert.match(csv.previewImport(header + ',ANSWER\nx,L,Q,a,b,A,,B').errors[0].message, /重复/)
  assert.match(csv.previewImport(header + '\nx,L,Q,a,b,A,"未结束').errors[0].message, /引号/)
  assert.match(csv.previewImport(header).errors[0].message, /题目/)
})

test('坏数据、空关卡、重复关卡和越界答案不让首页或错题本崩溃，读取不需要写权限', t => {
  localStorage.setItem(key, JSON.stringify([
    { id: 'custom-bad', title: '坏记录', questions: [] }, { ...first, id: 'theory-chord-01' },
    { ...first, id: 'custom-bad2', questions: [{ ...first.questions[0], answer: 4 }] }, first, first,
  ]))
  t.mock.method(window.Storage.prototype, 'setItem', () => { throw Error('quota') })
  assert.deepEqual(custom.loadCustomLevels(), [first])
  assert.equal(allLevels().length, 41)
})

test('保存与删除失败保留原题库；另一页修改后不覆盖，撤销不挤掉后来导入的题', () => {
  const plan = prepareImport([first], loadProgress())
  assert.equal(plan.items[0].action, 'add')
  commitImport(plan, loadProgress())
  const remove = custom.removeCustomLevel(first.id, first)
  assert.deepEqual(remove, [])
  const updated = { ...first, title: '另一个页面的新版' }
  custom.saveCustomLevels([updated])
  assert.throws(() => custom.restoreCustomLevel(first), /已有|更新|变化/)
  assert.throws(() => custom.removeCustomLevel(first.id, first), /更新|变化/)
  assert.throws(() => commitImport(plan, loadProgress()), /重新校验/)
  assert.deepEqual(custom.loadCustomLevels(), [updated])
})

test('不让同编号换题破坏历史备份，冲突另存会避开历史编号和同批编号', async () => {
  custom.saveCustomLevels([first])
  const stale = prepareImport([replacement], loadProgress())
  assert.equal(stale.items[0].action, 'update')
  recordAttempt(attempt)
  assert.throws(() => commitImport(stale, loadProgress()), /重新校验/)
  const other = { ...first, id: first.id + '-2' }
  const plan = prepareImport([replacement, other], loadProgress())
  assert.equal(plan.items[0].action, 'copy')
  assert.equal(plan.items[0].level.id, first.id + '-3')
  commitImport(plan, loadProgress())
  assert.equal(custom.loadCustomLevels().length, 3)
  assert.deepEqual(custom.loadCustomLevels()[0], first)
  const copy = backup.exportBackup()
  backup.resetLearningData()
  await backup.importBackup(copy, () => {})
  assert.equal(loadProgress().attempts.length, 1)
  assert.equal(prepareImport([replacement], loadProgress()).items[0].action, 'same')
  const edit = structuredClone(first)
  edit.questions[0].explanation = '只改解析'
  assert.equal(prepareImport([edit], loadProgress()).items[0].action, 'update')
  const graded = structuredClone(first)
  graded.questions[0].answer = 1
  assert.equal(prepareImport([graded], loadProgress()).items[0].action, 'copy')
})

test('题库在作答过程中被替换或删除，旧卷不能写给新题', () => {
  custom.saveCustomLevels([replacement])
  assert.equal(recordAttempt(attempt, first).saved, false)
  custom.saveCustomLevels([])
  assert.equal(recordAttempt(attempt, first).saved, false)
  assert.deepEqual(loadProgress().attempts, [])
})

test('已删关卡的历史不与同号不同题的备份混合，合并失败保持原存档', async () => {
  recordAttempt(attempt)
  const before = localStorage.getItem('solfege.theory.v1')
  const incoming = JSON.parse(backup.exportBackup())
  incoming.progress.attempts = []
  incoming.customLevels = [replacement]
  await assert.rejects(backup.importBackup(JSON.stringify(incoming), () => {}), /作答题号|关卡编号/)
  assert.equal(localStorage.getItem('solfege.theory.v1'), before)
  assert.equal(localStorage.getItem(key), null)
})
