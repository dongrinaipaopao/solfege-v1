import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './.build/apps/web/src/App.js'
import { saveCustomLevels } from './.build/apps/web/src/theory/customLevels.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import {
  drawMock,
  gradeMock,
  lastMockScore,
  loadMockDraft,
  MOCK_DRAFT_KEY,
  MOCK_TOTAL,
  saveMockDraft,
} from './.build/apps/web/src/theory/mock.js'
import { THEORY_STORAGE_KEY } from './.build/apps/web/src/theory/storage.js'
import { mount } from './support/scoreDom.mjs'

// 让业务代码与 jsdom 使用同一份浏览器存储。
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

test('按知识点轮流抽题，满 40 题后打乱整卷', () => {
  saveCustomLevels([{ ...THEORY_LEVELS[0], id: 'custom-extra' }])
  const key = ({ levelId, question }) => `${levelId}:${question.id}`
  const papers = [drawMock(() => 0), drawMock(() => 0.999)]
  for (const paper of papers) {
    assert.equal(paper.length, MOCK_TOTAL)
    // 题数封顶 40，不随知识点扩容膨胀
    assert.equal(MOCK_TOTAL, Math.min(40, THEORY_LEVELS.length * 2))
    assert.equal(new Set(paper.map(key)).size, MOCK_TOTAL)
    // 均匀覆盖：每个知识点至少抽到 1 题，且最多 2 题
    for (const level of THEORY_LEVELS) {
      const picked = paper.filter(item => item.levelId === level.id)
      assert.ok(picked.length >= 1, `${level.id} 应至少抽到 1 题`)
      assert.ok(picked.length <= 2, `${level.id} 最多抽 2 题`)
      assert.ok(picked.every(({ question }) => level.questions.includes(question)))
    }
  }
  assert.notDeepEqual(papers[0].map(key).sort(), papers[1].map(key).sort())
  assert.notDeepEqual(papers[0].map(item => item.levelId), papers[1].map(item => item.levelId))
})

test('交卷按最终选项计分，汇总各知识点并只列出错题', () => {
  const paper = drawMock()
  const answers = paper.map(({ question }) => question.answer)
  assert.equal(gradeMock(paper, answers.slice(1)), null)
  assert.equal(gradeMock(paper, answers.map(() => null)), null)
  assert.equal(gradeMock(paper, answers).correct, MOCK_TOTAL)

  const missedLevel = THEORY_LEVELS[0]
  const wrong = paper.filter(item => item.levelId === missedLevel.id)
  for (const [index, item] of paper.entries()) {
    if (item.levelId === missedLevel.id) answers[index] = (item.question.answer + 1) % item.question.options.length
  }
  const result = gradeMock(paper, answers)
  // 每题数按实际抽到的题量算（封顶 40 后各知识点题量可能为 1 或 2）
  const missedCount = paper.filter(item => item.levelId === missedLevel.id).length
  assert.equal(result.correct, MOCK_TOTAL - missedCount)
  assert.equal(result.total, MOCK_TOTAL)
  assert.deepEqual(result.wrong, wrong)
  assert.deepEqual(result.topics, THEORY_LEVELS.map(level => {
    const total = paper.filter(item => item.levelId === level.id).length
    return {
      knowledgePoint: level.knowledgePoint,
      correct: level.id === missedLevel.id ? 0 : total,
      total,
    }
  }))
})

test('草稿：写进去能读回来，并保留当前题号', () => {
  const paper = drawMock(() => 0)
  const answers = paper.map(() => null)
  answers[0] = paper[0].question.answer
  answers[1] = (paper[1].question.answer + 1) % paper[1].question.options.length
  saveMockDraft({ paper, answers, index: 2 })

  const draft = loadMockDraft()
  assert.equal(draft.paper.length, MOCK_TOTAL)
  assert.equal(draft.index, 2)
  assert.deepEqual(draft.answers, answers)
  assert.deepEqual(
    draft.paper.map(item => `${item.levelId}:${item.question.id}`),
    paper.map(item => `${item.levelId}:${item.question.id}`),
  )
})

