import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount } from './support/scoreDom.mjs'
import { App } from './.build/apps/web/src/App.js'
import { exportBackup, importBackup, lastMockReview, parseBackup } from './.build/apps/web/src/theory/backup.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { LEVEL_DRAFT_KEY } from './.build/apps/web/src/theory/levelDraft.js'
import {
  gradeMock, lastMockScore, loadMockDraft, mockEntry, MOCK_RESULT_KEY, MOCK_TOTAL, saveMockDraft, saveMockResult,
} from './.build/apps/web/src/theory/mock.js'
import {
  mockChapters, mockMistakes, mockPaperItems, otherQuestions, roundSummary, studyRound,
} from './.build/apps/web/src/theory/mockStudy.js'
import { THEORY_STORAGE_KEY } from './.build/apps/web/src/theory/storage.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function fixture(wrong = ['A-01', 'C-01', 'D-01', 'D-03']) {
  const paper = THEORY_LEVELS.map(level => ({ levelId: level.id, question: level.questions[0] })).reverse()
  const answers = paper.map(({ question: q }, i) => {
    const code = THEORY_LEVELS[paper.length - 1 - i].knowledgePoint.slice(0, 4)
    return wrong.includes(code) ? (q.answer + 1) % q.options.length : q.answer
  })
  return { paper, answers, result: gradeMock(paper, answers) }
}
async function open(t) {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/theory/mock'] }, createElement(App)))
  t.after(() => host.unmount())
  return host
}

test('按原卷题序保留选择，筛选一章后原题号、选项和练习单仍一一对应', () => {
  const { paper, answers, result } = fixture()
  assert.deepEqual(mockChapters(result).map(c => [c.id, c.correct, c.total]), [
    ['notation', 7, 8], ['rhythm', 8, 8], ['interval', 7, 8], ['chord', 6, 8], ['mode', 8, 8],
  ])
  const items = mockMistakes(result, 'chord')
  assert.deepEqual(items.map(item => item.level.index), [3, 1])
  for (const { mark, question } of items) {
    assert.equal(paper[mark.no - 1].question, question)
    assert.equal(mark.choice, answers[mark.no - 1])
  }
  const sheet = mockPaperItems(items)
  assert.ok(sheet.every(item => item.kind === 'mock' && item.chapter === 'chord'))
  assert.deepEqual(sheet.map(i => i.reference), items.map(i => '原卷第 ' + i.mark.no + ' 题'))
  assert.equal(new Set(sheet.map(i => i.key)).size, 2)
  assert.deepEqual(mockMistakes(result, 'rhythm'), [])
})

test('旧卷以实际抽题数为分母，同一知识点的两道错题换成一道不同的题', () => {
  const level = THEORY_LEVELS[0]
  const paper = level.questions.slice(0, 2).map(question => ({ question, levelId: level.id }))
  const result = gradeMock(paper, paper.map(({ question }) => (question.answer + 1) % question.options.length))
  assert.deepEqual(mockChapters(result).map(c => [c.correct, c.total]), [[0, 2]])
  const items = mockMistakes(result)
  for (const value of [0, .999]) {
    const fresh = otherQuestions(items, () => value)
    assert.equal(fresh.length, 1)
    assert.equal(fresh[0].level, level)
    assert.ok(!items.some(item => item.question === fresh[0].question))
    assert.equal(fresh[0].mark, undefined)
  }
})

test('错题再练分清跳过与答错，下一轮只练未答对的题，不修改原卷', () => {
  const { result } = fixture()
  const before = structuredClone(result)
  const items = mockMistakes(result)
  const round = studyRound(items)
  round.answers = [null, items[1].question.answer, items[2].mark.choice, items[3].question.answer]
  const { remaining, ...counts } = roundSummary(round)
  assert.deepEqual(counts, { skipped: 1, correct: 2, wrong: 1 })
  assert.deepEqual(remaining, [items[0], items[2]])
  const next = studyRound(remaining)
  assert.deepEqual(next.answers, [])
  assert.equal(next.orders.length, 2)
  assert.deepEqual(result, before)
})

test('原选择随备份恢复，旧存档没有作答选项仍能按题号复盘', async () => {
  const { result } = fixture()
  assert.equal(saveMockResult(result), true)
  const backup = exportBackup()
  localStorage.clear()
  await importBackup(backup, () => {})
  assert.deepEqual(lastMockReview(), result)
  const legacy = JSON.parse(backup)
  delete legacy.mock.wrongMarks
  assert.doesNotThrow(() => parseBackup(JSON.stringify(legacy)))
  localStorage.setItem(MOCK_RESULT_KEY, JSON.stringify(legacy.mock))
  assert.ok(mockMistakes(lastMockReview()).every(item => !item.mark))
  assert.equal(lastMockScore(), MOCK_TOTAL - 4)
})

test('已修订或被替换的题面不显示旧选择，不渲染备份自带的解析和图址', () => {
  const { result } = fixture(['D-01'])
  for (const edit of [
    { prompt: '旧题干' }, { image: 'not-a-bundled-image.svg' }, { options: ['1', '2', '3', '4'] },
  ]) {
    const copy = structuredClone(result)
    Object.assign(copy.wrong[0].question, edit, { explanation: '未经核实的解释' })
    localStorage.setItem(MOCK_RESULT_KEY, JSON.stringify(copy))
    const latest = lastMockReview()
    assert.equal(latest.wrongMarks, undefined)
    assert.deepEqual(latest.wrong, result.wrong)
  }
})

