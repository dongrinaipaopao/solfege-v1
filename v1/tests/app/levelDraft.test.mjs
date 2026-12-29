import assert from 'node:assert/strict'
// 关卡断点续答：草稿读写、校验、结算清除与换关不串。
import test from 'node:test'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { exportBackup, parseBackup, resetLearningData } from './.build/apps/web/src/theory/backup.js'
import { INTERVAL_LEVEL, THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { shuffleOptions, readOrders } from './.build/apps/web/src/theory/optionOrder.js'
import {
  clearLevelDraft,
  LEVEL_DRAFT_KEY,
  LEVEL_DRAFT_VERSION,
  loadLevelDraft,
  pendingLevel,
  saveLevelDraft,
} from './.build/apps/web/src/theory/levelDraft.js'
import { MOCK_DRAFT_KEY } from './.build/apps/web/src/theory/mock.js'
import { TheoryPage } from './.build/apps/web/src/theory/TheoryPage.js'
import { THEORY_STORAGE_KEY } from './.build/apps/web/src/theory/storage.js'
import { mount } from '../challenge/support/react.mjs'

const LEVEL = INTERVAL_LEVEL
const OTHER_LEVEL = THEORY_LEVELS.find(level => level.id !== LEVEL.id)

test('选项顺序是独立排列，拒绝重复、越界与缺题的排列', () => {
  const questions = THEORY_LEVELS.flatMap(level => level.questions)
  const orders = shuffleOptions(questions, () => 0)
  assert.deepEqual(readOrders(orders, questions), orders)
  assert.ok(orders.every(order => order.join() === '1,2,3,0'))
  assert.equal(readOrders(orders.slice(1), questions), undefined)
  for (const broken of [[1, 1, 2, 3], [1, 2, 3, 4]]) {
    assert.equal(readOrders([broken, ...orders.slice(1)], questions), undefined)
  }
})

// 让业务代码与 jsdom 使用同一份浏览器存储。
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
test.beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function writeDraft(value) {
  sessionStorage.setItem(LEVEL_DRAFT_KEY, JSON.stringify(value))
}

function optionButton(host, index) {
  const current = Number(host.text.match(/第 (\d+) \/ 5 题/)[1]) - 1
  const option = LEVEL.questions[current].options[index]
  const button = host.queryAll('button').find(node => /^[ABCD]/.test(node.textContent) && node.textContent.slice(1) === option)
  assert.ok(button, `缺少选项 ${option}`)
  return button
}

test('关卡草稿：写进去能读回来，key 与学习进度、模拟卷草稿分开', () => {
  saveLevelDraft({ levelId: LEVEL.id, answers: { q1: 0, q2: 2 }, index: 2 })

  const raw = JSON.parse(sessionStorage.getItem(LEVEL_DRAFT_KEY))
  assert.equal(raw.version, LEVEL_DRAFT_VERSION)
  assert.equal(raw.levelId, LEVEL.id)
  assert.equal(raw.index, 2)
  assert.deepEqual(raw.answers, { q1: 0, q2: 2 })

  assert.deepEqual(loadLevelDraft(LEVEL.id), {
    version: LEVEL_DRAFT_VERSION,
    levelId: LEVEL.id,
    answers: { q1: 0, q2: 2 },
    index: 2,
  })
  // 三份数据互不混用：进度在 localStorage，模拟卷草稿用自己的 key。
  assert.equal(LEVEL_DRAFT_KEY, 'solfege.theory.level.draft.v1')
  assert.equal(sessionStorage.getItem(MOCK_DRAFT_KEY), null)
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), null)
})