test('模考题库修订：仅清除改变题面的旧作答，待保存成绩不能按新题重算', () => {
  const paper = drawMock(() => 0)
  const answers = paper.map(item => item.question.answer)
  const old = paper.map(({ levelId, question }, i) => ({
    levelId, question: i === 3 ? { ...question, prompt: '旧版题干' }
      : i === 12 ? { ...question, options: [...question.options].reverse() }
      : i === 22 ? { ...question, answer: (question.answer + 1) % question.options.length }
      : i === 30 ? { ...question, image: 'old-score.svg' } : question,
  }))
  assert.equal(saveMockDraft({ paper: old, answers, index: 39, pendingSave: true }), true)
  const before = sessionStorage.getItem(MOCK_DRAFT_KEY)
  const draft = loadMockDraft()
  const changed = [3, 12, 22, 30]
  assert.equal(draft.recheck, changed.length)
  assert.equal(draft.index, changed[0])
  assert.equal(draft.pendingSave, undefined)
  assert.deepEqual(draft.answers, answers.map((answer, i) => changed.includes(i) ? null : answer))
  assert.deepEqual(draft.paper, paper, '只使用当前可信题库')
  assert.equal(sessionStorage.getItem(MOCK_DRAFT_KEY), before, '只读恢复不覆盖原始草稿')
  assert.equal(gradeMock(draft.paper, draft.answers), null, '未重答不得交卷')
  assert.equal(saveMockDraft({ ...draft, answers, index: 39, pendingSave: true }), true)
  assert.equal(loadMockDraft().pendingSave, true)
  assert.equal(loadMockDraft().recheck, undefined)
  const legacy = JSON.parse(sessionStorage.getItem(MOCK_DRAFT_KEY))
  delete legacy.revisions
  sessionStorage.setItem(MOCK_DRAFT_KEY, JSON.stringify(legacy))
  assert.deepEqual(loadMockDraft().answers, answers, '旧草稿继续兼容')
})

test('草稿：残缺、越界、无来源的题一律丢弃', () => {
  const paper = drawMock(() => 0)
  const answers = paper.map(() => null)
  saveMockDraft({ paper, answers, index: 0 })

  const raw = sessionStorage.getItem(MOCK_DRAFT_KEY)
  const parsed = JSON.parse(raw)
  const write = value => sessionStorage.setItem(MOCK_DRAFT_KEY, JSON.stringify(value))

  write({ ...parsed, paper: parsed.paper.slice(1) })
  assert.equal(loadMockDraft(), null, '题数不对应丢弃')

  write({ ...parsed, index: MOCK_TOTAL })
  assert.equal(loadMockDraft(), null, '题号越界应丢弃')

  write({ ...parsed, answers: parsed.answers.slice(1) })
  assert.equal(loadMockDraft(), null, '答案数不匹配应丢弃')

  write({ ...parsed, answers: parsed.answers.map(() => 9) })
  assert.equal(loadMockDraft(), null, '选项越界应丢弃')

  // 存储里的题面不可信：题号在题库里就按题库重建，手改的文字不会进试卷。
  const head = parsed.paper[0]
  const source = THEORY_LEVELS.find(level => level.id === head.levelId).questions.find(
    question => question.id === head.question.id,
  )
  write({
    ...parsed,
    paper: [{ levelId: head.levelId, question: { ...head.question, prompt: '注入的题面' } }, ...parsed.paper.slice(1)],
  })
  const recovered = loadMockDraft()
  assert.ok(recovered, '题号有效时应按题库重建题面')
  assert.equal(recovered.paper[0].question.prompt, source.prompt)

  write({ ...parsed, paper: [parsed.paper[0], ...parsed.paper.slice(0, -1)] })
  assert.equal(loadMockDraft(), null, '重复题应丢弃')
})

function displayedQuestion(host) {
  const prompt = host.query('h1').textContent
  const image = host.query('img')?.getAttribute('src')
  const question = THEORY_LEVELS.flatMap(level => level.questions).find(question =>
    question.prompt === prompt && (question.image ? `/theory/${question.image}` : undefined) === image,
  )
  assert.ok(question, `未识别题目：${prompt}`)
  return question
}

