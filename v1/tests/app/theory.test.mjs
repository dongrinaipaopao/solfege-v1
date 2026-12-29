import { existsSync } from 'node:fs'
// 试水关的规则与真实页面测试：选题、判分、连击、结算一颗不落。
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import {
  CHORD_LEVEL,
  INTERVAL_LEVEL,
  MODE_LEVEL,
  NOTATION_LEVEL,
  RHYTHM_LEVEL,
  SYNC_LEVEL,
  THEORY_LEVELS,
  nextLevel,
} from './.build/apps/web/src/theory/levels.js'
import { CHAPTERS, CUSTOM_CHAPTER, chapterFor, groupByChapter } from './.build/apps/web/src/theory/chapters.js'
import { hintOption, nextCombo, pointsFor, starsForCorrect } from './.build/apps/web/src/theory/scoring.js'
import { App } from './.build/apps/web/src/App.js'
import { CSV_TEMPLATE, parseCsv, previewImport } from './.build/apps/web/src/theory/import.js'
import { TheoryHome } from './.build/apps/web/src/theory/TheoryHome.js'
import { TheoryImport } from './.build/apps/web/src/theory/TheoryImport.js'
import { TheoryPage } from './.build/apps/web/src/theory/TheoryPage.js'
import { TheoryReview } from './.build/apps/web/src/theory/TheoryReview.js'
import { TheoryRoom } from './.build/apps/web/src/theory/TheoryRoom.js'
import { buildReport } from './.build/apps/web/src/theory/report.js'
import { pickDaily } from './.build/apps/web/src/theory/daily.js'
import { masteryFor, wrongEntries } from './.build/apps/web/src/theory/review.js'
import { TheoryReportPage } from './.build/apps/web/src/theory/TheoryReport.js'
import {
  applyAttempt,
  applyPurchase,
  creditedPoints,
  emptyProgress,
  nextUpgradeCost,
  totalStars,
  upgradeLevel,
} from './.build/apps/web/src/theory/room.js'
import { mount } from '../challenge/support/react.mjs'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

test('星级与练习点边界', () => {
  assert.equal(starsForCorrect(5, 5), 3)
  assert.equal(starsForCorrect(4, 5), 2)
  assert.equal(starsForCorrect(3, 5), 1)
  assert.equal(starsForCorrect(2, 5), 0)
  assert.equal(starsForCorrect(0, 5), 0)
  assert.equal(starsForCorrect(3, 0), 0)
  assert.equal(pointsFor(5, 5), 15)
  assert.equal(pointsFor(0, 0), 0)
})

test('每个内置知识点：每关 5 题、四选项、答案在范围内、解析齐全', () => {
  // 数量随内容扩容变化，断言只要求「至少 20 个」且结构完整
  assert.ok(THEORY_LEVELS.length >= 20, `知识点数至少 20，实际 ${THEORY_LEVELS.length}`)
  const ids = new Set()
  const questions = new Set()
  for (const level of THEORY_LEVELS) {
    assert.ok(!ids.has(level.id), `关卡 id 重复：${level.id}`)
    ids.add(level.id)
    assert.equal(level.questions.length, 5, `${level.id} 应有 5 题`)
    assert.ok(level.concept.definition.length > 0, `${level.id} 缺少概念定义`)
    assert.ok(level.concept.example.trim(), `${level.id} 缺少例子`)
    assert.ok(level.concept.points.length >= 3, `${level.id} 概念要点太少`)
    assert.ok(level.concept.pitfalls.length > 0, `${level.id} 缺少易错点`)
    for (const image of [level.concept.image, ...level.questions.map(q => q.image)].filter(Boolean)) {
      const file = new URL(`../../apps/web/public/theory/${image}`, import.meta.url)
      assert.ok(existsSync(file), `缺少谱例 ${image}`)
    }
    for (const question of level.questions) {
      const key = `${level.id}:${question.id}`
      assert.ok(!questions.has(key), `题号重复：${key}`)
      questions.add(key)
      assert.equal(question.options.length, 4, `${key} 应有 4 个选项`)
      assert.equal(new Set(question.options).size, 4, `${key} 选项应互不相同`)
      assert.ok(Number.isInteger(question.answer), `${key} 答案应是选项下标`)
      assert.ok(question.answer >= 0 && question.answer < question.options.length)
      assert.ok(question.explanation.trim(), `${key} 缺少解析`)
      if (question.image) assert.match(question.image, /^[\w-]+\.svg$/)
    }
  }
  assert.equal(questions.size, THEORY_LEVELS.length * 5)
})