test('关卡草稿：越界下标、无来源题号、重复项逐项丢弃，其它项照常读回', () => {
  const base = { version: LEVEL_DRAFT_VERSION, levelId: LEVEL.id, answers: { q1: 0 }, index: 0 }

  // 越界下标：只丢这一项，同一份草稿里答对的题不受影响。
  writeDraft({ ...base, answers: { q1: LEVEL.questions[0].answer, q2: 9 } })
  assert.deepEqual(loadLevelDraft(LEVEL.id).answers, { q1: LEVEL.questions[0].answer })

  for (const bad of [-1, 1.5, '0', null]) {
    writeDraft({ ...base, answers: { q2: bad } })
    assert.deepEqual(loadLevelDraft(LEVEL.id).answers, {}, `下标 ${String(bad)} 应丢弃`)
  }

  // 无来源题号：题库里没有这道题，丢掉它，别的题保留。
  writeDraft({ ...base, answers: { q1: LEVEL.questions[0].answer, q99: 1 } })
  assert.deepEqual(loadLevelDraft(LEVEL.id).answers, { q1: LEVEL.questions[0].answer })

  // answers 不是对象：当作没答过，草稿仍可用。
  writeDraft({ ...base, answers: [] })
  assert.deepEqual(loadLevelDraft(LEVEL.id).answers, {})

  // 题号越界/非整数：定位到首道未答题，已答的题不丢。
  for (const bad of [LEVEL.questions.length, -1, 0.5, 'nope']) {
    writeDraft({ ...base, answers: { q1: LEVEL.questions[0].answer }, index: bad })
    const draft = loadLevelDraft(LEVEL.id)
    assert.equal(draft.index, 1, '第 1 题已答，应定位到第 2 题')
    assert.deepEqual(draft.answers, { q1: LEVEL.questions[0].answer })
  }

  // 重复题号：JSON.parse 只留最后一个，原始文本里出现两次就整项丢掉。
  sessionStorage.setItem(
    LEVEL_DRAFT_KEY,
    `{"version":${LEVEL_DRAFT_VERSION},"levelId":"${LEVEL.id}","answers":{"q2":0,"q2":1,"q3":2},"index":2}`,
  )
  const deduped = loadLevelDraft(LEVEL.id)
  assert.deepEqual(deduped.answers, { q3: 2 }, '重复题号应丢弃')
  assert.equal(deduped.index, 0, '清理重复项后应回到首道未答题')

  // 题号来源按题库重建：手改的题面内容不会进草稿。
  writeDraft({ ...base, answers: { q1: LEVEL.questions[0].answer }, index: 0 })
  const recovered = loadLevelDraft(LEVEL.id)
  assert.ok(recovered, '有效草稿应能读回')
  assert.deepEqual(Object.keys(recovered.answers), ['q1'])
})

function openLevel() {
  return mount(createElement(MemoryRouter, null, createElement(TheoryPage, { level: LEVEL })))
}

const correctPicks = Object.fromEntries(LEVEL.questions.map(q => [q.id, q.answer]))

test('越界草稿从第三题续答，满分最高 5/5，五条记录可重新导入', async t => {
  const { q1, q2 } = correctPicks
  saveLevelDraft({ levelId: LEVEL.id, answers: { q1, q2 }, index: 99 })
  const host = await openLevel()
  t.after(() => host.unmount())
  assert.match(host.text, /第 3 \/ 5 题/)
  for (const q of LEVEL.questions.slice(2)) {
    await host.click(optionButton(host, q.answer))
    await host.click(q.id === 'q5' ? '看结果' : '下一题')
  }
  assert.match(host.text, /5 \/ 5/)
  assert.doesNotMatch(host.text, /6 \/ 5/)
  const [attempt] = parseBackup(exportBackup()).progress.attempts
  assert.equal(attempt.correct, 5)
  assert.equal(attempt.answers.length, 5)
  assert.equal(new Set(attempt.answers.map(a => a.questionId)).size, 5)
})

test('全部答过的越界草稿回到首题，选项禁用且不能再加分或连击', async t => {
  saveLevelDraft({ levelId: LEVEL.id, answers: correctPicks, index: LEVEL.questions.length - 1 })
  assert.equal(loadLevelDraft(LEVEL.id).index, LEVEL.questions.length - 1, '有效末题反馈应恢复')
  saveLevelDraft({ levelId: LEVEL.id, answers: correctPicks, index: -1 })
  const host = await openLevel()
  t.after(() => host.unmount())
  assert.match(host.text, /第 1 \/ 5 题/)
  for (const i of LEVEL.questions[0].options.keys()) {
    const button = optionButton(host, i)
    assert.equal(button.disabled, true)
    await host.click(button)
  }
  await host.click('看结果')
  const [attempt] = parseBackup(exportBackup()).progress.attempts
  assert.equal(attempt.correct, 5)
  assert.equal(attempt.maxCombo, 5)
  assert.equal(attempt.answers.length, 5)
})

test('非连续草稿跳过已答题，补齐缺题才结算', async t => {
  const { q1, q3, q5 } = correctPicks
  saveLevelDraft({ levelId: LEVEL.id, answers: { q1, q3, q5 }, index: 0 })
  const host = await openLevel()
  t.after(() => host.unmount())
  assert.match(host.text, /第 2 \/ 5 题/)
  await host.click(optionButton(host, correctPicks.q2))
  await host.click('下一题')
  assert.match(host.text, /第 4 \/ 5 题/)
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), null)
  await host.click(optionButton(host, correctPicks.q4))
  await host.click('看结果')
  assert.equal(parseBackup(exportBackup()).progress.attempts[0].correct, 5)
})

