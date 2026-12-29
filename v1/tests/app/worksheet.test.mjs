import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createElement } from 'react'
import { mount } from '../challenge/support/react.mjs'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { worksheetItems, selectedForPaper, paperHTML } from './.build/apps/web/src/theory/worksheet.js'
import { prepareFigures } from './.build/apps/web/src/theory/paperFigures.js'
import { WorksheetPaper } from './.build/apps/web/src/theory/WorksheetPaper.js'

const now = new Date(2026, 11, 30, 11)
const [a, c, d] = ['A-01', 'C-01', 'D-01'].map(code => THEORY_LEVELS.find(l => l.knowledgePoint.startsWith(code)))
const answer = (level, date, correct) => ({
  kind: 'review', levelId: level.id, total: 1, correct: Number(correct), maxCombo: 0, points: 0, stars: 0,
  answers: [{ questionId: level.questions[0].id, correct }], finishedAt: new Date(2026, 11, date, 10).toISOString(),
})
const wrong = (level, date) => answer(level, date, false)
const right = (level, date) => answer(level, date, true)
const parse = html => new window.DOMParser().parseFromString(html, 'text/html')
const read = name => readFile(new URL('../../apps/web/public/theory/' + name, import.meta.url), 'utf8')
const signal = new AbortController().signal

test('练习单仅从到期回顾和待订正取题，跨关同号分开，章和来源筛选不会夹带隐藏的勾选', () => {
  const progress = { ...emptyProgress(),
    attempts: [wrong(a, 16), right(a, 17), wrong(c, 18), right(c, 30), wrong(d, 29), wrong(d, 30)] }
  const before = JSON.stringify(progress)
  const items = worksheetItems(progress, now, THEORY_LEVELS)
  assert.deepEqual(items.map(i => i.question.prompt), [a.questions[0].prompt, d.questions[0].prompt])
  assert.equal(new Set(items.map(i => i.key)).size, 2)
  assert.deepEqual(items.map(i => i.reference), ['A-01 · 第 1 题', 'D-01 · 第 1 题'])
  const labels = (...args) => selectedForPaper(items, ...args).map(i => i.kind)
  assert.deepEqual(labels('', '', new Set()), ['due', 'wrong'])
  assert.deepEqual(labels('chord', '', new Set()), ['wrong'])
  assert.deepEqual(labels('', 'due', new Set()), ['due'])
  assert.deepEqual(labels('chord', 'due', new Set()), [])
  assert.deepEqual(labels('', '', new Set([items[0].key])), ['wrong'])
  assert.deepEqual(labels('', 'wrong', new Set([items[1].key])), [])
  assert.equal(JSON.stringify(progress), before)
})

test('内置谱例只读一次，导出的谱图保留几何、去掉含答案的标题和类名', async () => {
  const questions = THEORY_LEVELS.flatMap(level => level.questions)
  let reads = 0
  const figures = await prepareFigures([...questions, ...questions], signal, name => { reads++; return read(name) })
  assert.equal(figures.size, 12)
  assert.equal(reads, 12)
  for (const [name, data] of figures) {
    assert.match(data, /^data:image\/svg\+xml;base64,/)
    const svg = window.atob(data.split(',')[1])
    assert.doesNotMatch(svg, /title|desc|class=|href|script|musicxml|onload/i)
    const xml = text => new window.DOMParser().parseFromString(text, 'image/svg+xml')
    const shape = doc => [doc.documentElement.getAttribute('viewBox'),
      ...Array.from(doc.querySelectorAll('path,polyline'), element =>
        ['d', 'points', 'transform', 'fill', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linejoin'].map(k => element.getAttribute(k)))]
    assert.deepEqual(shape(xml(svg)), shape(xml(await read(name))), name)
  }
})

test('未知路径不发起请求，缺谱、损坏或夹有活动内容的谱图都不能组成练习单', async () => {
  let calls = 0
  for (const image of ['../report', 'javascript:alert(1)', 'https://outside.invalid/img', 'missing.svg', '__proto__']) {
    await assert.rejects(prepareFigures([{ image }], signal, async () => { calls++; return '' }), /谱例/)
  }
  assert.equal(calls, 0)
  const image = 'interval-third.svg'
  const svg = await read(image)
  for (const source of ['<!doctype html><title>主页</title>', '<svg/>', svg.replace('</svg>', '<script>alert(1)</script></svg>'),
    svg.replace('stroke="#000000"', 'stroke="url(https://outside.invalid/)"'), svg.replace('<path ', '<path onclick="alert(1)" ')]) {
    await assert.rejects(prepareFigures([{ image }], signal, async () => source), /谱例/)
  }
})

test('默认练习单为没有脚本和作答痕迹的静态文件，勾选解析才在文末附答案，导入文本按原样显示', async () => {
  const question = {
    id: 'private-question-id',
    prompt: '唱 "A & B" </style><script>alert(1)</script>？',
    options: ['<img src="https://outside.invalid/" onerror="oops()">', 'B、C'],
    answer: 1, explanation: '只在解析出现的文字',
  }
  for (const solutions of [false, true]) {
    const host = await mount(createElement(WorksheetPaper, { questions: [question], figures: new Map(), solutions }))
    try {
      const file = paperHTML(host.query('.work-paper'), '.work-paper { color: #123; }', solutions)
      const doc = parse(file)
      assert.match(file, /^<!doctype html>/i)
      assert.equal(doc.documentElement.lang, 'zh-CN')
      assert.equal(doc.querySelector('main h1')?.textContent, '乐理练习单')
      assert.match(doc.querySelector('[http-equiv="Content-Security-Policy"]').content, /default-src 'none'/)
      assert.equal(doc.querySelectorAll('script, iframe, a, img, link, input, form, [onclick], [onerror]').length, 0)
      assert.ok(doc.body.textContent.includes(question.prompt))
      assert.ok(doc.body.textContent.includes(question.options[0]))
      assert.doesNotMatch(file, /private-question-id|solfege\.|订正|回顾|掌握度|finishedAt|correct=/)
      assert.equal(doc.body.textContent.includes(question.explanation), solutions)
      assert.equal(doc.title.includes('含答案'), solutions)
      assert.equal(doc.querySelectorAll('.paper-key').length, Number(solutions))
      assert.equal(doc.querySelector('.paper-questions').textContent.includes(question.explanation), false)
      if (solutions) assert.match(doc.querySelector('.paper-key').textContent, /B\s*[.．、]?\s*B、C/)
    } finally { await host.unmount() }
  }
})