test('内置知识点覆盖考纲五章，答案与内容抽查一致', () => {
  const chapters = new Set(THEORY_LEVELS.map(level => level.chapter))
  assert.deepEqual([...chapters], ['记谱', '节奏', '音程', '和弦', '调式'])
  // 抽查新增知识点：属七组成、升号调主音、三连音总时值。
  const seventh = THEORY_LEVELS.find(level => level.id === 'theory-chord-02')
  assert.equal(seventh.questions[2].options[seventh.questions[2].answer], 'G–B–D–F')
  const keys = THEORY_LEVELS.find(level => level.id === 'theory-mode-02')
  assert.equal(keys.questions[0].options[keys.questions[0].answer], 'D 大调')
  const value = THEORY_LEVELS.find(level => level.id === 'theory-value-01')
  assert.equal(value.questions[3].options[value.questions[3].answer], '两拍')
  // 2026-12-24：独立核查 B–E 章初审中的歧义及概念卡错误；旧题号和答案下标均保留。
  const revised = [
    ['B-05', 'q3', 2, '1.75 倍'],
    ['B-06', 'q3', 1, '3'],
    ['B-06', 'q5', 1, '不能，还需看节拍与重音记号'],
    ['B-08', 'q4', 1, '找准节拍位置，按实际时值起唱'],
    ['C-05', 'q3', 0, '增二度、减七度'],
    ['C-05', 'q5', 0, '增四度'],
    ['C-07', 'q5', 0, '完全协和'],
    ['D-05', 'q2', 1, 'V 级'],
    ['D-06', 'q3', 0, '倚音'],
    ['D-08', 'q5', 2, '减三和弦'],
    ['E-05', 'q4', 1, '降低第六级'],
    ['E-06', 'q1', 2, '七种'],
    ['E-07', 'q2', 3, '羽调式'],
    ['E-07', 'q3', 1, 'G'],
    ['E-07', 'q5', 0, '七声清乐音阶'],
    ['E-08', 'q4', 1, 'A 和声小调'],
    ['E-08', 'q5', 0, '宫音系统与稳定主音'],
  ]
  const byCode = code => THEORY_LEVELS.find(level => level.knowledgePoint.startsWith(code + ' '))
  for (const [code, id, index, expected] of revised) {
    const question = byCode(code).questions.find(q => q.id === id)
    assert.equal(question.answer, index, code + id + ' 下标必须保持稳定')
    assert.equal(question.options[question.answer], expected, code + id)
  }
  assert.match(byCode('B-05').concept.definition, /原时值的四分之一/)
  assert.match(byCode('B-08').concept.points.join(' '), /实际时值合计/)
  assert.match(byCode('D-05').concept.points.join(' '), /V⁷\/V 还含 C/)
  assert.match(byCode('E-05').questions[3].explanation, /A♭ 与 B 相距增二度/)
  assert.match(byCode('E-06').concept.definition, /八种教会调式/)
  assert.match(byCode('E-08').concept.pitfalls.join(' '), /关系大小调可共用调号/)
})

test('新增十关：每关核对一道代表题的正确选项', () => {
  const samples = [
    ['theory-notation-03', 'q3', '按乐句需要延长停顿'],
    ['theory-notation-04', 'q3', 'C4'],
    ['theory-rhythm-03', 'q4', '1、4、6'],
    ['theory-rhythm-04', 'q4', '3 个'],
    ['theory-interval-03', 'q4', 'C4–G♭4'],
    ['theory-interval-04', 'q4', '小六度'],
    ['theory-chord-03', 'q3', 'T–S–D–T'],
    ['theory-chord-04', 'q2', '不完全正格终止（IAC）'],
    ['theory-mode-03', 'q3', 'A 羽调式'],
    ['theory-mode-04', 'q2', 'A♭ 大调'],
  ]
  for (const [levelId, questionId, answer] of samples) {
    const question = THEORY_LEVELS.find(level => level.id === levelId)?.questions.find(q => q.id === questionId)
    assert.ok(question, `${levelId} 缺少 ${questionId}`)
    assert.equal(question.options[question.answer], answer, `${levelId} / ${questionId}`)
  }
})

