import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { correctTriad, missTriad } from './triads'

const key = 'solfege.theory.v1'
const morning = (day: number) => new Date(2026, 11, day, 10)
const progress = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)

async function seed(page: Page, due: boolean) {
  await page.clock.setFixedTime(morning(28))
  await page.goto('/')
  const attempts = []
  for (const [index, levelId] of ['theory-interval-01', 'theory-chord-01'].entries()) {
    for (const correct of due ? [false, true] : [false]) {
      attempts.push({
        levelId, total: 5, correct: correct ? 5 : 0, stars: correct ? 3 : 0, points: 0, maxCombo: 0,
        answers: Array.from({ length: 5 }, (_, i) => ({ questionId: 'q' + (i + 1), correct })),
        finishedAt: morning(20 + index * 2 + Number(correct)).toISOString(),
      })
    }
  }
  await page.evaluate(({ key, attempts }) => localStorage.setItem(key, JSON.stringify({
    points: 20, members: [], upgrades: {}, bestStars: {}, attempts,
  })), { key, attempts })
  await page.goto('/theory/review')
}

async function checkReading(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
}

test('隔天回顾：跨年后从首页、报告都能找到，先答后看，不重复发来信或奖励', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.clock.setFixedTime(morning(31))
  await missTriad(page)
  await correctTriad(page)
  await page.getByRole('button', { name: '这次跳过' }).click()
  await expect(page.getByText('明天', { exact: true })).toHaveAttribute('datetime', '2027-01-01')
  const initial = await progress(page)
  await page.goto('/')
  await expect(page.getByRole('link', { name: /隔天回顾/ })).toHaveCount(0)
  await page.clock.setFixedTime(morning(32))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('link', { name: /隔天回顾.*1 题/ }).click()
  await expect(page.getByRole('button', { name: /开始回顾/ })).toBeVisible()
  await page.getByRole('link', { name: '查看学习报告' }).click()
  await page.getByRole('link', { name: /隔天回顾 1 题/ }).click()
  await expect(page.getByText(/大三和弦/)).toHaveCount(0)
  await page.getByText('隔天回顾怎么安排？').click()
  await checkReading(page)
  await page.getByRole('button', { name: '开始回顾 · 1 题' }).click()
  await expect(page.getByRole('heading', { name: /隔天回顾/ })).toBeFocused()
  await expect(page.getByText(/正确答案/)).toHaveCount(0)
  const choice = page.getByRole('button', { name: /大三和弦/ })
  await expect(choice).toBeEnabled()
  await page.keyboard.press((await choice.getAttribute('aria-keyshortcuts'))!)
  await expect(page.getByRole('status')).toContainText('过 2 天')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.getByText('本组答对 1/1')).toBeVisible()
  await expect(page.getByText('小汐来信')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('1 月 3 日')).toHaveAttribute('datetime', '2027-01-03')
  const after = await progress(page)
  expect(after.attempts).toHaveLength(initial.attempts.length + 1)
  expect(after.bestStars).toEqual(initial.bestStars)
  expect(after.points).toBe(initial.points)
})

test('错题本分章与单练保留遮答，整章只练当前筛选，退出不丢其他章', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await seed(page, false)
  await page.getByRole('button', { name: '展开更多 · 还有 2 题' }).click()
  await expect(page.getByRole('article')).toHaveCount(10)
  const filter = page.getByRole('combobox', { name: '按章节筛选' })
  await filter.selectOption('interval')
  await page.getByRole('button', { name: '遮住答案' }).click()
  await expect(page.getByText(/正确答案/)).toHaveCount(0)
  await page.getByRole('button', { name: '看答案与解析' }).first().click()
  await expect(page.getByText(/正确答案/)).toHaveCount(1)
  await checkReading(page)
  await page.getByRole('button', { name: '只练这题' }).first().click()
  await expect(page.getByText('第 1 / 1 题')).toBeVisible()
  await page.getByRole('button', { name: /大三度/ }).click()
  await page.getByRole('button', { name: '完成复习' }).click()
  await expect(filter).toHaveValue('interval')
  await expect(page.getByText(/正确答案/)).toHaveCount(0)
  await page.getByRole('button', { name: '只练本章' }).click()
  await expect(page.getByText('第 1 / 4 题')).toBeVisible()
  await page.getByRole('button', { name: '回错题本' }).click()
  await filter.selectOption('chord')
  await expect(page.getByRole('article')).toHaveCount(5)
})

test('隔天回顾：每组不超过五题，答错重新收录。另一标签页已处理的题不能重复记', async ({ page, context }) => {
  await seed(page, true)
  const other = await context.newPage()
  await other.clock.setFixedTime(morning(28))
  await other.goto('/theory/review')
  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: '开始回顾 · 5 题' }).click()
    await expect(tab.getByText('第 1 / 5 题')).toBeVisible()
  }
  await page.getByRole('button', { name: /小三度/ }).click()
  await expect(page.getByRole('status')).toContainText('已放回待订正')
  await other.getByRole('button', { name: /大三度/ }).click()
  await expect(other.getByRole('status')).toContainText('未保存')
  await page.getByRole('button', { name: '回错题本' }).click()
  await expect(page.getByText(/今天还有 9 题/)).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  expect((await progress(page)).attempts).toHaveLength(5)
})

test('校时后提前触发的刷新不能吞掉次日回顾，连续两次跨日仍按当地日期处理', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 23, 52) })
  await missTriad(page)
  await correctTriad(page)
  await page.getByRole('button', { name: '这次跳过' }).click()
  await expect(page.getByText('明天', { exact: true })).toHaveAttribute('datetime', '2027-01-01')
  const before = await progress(page)
  await page.clock.setSystemTime(new Date(2026, 11, 31, 23, 49))
  await page.clock.fastForward(9 * 60_000)
  await expect(page.getByRole('button', { name: /开始回顾/ })).toHaveCount(0)
  await page.clock.fastForward(3 * 60_000)
  await expect(page.getByRole('button', { name: '开始回顾 · 1 题' })).toBeVisible()
  expect(await progress(page)).toEqual(before)
  await page.getByRole('button', { name: '开始回顾 · 1 题' }).click()
  await page.getByRole('button', { name: /大三和弦/ }).click()
  await page.keyboard.press('Enter')
  await expect(page.locator('time[datetime="2027-01-03"]')).toHaveText('1 月 3 日')
  await page.clock.fastForward(24 * 60 * 60_000)
  await expect(page.locator('time[datetime="2027-01-03"]')).toHaveText('明天')
  expect((await progress(page)).attempts).toHaveLength(before.attempts.length + 1)
})
