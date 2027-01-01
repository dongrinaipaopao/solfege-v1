import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const progress = 'solfege.theory.v1'
const library = 'solfege.theory.custom.v1'
const btn = (p: Page, name: RegExp | string) => p.getByRole('button', { name, exact: typeof name === 'string' })
const snapshot = (p: Page) => p.evaluate(([p, l]) => [localStorage.getItem(p), localStorage.getItem(l),
  JSON.stringify(sessionStorage)], [progress, library])

async function seed(page: Page) {
  await page.goto('/')
  await page.evaluate(([p, l]) => {
    const q = { id: 'first', prompt: '图中的两音构成什么音程？', options: ['大三度', '小三度'],
      answer: 0, explanation: '两个音相隔四个半音。', image: '../retired-score.svg' }
    const text = { id: 'second', prompt: '大三度有几个半音？', options: ['四个半音', '三个半音'],
      answer: 0, explanation: '大三度包含四个半音。' }
    const level = { id: 'custom-interval', title: '合唱训练', chapter: '音程', index: 1, knowledgePoint: '音程识别',
      concept: { definition: '比较音的距离', points: [], pitfalls: [], example: '' }, questions: [q, text] }
    localStorage.setItem(l, JSON.stringify([level]))
    localStorage.setItem(p, JSON.stringify({ points: 17, bestStars: { [level.id]: 1 }, attempts: [{
      levelId: level.id, correct: 0, total: 2, points: 0, stars: 0, maxCombo: 0, finishedAt: new Date().toISOString(),
      answers: level.questions.map(item => ({ questionId: item.id, correct: false })),
    }], members: [], upgrades: {} }))
  }, [progress, library])
}

test('旧题缺图时首页和报告推荐可练关卡，同一关的正常错题可独立订正', async ({ page }) => {
  await seed(page)
  await page.reload()
  await expect(page.getByRole('link', { name: '开始今日一练' })).toHaveAttribute('href', '/theory/theory-notation-01')
  await page.goto('/theory/report')
  await expect(page.getByRole('link', { name: /下一步练/ })).toHaveAttribute('href', '/theory/theory-notation-01')
  await expect(page.getByText(/最弱知识点/)).toContainText('合唱训练')
  await page.goto('/theory/review')
  await expect(page.getByText(/1 道自编题的谱例不可用/)).toBeVisible()
  await btn(page, '只练错题').click()
  await expect(page.getByText('第 1 / 1 题')).toBeVisible()
  await btn(page, /四个半音/).click()
  await btn(page, '完成复习').click()
  await expect(page.getByText(/1 道自编题的谱例不可用/)).toBeVisible()
  await expect(btn(page, '只练错题')).toHaveCount(0)
  const data = JSON.parse((await snapshot(page))[0]!)
  expect(data.points).toBe(17)
  expect(data.attempts[1].answers).toEqual([{ questionId: 'second', correct: true }])
})

test('缺图可在手机上选图并另存，修订副本不继承旧成绩，也不会改写原题和 CSV', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 })
  const requests: string[] = []
  page.on('request', req => { if (req.url().includes('retired-score')) requests.push(req.url()) })
  await seed(page)
  await page.goto('/theory/review')
  const before = await snapshot(page)
  await page.getByRole('link', { name: '去修订谱例' }).click()
  await page.locator('#csv-text').fill('我还没填好的 CSV')
  await btn(page, /修订合唱训练/).click()
  await btn(page, '选择谱例').click()
  const shelf = page.getByRole('dialog', { name: '内置谱例' })
  await shelf.getByRole('button', { name: '选用 interval-third.svg' }).click()
  await expect(shelf).toHaveCount(0)
  await expect(btn(page, '更换谱例')).toBeFocused()
  await btn(page, '预览修订版').click()
  await expect(page.getByText(/合唱训练 · 修订版/).first()).toBeVisible()
  expect(await snapshot(page)).toEqual(before)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(audit.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  await btn(page, '另存修订版').click()
  await expect(page.locator('#csv-text')).toHaveValue('我还没填好的 CSV')
  const [record, libraryAfter, session] = await snapshot(page)
  const [old, next] = JSON.parse(libraryAfter!)
  expect(old).toEqual(JSON.parse(before[1]!)[0])
  expect(next.questions[0].image).toBe('interval-third.svg')
  expect(next.id).toBe('custom-interval-2')
  expect(record).toBe(before[0])
  expect(session).toBe(before[2])
  await page.getByRole('link', { name: '练习修订版' }).click()
  await btn(page, /开始 2 题/).click()
  await expect(page.getByRole('img', { name: '谱例' })).toBeVisible()
  await btn(page, /大三度/).click()
  await expect(btn(page, '下一题')).toBeEnabled()
  expect(requests).toEqual([])
  await page.goto('/theory/custom-interval')
  await expect(btn(page, /开始 2 题/)).toHaveCount(0)
  await expect(page.getByRole('link', { name: '去修订谱例' })).toBeVisible()
  expect((await snapshot(page))[0]).toEqual(before[0])
})