test('章节分组：按考纲 A→E 排序，导入关卡不混进内置章节', () => {
  assert.deepEqual(CHAPTERS.map(chapter => chapter.prefix), ['A', 'B', 'C', 'D', 'E'])
  const imported = {
    ...INTERVAL_LEVEL,
    id: 'custom-x',
    chapter: '音程',
    knowledgePoint: '自定义知识点',
  }
  assert.equal(chapterFor(imported).id, 'interval', '认识章节名时归入对应章')

  const orphan = { ...INTERVAL_LEVEL, id: 'custom-y', chapter: '其他', knowledgePoint: '自定义' }
  assert.equal(chapterFor(orphan).id, CUSTOM_CHAPTER.id)

  const groups = groupByChapter([...THEORY_LEVELS, orphan])
  assert.deepEqual(groups.map(group => group.chapter.name), ['记谱', '节奏', '音程', '和弦', '调式', '我的题库'])
  // 每章关卡数随内容扩容变化，这里只要求「章内关卡都属于该章、且保持数组顺序」
  const notationIds = THEORY_LEVELS.filter(level => level.knowledgePoint.startsWith('A-')).map(level => level.id)
  assert.deepEqual(groups[0].levels.map(level => level.id), notationIds)
  assert.equal(groups.at(-1).levels.length, 1)

  // 导入关卡落在对应章节，但排在内置关卡之后。
  const importedRhythm = { ...SYNC_LEVEL, id: 'custom-demo', chapter: '节奏', knowledgePoint: 'B-98 导入示例', index: 1 }
  const rhythm = groupByChapter([...THEORY_LEVELS, importedRhythm]).find(group => group.chapter.id === 'rhythm')
  const builtinRhythmIds = THEORY_LEVELS.filter(level => level.knowledgePoint.startsWith('B-')).map(level => level.id)
  assert.deepEqual(
    rhythm.levels.map(level => level.id),
    [...builtinRhythmIds, 'custom-demo'],
    '导入关卡应排在同章内置关卡之后',
  )
})

test('下一关按考纲顺序衔接，最后一关没有下一关', () => {
  assert.equal(nextLevel('theory-notation-01').id, 'theory-value-01')
  assert.equal(nextLevel('theory-interval-01').id, 'theory-interval-02')
  // 顺序契约：按考纲前缀 A→E 排，章内按编号递增；不再假设每章固定 4 个。
  const prefixOrder = CHAPTERS.map(chapter => chapter.prefix)
  const parsed = THEORY_LEVELS.map(level => {
    const code = level.knowledgePoint.split(' ')[0]
    return { prefix: code[0], num: Number(code.slice(2)) }
  })
  const sorted = [...parsed].sort(
    (a, b) => prefixOrder.indexOf(a.prefix) - prefixOrder.indexOf(b.prefix) || a.num - b.num,
  )
  assert.deepEqual(parsed, sorted, '知识点必须按考纲 A→E、章内编号递增排列')
  for (const prefix of prefixOrder) {
    const inChapter = THEORY_LEVELS.filter(level => level.knowledgePoint.startsWith(`${prefix}-`))
    inChapter.forEach((level, i) => assert.equal(level.index, i + 1, `${level.id} 章内序号应为 ${i + 1}`))
  }
  for (const [index, level] of THEORY_LEVELS.entries()) {
    assert.equal(nextLevel(level.id), THEORY_LEVELS[index + 1] ?? null)
  }
  assert.equal(nextLevel('custom-x'), null)
})

test('首页按章展示全部知识点，并给出章节进度', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryHome)))
  t.after(() => host.unmount())
  for (const { title } of THEORY_LEVELS) {
    assert.ok(host.text.includes(title), `列表缺少 ${title}`)
  }
  for (const chapter of ['记谱', '节奏', '音程', '和弦', '调式']) {
    assert.ok(host.text.includes(chapter), `缺少章节 ${chapter}`)
  }
  assert.ok(
    host.text.includes(`5 章 · ${THEORY_LEVELS.length} 个知识点`),
    `首页应显示动态知识点数 ${THEORY_LEVELS.length}`,
  )
  assert.match(host.text, new RegExp(`已掌握\\s*0/${THEORY_LEVELS.length}`))
  assert.match(host.text, /已掌握\s*0\/4/)
})