test('清空学习数据后再进关回到概念页', async t => {
  saveLevelDraft({ levelId: LEVEL.id, answers: { q1: 0 }, index: 1 })
  resetLearningData()
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null)
  const host = await openLevel()
  t.after(() => host.unmount())
  assert.match(host.text, /开始 5 题/)
  assert.doesNotMatch(host.text, /已恢复/)
})

test('第一次答错消耗护盾，刷新与连续作答的连击和实际入账相同', async () => {
  async function play(refresh) {
    localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify({ members: ['pitch'] }))
    let host = await openLevel()
    try {
      await host.click('开始 5 题')
      for (const [i, q] of LEVEL.questions.entries()) {
        const wrong = i === 1 || i === 3
        await host.click(optionButton(host, wrong ? (q.answer + 1) % q.options.length : q.answer))
        if (i === 1) assert.match(host.text, /保住了连击/)
        if (i === 2) assert.match(host.text, /连击 ×2/)
        if (i === 3) assert.doesNotMatch(host.text, /保住了连击/)
        await host.click(i === 4 ? '看结果' : '下一题')
        if (refresh && i === 1) {
          assert.equal(loadLevelDraft(LEVEL.id).shieldUsed, true)
          await host.unmount()
          host = await openLevel()
        }
      }
      const { points, attempts: [attempt] } = parseBackup(exportBackup()).progress
      assert.equal(attempt.maxCombo, 2)
      assert.equal(attempt.points, points)
      return points
    } finally {
      await host.unmount()
    }
  }
  const uninterrupted = await play(false)
  assert.equal(uninterrupted, 8)
  assert.equal(await play(true), uninterrupted)
})

test('转义与明文等价题号重复时只丢该题，单独转义的题号仍可读', () => {
  const raw = JSON.stringify({ version: LEVEL_DRAFT_VERSION, levelId: LEVEL.id, index: 0,
    answers: {}, extra: { q2: 0 } })
  sessionStorage.setItem(LEVEL_DRAFT_KEY, raw.replace('{}', '{"q1":1,"q\\u0031":2,"q\\u0032":0}'))
  assert.deepEqual(loadLevelDraft(LEVEL.id).answers, { q2: 0 })
})

test('关卡草稿：换关卡不串，一个 key 只留当前关', () => {
  saveLevelDraft({ levelId: LEVEL.id, answers: { q1: 1 }, index: 1 })
  assert.equal(loadLevelDraft(OTHER_LEVEL.id), null, '别的关卡读不到旧关草稿')
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null, '切关时旧关草稿先清掉')

  saveLevelDraft({ levelId: OTHER_LEVEL.id, answers: { q2: 3 }, index: 0 })
  const other = loadLevelDraft(OTHER_LEVEL.id)
  assert.ok(other)
  assert.equal(other.levelId, OTHER_LEVEL.id)
  assert.deepEqual(other.answers, { q2: 3 })

  // 反过来再读旧关：既读不到别的关的答案，也不会把当前草稿留给下一关。
  assert.equal(loadLevelDraft(LEVEL.id), null)
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null)
})

test('关卡草稿：损坏 JSON、版本不符、隐私模式抛错都降级为空草稿', () => {
  sessionStorage.setItem(LEVEL_DRAFT_KEY, '{not json')
  assert.equal(loadLevelDraft(LEVEL.id), null, '损坏 JSON 应降级')

  sessionStorage.setItem(LEVEL_DRAFT_KEY, 'null')
  assert.equal(loadLevelDraft(LEVEL.id), null, 'null 应降级')

  sessionStorage.setItem(LEVEL_DRAFT_KEY, '"q1"')
  assert.equal(loadLevelDraft(LEVEL.id), null, '非对象应降级')

  writeDraft({ version: LEVEL_DRAFT_VERSION + 1, levelId: LEVEL.id, answers: { q1: 0 }, index: 0 })
  assert.equal(loadLevelDraft(LEVEL.id), null, '版本不符整份丢弃')

  writeDraft({ levelId: LEVEL.id, answers: { q1: 0 }, index: 0 })
  assert.equal(loadLevelDraft(LEVEL.id), null, '缺 version 整份丢弃')

  // 隐私模式：sessionStorage 读写抛错时不崩，退化成一次性作答。
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    get() {
      throw new Error('SecurityError')
    },
  })
  try {
    assert.equal(loadLevelDraft(LEVEL.id), null)
    assert.doesNotThrow(() => saveLevelDraft({ levelId: LEVEL.id, answers: { q1: 0 }, index: 0 }))
    assert.doesNotThrow(() => clearLevelDraft())
  } finally {
    Object.defineProperty(globalThis, 'sessionStorage', original)
  }
})