function optionButton(host, question, index) {
  const options = host.queryAll('button[aria-pressed]')
  assert.deepEqual(options.map(node => node.textContent[0]), [...'ABCD'])
  const button = options.find(node => node.textContent.slice(1) === question.options[index])
  assert.ok(button, '选项应与原题一致')
  return button
}

test('从首页进入模拟卷，翻题改答，补齐漏题后交卷并查看错题解析', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(App)))
  t.after(() => host.unmount())
  assert.equal(host.link('乐理模拟卷').getAttribute('href'), '/theory/mock')
  await host.clickLink('乐理模拟卷')
  assert.match(host.text, new RegExp(`${MOCK_TOTAL} 题 · 约 10 分钟`))
  assert.match(host.text, /交卷.*解析/)
  await host.click('开始模拟考')
  assert.ok(host.button('上一题').disabled)

  const first = displayedQuestion(host)
  const initialPick = (first.answer + 1) % first.options.length
  await host.click(optionButton(host, first, initialPick))
  await host.click('下一题')
  await host.click('上一题')
  assert.equal(optionButton(host, first, initialPick).getAttribute('aria-pressed'), 'true')

  // 暂留倒数第二题，即使到了卷末也不能提前交卷。
  const skipped = MOCK_TOTAL - 2
  for (let index = 0; index < MOCK_TOTAL; index += 1) {
    const question = displayedQuestion(host)
    assert.ok(host.text.includes(`第 ${index + 1} / ${MOCK_TOTAL} 题`))
    if (index !== skipped) await host.click(optionButton(host, question, question.answer))
    assert.doesNotMatch(host.text, /答对了|答错了|正确答案/)
    assert.ok(!host.text.includes(question.explanation))
    assert.ok(host.button('交卷').disabled)
    if (index < MOCK_TOTAL - 1) await host.click('下一题')
  }
  assert.ok(host.button('下一题').disabled)
  await host.click('交卷')
  assert.equal(lastMockScore(), null)
  await host.click('上一题')
  const missed = displayedQuestion(host)
  await host.click(optionButton(host, missed, (missed.answer + 1) % missed.options.length))
  await host.click('交卷')
  assert.match(host.text, new RegExp(`得分 ${MOCK_TOTAL - 1}\\/${MOCK_TOTAL}`))
  assert.equal(host.queryAll('dt').length, THEORY_LEVELS.length)
  const mistakes = host.queryAll('ol li')
  assert.equal(mistakes.length, 1)
  assert.ok(mistakes[0].textContent.includes(missed.prompt))
  assert.ok(mistakes[0].textContent.includes(`正确答案：${missed.options[missed.answer]}`))
  assert.ok(mistakes[0].textContent.includes(missed.explanation))
  // 错题能直接回到对应知识点重练，而不是只在结果页看一眼。
  const retry = mistakes[0].querySelector('a')
  assert.ok(retry, '错题应带重练入口')
  assert.match(retry.getAttribute('href'), /^\/theory\/theory-/)

  await host.click('再考一次')
  assert.match(host.text, new RegExp(`第 1 / ${MOCK_TOTAL} 题`))
  assert.match(host.text, new RegExp(`已答 0/${MOCK_TOTAL}`))
  assert.equal(host.query('button[aria-pressed="true"]'), null)
  assert.equal(lastMockScore(), MOCK_TOTAL - 1)
  for (let index = 0; index < MOCK_TOTAL; index += 1) {
    const question = displayedQuestion(host)
    await host.click(optionButton(host, question, (question.answer + 1) % question.options.length))
    if (index < MOCK_TOTAL - 1) await host.click('下一题')
  }
  await host.click('交卷')
  assert.match(host.text, new RegExp(`得分 0\\/${MOCK_TOTAL}`))
  await host.clickLink('回首页')
  assert.match(host.link('乐理模拟卷').textContent, new RegExp(`上次模拟考 0/${MOCK_TOTAL}`))
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), null)
})