test('确认修订前其他标签页删除了原题，不会把旧关或新副本写回', async ({ page }) => {
  await seed(page)
  await page.goto('/theory/import')
  await btn(page, /修订合唱训练/).click()
  await btn(page, '选择谱例').click()
  await btn(page, '选用 interval-third.svg').click()
  await btn(page, '预览修订版').click()
  const another = await page.context().newPage()
  await another.goto('/theory/import')
  await btn(another, '删除').click()
  await expect(btn(page, '删除')).toHaveCount(0)
  const confirm = btn(page, '另存修订版')
  if (await confirm.count()) await confirm.click()
  await expect(page.getByRole('alert')).toContainText('变化')
  expect(JSON.parse((await snapshot(page))[1]!)).toEqual([])
})

test('多张图要分别选，取消恢复焦点，空间不足保留预览，可直接重试且不造重复副本', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await seed(page)
  await page.evaluate(key => {
    const rows = JSON.parse(localStorage.getItem(key)!)
    rows[0].concept.image = 'old-concept.svg'
    localStorage.setItem(key, JSON.stringify(rows))
  }, library)
  await page.goto('/theory/import')
  const origin = btn(page, /修订合唱训练/)
  const view = btn(page, '预览修订版')
  const choose = async () => {
    await btn(page, '选择谱例').first().click()
    await btn(page, '选用 interval-third.svg').click()
  }
  await origin.click()
  await btn(page, '取消').click()
  await expect(origin).toBeFocused()
  await origin.click()
  await choose()
  await expect(view).toBeDisabled()
  await choose()
  await view.click()
  await btn(page, '返回修改').click()
  await expect(btn(page, '更换谱例')).toHaveCount(2)
  await view.click()
  const before = await snapshot(page)
  await page.evaluate(key => {
    const native = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        Storage.prototype.setItem = native
        throw new DOMException('已满', 'QuotaExceededError')
      }
      native.call(this, name, value)
    }
  }, library)
  await btn(page, '另存修订版').click()
  await expect(page.getByRole('alert')).toContainText('未能保存题库')
  expect(await snapshot(page)).toEqual(before)
  await btn(page, '另存修订版').click()
  const next = await snapshot(page)
  expect(JSON.parse(next[1]!)).toHaveLength(2)
  await origin.click()
  await choose()
  await choose()
  await view.click()
  await btn(page, '使用已有副本').click()
  expect(await snapshot(page)).toEqual(next)
})

test('批量校验时只挂载展开的题图，收起后仍可导入完整题库', async ({ page }) => {
  await page.goto('/theory/import')
  const header = 'level_id,level_title,prompt,option_a,option_b,answer,explanation,image'
  const rows = Array.from({ length: 320 }, (_, i) =>
    ['score-' + Math.floor(i / 8), '谱例检查', '图中两音构成什么音程？', '大三度', '小三度', 'A',
      '相隔四个半音。', 'interval-third.svg'].join(','))
  await page.locator('#csv-text').fill([header, ...rows].join('\n'))
  await btn(page, '校验并预览').click()
  const panel = page.getByRole('region', { name: '题库预览' })
  await expect(panel.locator('summary')).toHaveCount(40)
  const images = panel.locator('img')
  expect(await images.count()).toBe(0)
  await panel.locator('summary').first().click()
  await expect(images).toHaveCount(8)
  await expect(images.first()).toBeVisible()
  await panel.locator('summary').first().click()
  await expect(images).toHaveCount(0)
  await btn(page, '导入这 320 题').click()
  await expect(page.locator('.import-shelf .shelf-row')).toHaveCount(40)
  expect(JSON.parse((await snapshot(page))[1]!).flatMap((l: any) => l.questions)).toHaveLength(320)
})