test('关卡页：做 3 题刷新后题目与所选项都在，交卷后草稿清空', async t => {
  const first = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: LEVEL })),
  )
  await first.click('开始 5 题')

  const picks = []
  for (let index = 0; index < 3; index += 1) {
    const pick = LEVEL.questions[index].answer
    picks.push(pick)
    await first.click(optionButton(first, pick))
    if (index < 2) await first.click('下一题')
  }
  // 停在第 3 题，草稿记住题号与三个选项。
  const saved = loadLevelDraft(LEVEL.id)
  assert.equal(saved.index, 2)
  assert.equal(Object.keys(saved.answers).length, 3)
  await first.unmount()

  // 模拟刷新：组件重新挂载，从 sessionStorage 恢复。
  const resumed = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: LEVEL })),
  )
  t.after(async () => {
    await resumed.unmount()
  })
  assert.match(resumed.text, /已恢复上次未答完的作答/)
  assert.ok(resumed.text.includes('第 3 / 5 题'), '应回到第 3 题')
  assert.ok(resumed.text.includes('答对了'), '所选项的作答反馈还在')
  const restored = optionButton(resumed, picks[2])
  assert.equal(restored.disabled, true, '所选项应保持选中且不可再改')
  assert.match(restored.className, /bg-primary/, '所选项高亮')

  await resumed.click('下一题')
  for (let index = 3; index < LEVEL.questions.length; index += 1) {
    await resumed.click(optionButton(resumed, LEVEL.questions[index].answer))
    await resumed.click(index + 1 < LEVEL.questions.length ? '下一题' : '看结果')
  }
  assert.ok(resumed.text.includes('5 / 5'), '恢复后接着答完，仍是 5 / 5')
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null, '结算后草稿清空')
  assert.equal(loadLevelDraft(LEVEL.id), null)
})

test('关卡页：换关卡不继承上一关的作答', async t => {
  const before = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: LEVEL })),
  )
  await before.click('开始 5 题')
  await before.click(optionButton(before, LEVEL.questions[0].answer))
  assert.ok(loadLevelDraft(LEVEL.id), '上一关有草稿')
  await before.unmount()

  const next = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: OTHER_LEVEL })),
  )
  t.after(async () => {
    await next.unmount()
  })
  assert.doesNotMatch(next.text, /已恢复上次未答完的作答/, '新关卡不该弹恢复提示')
  assert.ok(next.text.includes('开始 5 题'), '换关回到概念页')
  assert.ok(loadLevelDraft(LEVEL.id), '只预览另一张概念卡保留原草稿')
  await next.click('开始 5 题')
  assert.ok(next.text.includes('会清除上一关的草稿'))
  await next.click('留在这里')
  assert.ok(loadLevelDraft(LEVEL.id), '取消换关仍可续答')
  await next.click('开始 5 题')
  await next.click('换到本关')
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null, '旧关草稿被清掉')
  assert.ok(next.text.includes('第 1 / 5 题'))
})

test('关卡页：sessionStorage 抛错时照常进关，不白屏', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    get() {
      throw new Error('SecurityError')
    },
  })
  try {
    const host = await mount(
      createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: LEVEL })),
    )
    t.after(async () => {
      await host.unmount()
    })
    assert.ok(host.text.includes('开始 5 题'), '隐私模式仍能进关')
    await host.click('开始 5 题')
    await host.click(optionButton(host, LEVEL.questions[0].answer))
    assert.ok(host.text.includes('答对了'), '隐私模式下照常答题')
  } finally {
    Object.defineProperty(globalThis, 'sessionStorage', original)
  }
})

test('关卡页：结算后重进同一关不会恢复旧答案', async t => {
  const first = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: LEVEL })),
  )
  await first.click('开始 5 题')
  for (let index = 0; index < LEVEL.questions.length; index += 1) {
    await first.click(optionButton(first, LEVEL.questions[index].answer))
    await first.click(index + 1 < LEVEL.questions.length ? '下一题' : '看结果')
  }
  assert.ok(first.text.includes('5 / 5'))
  assert.equal(sessionStorage.getItem(LEVEL_DRAFT_KEY), null, '结算即清草稿')
  await first.unmount()

  // 再进同一关：不能把上一轮交卷的答案恢复出来。
  const again = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: LEVEL })),
  )
  t.after(async () => {
    await again.unmount()
  })
  assert.doesNotMatch(again.text, /已恢复上次未答完的作答/)
  assert.ok(again.text.includes('开始 5 题'), '重进回到概念页')
  assert.ok(!again.text.includes('答对了'))
})