test('模考成绩无法写入时仍能看分，并明确提示未保存', async t => {
  const paper = drawMock()
  saveMockDraft({ paper, index: 0, answers: paper.map(item => item.question.answer) })
  const host = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory/mock'] }, createElement(App)),
  )
  t.after(() => host.unmount())
  const denied = { setItem() { throw new Error('quota exceeded') } }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: denied })
  try {
    await host.click('交卷')
    assert.ok(host.text.includes(`得分 ${MOCK_TOTAL}/${MOCK_TOTAL}`))
    assert.match(host.query('[role="alert"]').textContent, /未能保存/)
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
  }
  await host.click('重新保存成绩')
  assert.equal(host.query('[role="alert"]'), null)
  assert.equal(lastMockScore(), MOCK_TOTAL)
  assert.equal(loadMockDraft(), null)
})

test('断点续答：重新进入页面恢复作答，重新开始才清空', async t => {
  const first = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory/mock'] }, createElement(App)),
  )
  await first.click('开始模拟考')
  const q1 = displayedQuestion(first)
  await first.click(optionButton(first, q1, q1.answer))
  await first.click('下一题')
  const q2 = displayedQuestion(first)
  await first.click(optionButton(first, q2, (q2.answer + 1) % q2.options.length))
  await first.unmount()

  // 模拟刷新：组件重新挂载，从 sessionStorage 恢复。
  const resumed = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory/mock'] }, createElement(App)),
  )
  t.after(() => resumed.unmount())
  assert.match(resumed.text, /已恢复上次未交卷的作答/)
  assert.match(resumed.text, new RegExp(`已答 2/${MOCK_TOTAL}`))
  assert.match(resumed.text, new RegExp(`第 2 / ${MOCK_TOTAL} 题`))
  assert.equal(optionButton(resumed, q2, (q2.answer + 1) % q2.options.length).getAttribute('aria-pressed'), 'true')

  await resumed.click('重新开始')
  assert.doesNotMatch(resumed.text, /已恢复上次未交卷的作答/)
  assert.match(resumed.text, new RegExp(`已答 0/${MOCK_TOTAL}`))
  assert.equal(loadMockDraft().index, 0)
  assert.deepEqual(loadMockDraft().answers, Array.from({ length: MOCK_TOTAL }, () => null))
})

test('模考只保存试题编号，仍能按题库恢复旧版含题面的草稿', () => {
  const paper = drawMock()
  const input = { paper, index: 2, answers: paper.map(() => null) }
  assert.equal(saveMockDraft(input), true)
  const saved = JSON.parse(sessionStorage.getItem(MOCK_DRAFT_KEY))
  assert.deepEqual(saved.paper, paper.map(({ levelId, question }) => ({ levelId, question: { id: question.id } })))
  assert.deepEqual(loadMockDraft().paper, paper)
  sessionStorage.setItem(MOCK_DRAFT_KEY, JSON.stringify(input))
  assert.deepEqual(loadMockDraft().paper, paper)
})

test('模考读取旧稿不写入，容量不足仍能查看已选项，继续作答提示风险', async t => {
  const paper = drawMock()
  const answers = paper.map((q, i) => i === 0 ? q.question.answer : null)
  saveMockDraft({ paper, index: 0, answers })
  const proto = Object.getPrototypeOf(sessionStorage)
  t.mock.method(proto, 'setItem', () => { throw new Error('quota') })
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/theory/mock'] }, createElement(App)))
  t.after(() => host.unmount())
  assert.match(host.text, /已恢复上次未交卷的作答/)
  assert.equal(host.queryAll('.answer-option[aria-pressed="true"]').length, 1)
  await host.click('下一题')
  assert.match(host.query('[role="alert"]').textContent, /草稿未更新/)
  assert.equal(loadMockDraft().index, 0)
  t.mock.restoreAll()
  await host.click(optionButton(host, paper[1].question, paper[1].question.answer))
  assert.equal(host.query('[role="alert"]'), null)
  assert.equal(loadMockDraft().index, 1)
})