test('真实页面：概念 → 5 题全对 → 三星结算', async t => {
  const host = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: INTERVAL_LEVEL })),
  )
  t.after(() => host.unmount())

  assert.ok(host.text.includes('音程的识别'))
  assert.ok(host.text.includes('开始 5 题'))

  await host.click('开始 5 题')

  for (const [index, question] of INTERVAL_LEVEL.questions.entries()) {
    assert.ok(host.text.includes(`第 ${index + 1} / 5 题`), `应显示第 ${index + 1} 题`)
    const answer = question.options[question.answer]
    await host.click(answer)
    assert.ok(host.text.includes('答对了'), `第 ${index + 1} 题答对后应有反馈`)
    await host.click(index + 1 < INTERVAL_LEVEL.questions.length ? '下一题' : '看结果')
  }

  assert.ok(host.text.includes('5 / 5'), '结算应显示 5 / 5')
  assert.ok(host.text.includes('全对，漂亮'))
  assert.ok(host.query('[aria-label="3 星"]'), '应显示三星')
  assert.ok(host.text.includes('+15'), '练习点应为 15')
})

test('琴房：练习点入账、升级扣点与团员解锁', () => {
  const attempt = {
    levelId: 'l1', correct: 5, total: 5, maxCombo: 5, stars: 3, points: 15,
    finishedAt: '2026-12-12T00:00:00.000Z',
  }
  let progress = applyAttempt(emptyProgress(), attempt)
  assert.equal(progress.points, 15)
  assert.equal(progress.bestStars.l1, 3)
  assert.equal(totalStars(progress), 3)
  assert.deepEqual(progress.members, ['pitch'])

  // 低分重练不回退最佳星，但练习点照常入账
  progress = applyAttempt(progress, { ...attempt, stars: 1, points: 4 })
  assert.equal(progress.bestStars.l1, 3)
  assert.equal(progress.points, 19)

  // 升级：10 点 -> Lv.1；下一级 25 点买不起
  const bought = applyPurchase(progress, 'room')
  assert.equal(bought.ok, true)
  assert.equal(bought.progress.points, 9)
  assert.equal(upgradeLevel(bought.progress, 'room'), 1)
  assert.equal(nextUpgradeCost(bought.progress, 'room'), 25)
  const denied = applyPurchase(bought.progress, 'room')
  assert.equal(denied.ok, false)
  assert.equal(denied.reason, 'not-enough-points')
  assert.equal(denied.progress.points, 9)

  // 琴房等级 >=1 时每关额外 +1 练习点（入账前由 creditedPoints 计算）
  const credited = creditedPoints(bought.progress, 15, 5)
  assert.equal(credited, 16)
  const withBonus = applyAttempt(bought.progress, { ...attempt, levelId: 'l2', points: credited })
  assert.equal(withBonus.points, 9 + 16)
  assert.equal(creditedPoints({ ...bought.progress, members: ['rhythm'] }, 15, 5), 21)

  // 满级后不能再买
  const maxed = { ...emptyProgress(), points: 999, upgrades: { room: 2 } }
  assert.equal(applyPurchase(maxed, 'room').reason, 'max-level')
})

test('琴房页面：空进度显示 0 点与未解锁团员', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/theory/room'] }, createElement(TheoryRoom)))
  t.after(() => host.unmount())
  assert.ok(host.text.includes('练习点'))
  assert.ok(host.text.includes('0'))
  assert.ok(host.text.includes('琴房'))
  assert.ok(host.text.includes('未解锁'))
})

test('错题本：答错收录、答对移除；掌握度按累计作答计算', () => {
  const levelId = INTERVAL_LEVEL.id
  const attempt = (answers, at) => ({
    levelId, correct: 0, total: answers.length, maxCombo: 0, stars: 0, points: 0,
    finishedAt: at, answers,
  })
  const progress = {
    points: 0, upgrades: {}, bestStars: {}, members: [],
    attempts: [
      attempt([{ questionId: 'q1', correct: false }, { questionId: 'q2', correct: true }], '2026-12-12T00:00:01.000Z'),
    ],
  }
  let entries = wrongEntries(progress)
  assert.equal(entries.length, 1)
  assert.equal(entries[0].question.id, 'q1')
  assert.ok(entries[0].question.explanation.trim())

  const mastery = masteryFor(progress, levelId)
  assert.deepEqual(mastery, { answered: 2, correct: 1, percent: 50 })

  // 之后答对同一题 -> 移出错题本，掌握度按累计作答
  progress.attempts.push(attempt([{ questionId: 'q1', correct: true }], '2026-12-12T00:00:02.000Z'))
  entries = wrongEntries(progress)
  assert.equal(entries.length, 0)
  assert.deepEqual(masteryFor(progress, levelId), { answered: 3, correct: 2, percent: 67 })
})

