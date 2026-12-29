import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { CHORD_LEVEL, INTERVAL_LEVEL } from './.build/apps/web/src/theory/levels.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { loadProgress, recordAttempt, recordReview, saveProgress } from './.build/apps/web/src/theory/storage.js'
import { wrongEntries } from './.build/apps/web/src/theory/review.js'
import { TheoryPage } from './.build/apps/web/src/theory/TheoryPage.js'
import { TheoryReview } from './.build/apps/web/src/theory/TheoryReview.js'
import { mount } from '../challenge/support/react.mjs'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function attempt(wrong = [], levelId = CHORD_LEVEL.id) {
  return {
    levelId, total: 5, correct: 5 - wrong.length, maxCombo: 0, stars: 0, points: 0,
    finishedAt: '2026-12-01T08:00:00Z',
    answers: CHORD_LEVEL.questions.map(({ id }) => ({ questionId: id, correct: !wrong.includes(id) })),
  }
}

async function render(t, component = TheoryReview) {
  const host = await mount(createElement(MemoryRouter, null, createElement(component, { level: CHORD_LEVEL })))
  t.after(() => host.unmount())
  return host
}

function preventSave(t) {
  t.mock.method(window.Storage.prototype, 'setItem', () => { throw new Error('quota exceeded') })
}

// E 与「降 E」可能以任意顺序出现，不能按包含关系匹配。
function choose(host, text) {
  const option = host.queryAll('button[aria-keyshortcuts]').find(node => node.querySelector('span')?.textContent === text)
  assert.ok(option, `未找到选项 ${text}`)
  return host.click(option)
}

async function answerAll(host, wrong = []) {
  for (const [i, q] of CHORD_LEVEL.questions.entries()) {
    await choose(host, q.options[wrong.includes(q.id) ? (q.answer + 1) % 4 : q.answer])
    assert.doesNotMatch(host.text, /小汐来信/)
    await host.click(i === 4 ? '看结果' : '下一题')
  }
}

test('配乐来信只认内置 D-01 的 q1、q2、q3 从错到对，首答和重复答对不触发', () => {
  for (const id of ['q1', 'q2', 'q3', 'q4', 'q5']) {
    localStorage.clear()
    assert.equal(recordAttempt(attempt()).correctedTriad, false)
    assert.equal(recordAttempt(attempt([id])).correctedTriad, false)
    assert.equal(recordAttempt(attempt([id])).correctedTriad, false)
    assert.equal(recordAttempt(attempt()).correctedTriad, ['q1', 'q2', 'q3'].includes(id))
    assert.equal(recordAttempt(attempt()).correctedTriad, false)
    assert.ok(loadProgress().attempts.every(a => !('correctedTriad' in a)))
  }
  for (const levelId of [INTERVAL_LEVEL.id, 'custom-theory-chord-01']) {
    recordAttempt(attempt(['q1'], levelId))
    assert.equal(recordAttempt(attempt([], levelId)).correctedTriad, false)
  }
})

test('配乐来信读取归档中的错题，已在另一页订正或只有汇总的历史不会误触', () => {
  const archive = [attempt(['q1'])]
  saveProgress({ ...emptyProgress(), archive })
  assert.equal(recordAttempt(attempt()).correctedTriad, true)
  saveProgress({ ...emptyProgress(), archive })
  assert.equal(recordReview(CHORD_LEVEL.id, 'q1', true), true)
  assert.equal(recordAttempt(attempt()).correctedTriad, false)
  saveProgress({ ...emptyProgress(), archive: [{ ...archive[0], answers: [] }] })
  assert.equal(recordAttempt(attempt()).correctedTriad, false)
})

test('整关再练只发一封，跳过不影响入账，下一轮无新订正时不再邀请', async t => {
  const host = await render(t, TheoryPage)
  await host.click('开始 5 题')
  await answerAll(host, ['q1', 'q3'])
  assert.doesNotMatch(host.text, /小汐来信/)
  await host.click('再练一次')
  await answerAll(host)
  assert.equal(host.queryAll('a[href="/theory/room/ferry?from=lesson"]').length, 1)
  const progress = loadProgress()
  assert.equal(progress.attempts.length, 2)
  assert.equal(progress.bestStars[CHORD_LEVEL.id], 3)
  await host.click('这次跳过')
  assert.doesNotMatch(host.text, /小汐来信/)
  assert.deepEqual(loadProgress(), progress)
  await host.click('再练一次')
  await answerAll(host)
  assert.doesNotMatch(host.text, /小汐来信/)
})

test('专项订正不打断队列，主动回错题本可以收信，保留余题、草稿和练习点', async t => {
  saveProgress({ ...emptyProgress(), points: 21, attempts: [attempt(['q1', 'q5'])] })
  sessionStorage.setItem('solfege.theory.level.draft.v1', 'existing')
  const host = await render(t)
  await host.click('只练错题')
  await host.click('大三和弦')
  assert.doesNotMatch(host.text, /小汐来信/)
  await host.click('下一题')
  assert.doesNotMatch(host.text, /小汐来信/)
  await host.click('回错题本')
  assert.equal(host.link('去听两个结尾').getAttribute('href'), '/theory/room/ferry?from=review')
  assert.deepEqual(wrongEntries(loadProgress()).map(e => e.question.id), ['q5'])
  assert.equal(loadProgress().points, 21)
  assert.equal(sessionStorage.getItem('solfege.theory.level.draft.v1'), 'existing')
  await host.click('只练错题')
  await host.click('回错题本')
  assert.doesNotMatch(host.text, /小汐来信/)
})

test('专项答错、只订正转位或在另一页已订正时不收信', async t => {
  for (const [wrong, choice, stale] of [['q3', '大三和弦', false], ['q5', 'E', false], ['q1', '大三和弦', true]]) {
    saveProgress({ ...emptyProgress(), attempts: [attempt([wrong])] })
    const host = await render(t)
    await host.click('只练错题')
    if (stale) recordReview(CHORD_LEVEL.id, wrong, true)
    await choose(host, choice)
    if (stale) assert.match(host.text, /未保存/)
    await host.click('完成复习')
    assert.doesNotMatch(host.text, /小汐来信/)
  }
})

test('写入失败时专项和整关均不发信，也不移除原错题', async t => {
  saveProgress({ ...emptyProgress(), attempts: [attempt(['q1'])] })
  const host = await render(t)
  await host.click('只练错题')
  preventSave(t)
  await host.click('大三和弦')
  assert.match(host.text, /未保存/)
  await host.click('完成复习')
  assert.doesNotMatch(host.text, /小汐来信/)
  const lesson = await render(t, TheoryPage)
  await lesson.click('开始 5 题')
  await answerAll(lesson)
  assert.match(lesson.text, /本次成绩未保存/)
  assert.doesNotMatch(lesson.text, /小汐来信/)
  assert.equal(wrongEntries(loadProgress()).length, 1)
})
