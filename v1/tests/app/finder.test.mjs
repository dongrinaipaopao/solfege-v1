import assert from 'node:assert/strict'
import test from 'node:test'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { groupByChapter } from './.build/apps/web/src/theory/chapters.js'
import { buildReport } from './.build/apps/web/src/theory/report.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { indexLessons, lookup } from './.build/apps/web/src/theory/levelIndex.js'

const all = groupByChapter(THEORY_LEVELS).flatMap(g => g.levels)
const reports = buildReport(emptyProgress(), all).levels
const index = indexLessons(reports, [], [])
const codes = (query, kind = 'all') => lookup(index, query, kind).map(r => r.item.level.knowledgePoint.slice(0, 4))

test('关卡查找接受大小写、连字符、全角与多词，编号不会命中其他关的正文', () => {
  assert.equal(codes(' ').length, 40)
  assert.deepEqual(codes('ｄ－０１'), ['D-01'])
  assert.deepEqual(codes('C01'), ['C-01'])
  assert.deepEqual(codes('E 08'), ['E-08'])
  assert.deepEqual(codes('b—5'), ['B-05'])
  assert.equal(codes('C').length, 8)
  assert.deepEqual(codes('节奏 复附点')[0], 'B-05')
  assert.equal(codes('C-00').length, 0)
  assert.deepEqual(codes('＃F'), codes('升F'))
  assert.ok(codes('F♯').length)
  assert.deepEqual(codes('升 F'), codes('F♯'))
  const c4 = lookup(index, 'C4', 'all')
  assert.ok(c4.length > 1, '音名不能被当成单个关卡编号')
  assert.match(c4.find(r => r.code === 'C-04').excerpt, /C4/, '这一关的概念卡举例本身含有 C4')
})

test('同词优先显示标题，正文命中保留上下文，问题和答案不会进入查找内容', () => {
  const first = { ...all[0], concept: { ...all[0].concept, example: '乐队在海角排练。' },
    questions: [{ ...all[0].questions[0], prompt: '只在题目', options: ['只在答案','另一个'], explanation: '只在解析' }] }
  const second = { ...all[1], title: '海角' }
  const items = indexLessons(buildReport(emptyProgress(), [first, second]).levels, [], [])
  const results = lookup(items, '海角', 'all')
  assert.deepEqual(results.map(r => r.item.level.id), [second.id, first.id])
  assert.equal(results[1].excerpt, first.concept.example)
  for (const q of ['只在题目', '只在答案', '只在解析', '[]*?', '__proto__']) assert.deepEqual(lookup(items, q, 'all'), [])
})

test('查找筛选沿用九成掌握线，错题和到期回顾按关而非题数计，导入题保持独立', () => {
  const imported = { ...all[0], id: 'custom-test', title: '合唱班特训' }
  const entries = [...reports.slice(0, 2).map((item, i) => ({
    ...item, mastery: { answered: 100, correct: 89 + i, percent: 89 + i },
  })), { ...reports[0], level: imported }]
  const items = indexLessons(entries,
    [{ levelId: all[0].id }, { levelId: all[0].id }], [{ levelId: all[1].id }])
  for (const filter of ['weak', 'mastered', 'new', 'custom', 'wrong', 'due']) {
    assert.equal(lookup(items, '', filter).length, 1, filter)
  }
  assert.equal(lookup(items, '', 'weak')[0].item.level.id, all[0].id)
  assert.equal(lookup(items, 'A-01', 'custom')[0].item.level.id, imported.id)
  assert.equal(lookup(items, '合唱班', 'new')[0].item.level.id, imported.id)
  assert.equal(lookup(items, '合唱班', 'weak').length, 0)
  assert.equal(codes('', 'score').length, all.filter(l => l.concept.image || l.questions.some(q => q.image)).length)
})