test('错题本页面：无错题时给出空状态', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/theory/review'] }, createElement(TheoryReview)))
  t.after(() => host.unmount())
  assert.ok(host.text.includes('还没有错题'))
  assert.ok(host.text.includes('去练一关'))
})

test('答错一题后，结算提供错题本入口', async t => {
  const host = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: INTERVAL_LEVEL })),
  )
  t.after(() => host.unmount())
  await host.click('开始 5 题')
  for (const [index, question] of INTERVAL_LEVEL.questions.entries()) {
    const correct = question.options[question.answer]
    const pick = index === 0
      ? question.options[(question.answer + 1) % question.options.length]
      : correct
    await host.click(pick)
    await host.click(index + 1 < INTERVAL_LEVEL.questions.length ? '下一题' : '看结果')
  }
  assert.ok(host.text.includes('错题已记录，去错题本'))
})

test('结算页给出下一关入口，最后一关不给', async t => {
  const host = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: INTERVAL_LEVEL })),
  )
  t.after(() => host.unmount())
  await host.click('开始 5 题')
  for (const [index, question] of INTERVAL_LEVEL.questions.entries()) {
    await host.click(question.options[question.answer])
    await host.click(index + 1 < INTERVAL_LEVEL.questions.length ? '下一题' : '看结果')
  }
  const next = host.link('下一关')
  assert.equal(next.getAttribute('href'), '/theory/theory-interval-02')
  assert.ok(next.textContent.includes('音程转位与协和性'))

  const last = await mount(
    createElement(
      MemoryRouter,
      { initialEntries: ['/theory'] },
      createElement(TheoryPage, { level: THEORY_LEVELS.at(-1) }),
    ),
  )
  t.after(() => last.unmount())
  await last.click('开始 5 题')
  for (const [index, question] of THEORY_LEVELS.at(-1).questions.entries()) {
    await last.click(question.options[question.answer])
    await last.click(index + 1 < THEORY_LEVELS.at(-1).questions.length ? '下一题' : '看结果')
  }
  assert.equal(last.query('a[href="/theory/theory-mode-02"]'), null)
  assert.equal(last.queryAll('a').some(link => link.textContent.includes('下一关')), false)
})

test('CSV 解析：引号、逗号与转义', () => {
  const rows = parseCsv('a,"b,c","d""e"\n1,2,3')
  assert.deepEqual(rows, [['a', 'b,c', 'd"e'], ['1', '2', '3']])
})

test('导入模板可以直接通过校验并生成关卡', () => {
  const preview = previewImport(CSV_TEMPLATE)
  assert.deepEqual(preview.errors, [])
  assert.equal(preview.levels.length, 1)
  assert.equal(preview.questionCount, 2)
  const level = preview.levels[0]
  assert.equal(level.id, 'custom-demo-01')
  assert.equal(level.questions[0].answer, 0)
  assert.equal(level.questions[0].options[0], '大三度')
  assert.equal(level.questions[1].answer, 1)
  assert.equal(level.questions[1].options[1], '小六度')
})

test('导入校验：缺列、错答案、重复题号、选项不足与空列', () => {
  const missingColumn = previewImport('level_id,level_title,prompt,option_a,option_b\nx,y,z,a,b')
  assert.ok(missingColumn.errors.some(error => error.message.includes('缺少列')))

  const badAnswer = previewImport(
    'level_id,level_title,prompt,option_a,option_b,answer\nx,y,z,a,b,E',
  )
  assert.ok(badAnswer.errors.some(error => error.message.includes('A–D')))

  const duplicate = previewImport(
    'level_id,level_title,prompt,option_a,option_b,answer,question_id\nx,y,z,a,b,A,q1\nx,y,w,a,b,B,q1',
  )
  assert.ok(duplicate.errors.some(error => error.message.includes('重复')))

  const tooFew = previewImport('level_id,level_title,prompt,option_a,option_b,answer\nx,y,z,a,,A')
  assert.ok(tooFew.errors.some(error => error.message.includes('两个')))

  const sparse = (answer, slots = ['2 拍', ' ', '1 拍', '4 拍']) => previewImport(
    'level_id,level_title,prompt,option_a,option_b,option_c,option_d,answer\nx,y,z,' + [...slots, answer].join(','),
  )
  for (const [answer, expected] of [['C', '1 拍'], ['3', '1 拍'], ['d', '4 拍'], ['4', '4 拍']]) {
    const result = sparse(answer)
    assert.deepEqual(result.errors, [])
    const [question] = result.levels[0].questions
    assert.deepEqual(question.options, ['2 拍', '1 拍', '4 拍'])
    assert.equal(question.options[question.answer], expected)
  }
  for (const answer of ['B', '2']) {
    assert.deepEqual(sparse(answer).errors, [{ row: 2, message: 'answer 指向的选项为空' }])
  }
  assert.deepEqual(sparse('D', ['a', 'b', '', '']).errors, [{ row: 2, message: 'answer 指向的选项为空' }])
})