test('错题选择数量、题号、答案异常时拒绝导入，已有成绩保持原样', () => {
  const { result } = fixture()
  assert.equal(saveMockResult(result), true)
  const original = exportBackup()
  for (const edit of [
    marks => marks.pop(),
    marks => { marks[0].no = 0 },
    marks => { marks[0].no = MOCK_TOTAL + 1 },
    marks => { marks[1].no = marks[0].no },
    marks => { marks[0].choice = -1 },
    marks => { marks[0].choice = result.wrong[0].question.answer },
    marks => { marks[0].choice = 4 },
    marks => { marks[0].choice = .5 },
    marks => { marks[1] = null },
  ]) {
    const incoming = JSON.parse(original)
    edit(incoming.mock.wrongMarks)
    assert.throws(() => parseBackup(JSON.stringify(incoming)), /模考作答/)
    assert.equal(saveMockResult(incoming.mock), false)
    assert.deepEqual(lastMockReview(), result)
  }
  const { paper, answers } = fixture()
  for (const choice of [undefined, null, NaN, -1, 0.75, 4]) {
    assert.equal(gradeMock(paper, [choice, ...answers.slice(1)]), null)
  }
})

test('按章重做、跳过、再练、换题，不写成绩和闯关草稿，回到原来章节', async t => {
  const { result } = fixture(['A-01', 'D-01'])
  saveMockResult(result)
  sessionStorage.setItem(LEVEL_DRAFT_KEY, '保留原关卡草稿')
  const before = localStorage.getItem(MOCK_RESULT_KEY)
  const host = await open(t)
  await host.click('回顾上次模考')
  await host.click('和弦')
  assert.equal(host.queryAll('.exam-miss').length, 1)
  assert.equal(host.queryAll('dt').length, 8)
  await host.click('错题再练')
  assert.equal(host.query('.retake-feedback'), null)
  await host.click('先跳过')
  assert.match(host.text, /答对 0\/1 题.*跳过 1 题/)
  await host.click('再练剩下 1 题')
  await host.click('大三和弦')
  assert.match(host.text, /答对了.*原卷选择了「小三和弦」/)
  await host.click('看本轮小结')
  await host.click('换题巩固')
  assert.doesNotMatch(host.text, /谱例中的三和弦是什么/)
  assert.match(host.text, /三和弦的构成/)
  await host.click('返回成绩')
  assert.equal(host.query('.exam-chapters [aria-pressed="true"]').dataset.chapter, 'chord')
  assert.equal(localStorage.getItem(MOCK_RESULT_KEY), before)
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), null)
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), '保留原关卡草稿')
  assert.equal(loadMockDraft(), null)
})

test('换卷可在新卷首次作答前撤销，恢复点击前的最新选择、位置和选项顺序', async t => {
  const { paper } = fixture()
  const orders = paper.map(({ question }) => question.options.map((_, i) => i).reverse())
  saveMockDraft({ paper, orders, index: 8, answers: paper.map((_, i) => i ? null : 0) })
  const host = await open(t)
  await host.click(host.query('.answer-option'))
  const live = loadMockDraft()
  assert.equal(mockEntry().summary, '已答 2/40')
  await host.click('重新开始')
  assert.equal(mockEntry().summary, '已答 0/40')
  await host.click('下一题')
  await host.click('撤销换卷')
  assert.deepEqual(loadMockDraft(), live)
  assert.match(host.text, /第 9 \/ 40 题/)
  await host.click('重新开始')
  await host.click(host.query('.answer-option'))
  assert.doesNotMatch(host.text, /撤销换卷/)
})

test('未保存的模考优先于旧分数，复盘页面不会替换待重试的草稿', async t => {
  const { paper, answers, result } = fixture(['D-01'])
  saveMockResult(fixture([]).result)
  saveMockDraft({ pendingSave: true, paper, answers, index: 9 })
  const pending = loadMockDraft()
  assert.equal(mockEntry().summary, '成绩待保存')
  const host = await open(t)
  await host.click('错题再练')
  await host.click('大三和弦')
  await host.click('看本轮小结')
  await host.click('返回模考成绩')
  assert.deepEqual(loadMockDraft(), pending)
  assert.equal(lastMockScore(), MOCK_TOTAL)
  await host.click('重新保存成绩')
  assert.deepEqual(lastMockReview(), result)
  assert.equal(loadMockDraft(), null)
})

test('逐题换题保持知识点，优先挑选不同的问法，完整走过每个候选位置', () => {
  for (const level of THEORY_LEVELS) {
    for (const question of level.questions) {
      const seen = new Set()
      for (let i = 0; i < 20; i++) {
        const fresh = otherQuestions([{ levelId: level.id, level, question }], () => i / 20)
        assert.equal(fresh.length, 1)
        assert.equal(fresh[0].levelId, level.id)
        assert.notEqual(fresh[0].question.id, question.id)
        seen.add(fresh[0].question.id)
      }
      const alternatives = level.questions.filter(q => q.prompt !== question.prompt)
      const available = alternatives.length ? alternatives : level.questions.filter(q => q.id !== question.id)
      assert.deepEqual(seen, new Set(available.map(q => q.id)))
    }
  }
})