test('进度空间不足时不显示奖励到账，保留已答草稿供重试', async t => {
  saveLevelDraft({ levelId: LEVEL.id, answers: correctPicks, index: 4 })
  const host = await openLevel()
  t.after(() => host.unmount())
  const proto = Object.getPrototypeOf(localStorage)
  const original = proto.setItem
  t.mock.method(proto, 'setItem', function (key, value) {
    if (key === THEORY_STORAGE_KEY) throw new Error('quota')
    return original.call(this, key, value)
  })
  await host.click('看结果')
  assert.match(host.text, /本次成绩未保存/)
  assert.match(host.text, /未入账/)
  assert.ok(loadLevelDraft(LEVEL.id))
  assert.equal(localStorage.getItem(THEORY_STORAGE_KEY), null)
  t.mock.restoreAll()
  await host.click('重新保存成绩')
  assert.doesNotMatch(host.text, /未入账|重新保存成绩/)
  assert.equal(loadLevelDraft(LEVEL.id), null)
  assert.equal(JSON.parse(localStorage.getItem(THEORY_STORAGE_KEY)).attempts.length, 1)
})

test('第一题未作答就使用提示也可续答，排除项与剩余次数跨题、跨刷新保留', async t => {
  localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify({ upgrades: { instrument: 2 } }))
  const first = await openLevel()
  await first.click('开始 5 题')
  await first.click('排除一个错误选项')
  assert.equal(pendingLevel().id, LEVEL.id)
  const choices = host => host.queryAll('.answer-option').map(node => node.textContent)
  const shown = choices(first)
  assert.equal(shown.length, 3)
  await first.unmount()
  const again = await openLevel()
  assert.deepEqual(choices(again), shown)
  assert.match(again.text, /剩 1 次/)
  await again.click(optionButton(again, LEVEL.questions[0].answer))
  await again.click('下一题')
  assert.equal(choices(again).length, 4)
  await again.click('排除一个错误选项')
  await again.unmount()
  const last = await openLevel()
  t.after(() => last.unmount())
  assert.doesNotMatch(last.text, /排除一个错误选项/)
  assert.equal(choices(last).length, 3)
  assert.ok(optionButton(last, LEVEL.questions[1].answer))
  assert.deepEqual(loadLevelDraft(LEVEL.id).hints, ['q1', 'q2'])
})

test('过期或无效的提示不能藏起已选答案，也不能替未到的题预扣次数', () => {
  const wrong = LEVEL.questions[0].answer === 0 ? 1 : 0
  const draft = { levelId: LEVEL.id, index: 0, answers: { q1: wrong } }
  for (const hints of [['q1', 'q4'], [null, 'bad-id'], 'q1', ['q1', 'q1', 'q1']]) {
    saveLevelDraft({ ...draft, hints })
    assert.equal(loadLevelDraft(LEVEL.id).hints, undefined)
    assert.deepEqual(loadLevelDraft(LEVEL.id).answers, draft.answers)
  }
})

test('草稿空间用满仍能恢复已有反馈，写入失败留在本页，成功后取消提醒', async t => {
  const existing = { levelId: LEVEL.id, answers: { q1: correctPicks.q1 }, index: 0 }
  saveLevelDraft(existing)
  const proto = Object.getPrototypeOf(sessionStorage)
  t.mock.method(proto, 'setItem', () => { throw new Error('quota') })
  const host = await openLevel()
  t.after(() => host.unmount())
  assert.match(host.text, /已恢复上次未答完的作答/)
  await host.click('下一题')
  assert.match(host.query('[role="alert"]').textContent, /未存入草稿/)
  assert.equal(loadLevelDraft(LEVEL.id).index, 0)
  t.mock.restoreAll()
  await host.click(optionButton(host, LEVEL.questions[1].answer))
  assert.equal(host.query('[role="alert"]'), null)
  assert.equal(loadLevelDraft(LEVEL.id).index, 1)
})

test('关卡页：草稿全项无效时回到概念页，不白屏', async t => {
  sessionStorage.setItem(
    LEVEL_DRAFT_KEY,
    JSON.stringify({ version: LEVEL_DRAFT_VERSION, levelId: LEVEL.id, answers: { q9: 1, q8: 9 }, index: 0 }),
  )
  const host = await mount(
    createElement(MemoryRouter, { initialEntries: ['/theory'] }, createElement(TheoryPage, { level: LEVEL })),
  )
  t.after(async () => {
    await host.unmount()
  })
  assert.ok(host.text.includes('开始 5 题'), '没有可恢复内容就走概念页')
  assert.doesNotMatch(host.text, /已恢复上次未答完的作答/)
})