test('导入页面提供模板与粘贴区', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/theory/import'] }, createElement(TheoryImport)))
  t.after(() => host.unmount())
  assert.ok(host.text.includes('下载 CSV 模板'))
  assert.ok(host.text.includes('校验并预览'))
  assert.ok(host.query('#csv-text'))
})

test('根路径直接进入乐理列表，不要求登录', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(App)))
  t.after(() => host.unmount())
  assert.ok(host.text.includes('选一个知识点'))
  assert.ok(host.text.includes('音程的识别'))
  assert.ok(host.text.includes('题库'))
  assert.ok(host.text.includes('今日一练'))
})

test('今日一练直接进入一关', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(App)))
  t.after(() => host.unmount())
  await host.clickLink('今日一练')
  assert.ok(host.text.includes('开始 5 题'))
})

test('学习报告：答题数、正确率、天数、最弱知识点与最近练习', () => {
  const long = {
    levelId: INTERVAL_LEVEL.id, correct: 1, total: 2, maxCombo: 1, stars: 1, points: 3,
    finishedAt: '2026-12-01T10:00:00.000Z',
    answers: [
      { questionId: 'q1', correct: false },
      { questionId: 'q2', correct: true },
    ],
  }
  const short = {
    levelId: INTERVAL_LEVEL.id, correct: 1, total: 1, maxCombo: 1, stars: 1, points: 2,
    finishedAt: '2026-12-02T09:00:00.000Z',
    answers: [{ questionId: 'q1', correct: true }],
  }
  const chord = {
    levelId: CHORD_LEVEL.id, correct: 2, total: 2, maxCombo: 2, stars: 2, points: 6,
    finishedAt: '2026-12-02T11:00:00.000Z',
    answers: [
      { questionId: 'q1', correct: true },
      { questionId: 'q2', correct: true },
    ],
  }
  const progress = {
    points: 11, upgrades: {}, bestStars: { [INTERVAL_LEVEL.id]: 1, [CHORD_LEVEL.id]: 2 },
    members: [], attempts: [long, short, chord],
  }

  const report = buildReport(progress, [INTERVAL_LEVEL, CHORD_LEVEL, MODE_LEVEL])
  assert.equal(report.answered, 5)
  assert.equal(report.correct, 4)
  assert.equal(report.accuracy, 80)
  assert.equal(report.days, 2)
  assert.equal(report.weakest?.level.id, INTERVAL_LEVEL.id)
  assert.equal(report.weakest?.mastery.percent, 67)
  assert.equal(report.suggestion?.level.id, INTERVAL_LEVEL.id)
  assert.equal(pickDaily([INTERVAL_LEVEL, CHORD_LEVEL, MODE_LEVEL], progress).id, report.suggestion?.level.id)
  assert.deepEqual(report.recent.map(item => item.levelId), [CHORD_LEVEL.id, INTERVAL_LEVEL.id, INTERVAL_LEVEL.id])
  assert.equal(report.recent[0].levelTitle, CHORD_LEVEL.title)
})

test('学习报告页面：空进度说明练完会看到什么，并可直达今日一练', async t => {
  const host = await mount(createElement(MemoryRouter, { initialEntries: ['/theory/report'] }, createElement(TheoryReportPage)))
  t.after(() => host.unmount())
  assert.ok(host.text.includes('练得怎么样'))
  assert.ok(host.text.includes('还没有练习记录'))
  // 空状态只描述练完一关会出现什么，不给示例数字。
  for (const label of ['答题数', '正确率', '最弱知识点', '下一步建议']) {
    assert.ok(host.text.includes(label), `空状态缺少「${label}」说明`)
  }
  const cta = host.link('去练今日一练')
  // 与首页同一个入口逻辑：空进度时首页推第一关。
  assert.equal(cta.getAttribute('href'), `/theory/${THEORY_LEVELS[0].id}`)
  assert.ok(host.text.includes('还没考过'))
  assert.equal(host.link('去模拟').getAttribute('href'), '/theory/mock')

  // 在真实路由里点 CTA，应进入今日一练那一关。
  const app = await mount(createElement(MemoryRouter, { initialEntries: ['/theory/report'] }, createElement(App)))
  t.after(() => app.unmount())
  await app.clickLink('去练今日一练')
  assert.ok(app.text.includes('开始 5 题'), '点 CTA 后应进入今日一练')
})

test('学习报告：已练关卡都掌握后，建议下一关未练的', () => {
  const perfect = {
    levelId: INTERVAL_LEVEL.id, correct: 5, total: 5, maxCombo: 5, stars: 3, points: 15,
    finishedAt: '2026-12-03T10:00:00.000Z',
    answers: [1, 2, 3, 4, 5].map(index => ({ questionId: `q${index}`, correct: true })),
  }
  const progress = {
    points: 15, upgrades: {}, bestStars: { [INTERVAL_LEVEL.id]: 3 }, members: [],
    attempts: [perfect],
  }
  const report = buildReport(progress, [INTERVAL_LEVEL, CHORD_LEVEL, MODE_LEVEL])
  assert.equal(report.suggestion?.level.id, CHORD_LEVEL.id)
  assert.equal(report.suggestion?.mastery.answered, 0)
})

test('连击护盾与提示选项目标', () => {
  assert.deepEqual(nextCombo(true, 2, true, false), { combo: 3, shielded: false })
  // 有护盾且连击大于 0：答错保留连击并消耗护盾
  assert.deepEqual(nextCombo(false, 2, true, false), { combo: 2, shielded: true })
  // 护盾已用或连击为 0：正常断连
  assert.deepEqual(nextCombo(false, 2, true, true), { combo: 0, shielded: false })
  assert.deepEqual(nextCombo(false, 0, true, false), { combo: 0, shielded: false })

  assert.equal(hintOption(1, 4, []), 0)
  assert.equal(hintOption(0, 4, [0]), 1)
  assert.equal(hintOption(1, 4, [0, 2, 3]), null)
  assert.equal(hintOption(3, 4, [0, 1, 2]), null)
})

test('学习报告：近七天按本地日期合并归档、闯关和订正，逐日可查且不改存档', async t => {
  const today = new Date()
  const attempt = (offset, hour, correct, total, kind) => ({
    levelId: INTERVAL_LEVEL.id, correct, total, kind, maxCombo: 0, stars: 0, points: 0,
    finishedAt: new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, hour, 2).toISOString(),
  })
  const data = JSON.stringify({
    ...emptyProgress(),
    archive: [attempt(-7, 23, 4, 5), attempt(-6, 0, 2, 5), attempt(-1, 22, 3, 5)],
    attempts: [attempt(-1, 23, 1, 1, 'review'), attempt(0, 0, 0, 5)],
  })
  localStorage.setItem('solfege.theory.v1', data)
  const host = await mount(createElement(MemoryRouter, null, createElement(TheoryReportPage)))
  t.after(() => host.unmount())
  const days = host.queryAll('[aria-label="近七天练习"] button')
  assert.equal(days.length, 7)
  for (let i = 0; i < 6; i++) {
    const expected = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i - 6)
    assert.equal(days[i].textContent.at(-1), '日一二三四五六'[expected.getDay()])
  }
  assert.equal(days[6].getAttribute('aria-pressed'), 'true')
  const detail = () => host.query('[aria-label="近七天练习"] [role="status"]').textContent
  assert.match(detail(), /答对 0\/5 题 · 正确率 0%/)
  await host.click(days[5])
  assert.equal(days[6].getAttribute('aria-pressed'), 'false')
  assert.equal(days[5].getAttribute('aria-pressed'), 'true')
  assert.match(detail(), /答对 4\/6 题 · 正确率 67%/)
  await host.click(days[0])
  assert.match(detail(), /答对 2\/5 题 · 正确率 40%/)
  await host.click(days[1])
  assert.match(detail(), /没有练习记录/)
  assert.equal(localStorage.getItem('solfege.theory.v1'), data)
})
