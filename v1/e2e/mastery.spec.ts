import AxeBuilder from '@axe-core/playwright'
import { test, expect, type Page } from '@playwright/test'

const key = 'solfege.theory.v1'
const state = (page: Page) => page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])
const load = async (page: Page) => {
  await page.goto('/')
  await page.evaluate(key => {
    const old = (levelId: string, correct: number, total: number) => ({
      levelId, correct, total, answers: [], stars: 0, maxCombo: 0, points: 0, finishedAt: new Date().toISOString(),
    })
    localStorage.setItem(key, JSON.stringify({
      points: 0, bestStars: {}, members: [], upgrades: {},
      attempts: [old('theory-notation-01',26,29),old('theory-interval-01',4,5)],
    }))
  }, key)
  await page.goto('/theory/report')
}

test('九成线下的记录不提前显示掌握，七天图数字不叠行，试算可键盘操作且不会记入成绩', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await load(page)
  const before = await state(page)
  const level = page.locator('.report-levels a[href="/theory/theory-notation-01"]')
  await expect(level).toContainText('89.7%')
  await expect(page.locator('.report-chapter[data-chapter="notation"] summary')).toContainText('已掌握 0/8')
  const number = page.locator('.week-bar b').first()
  await expect(number).toHaveText('34')
  expect(await number.evaluate(node => {
    const rect = document.createRange()
    rect.selectNodeContents(node)
    return rect.getClientRects().length
  })).toEqual(1)
  const button = page.getByRole('button', { name: '掌握度试算' })
  await button.click()
  const modal = page.getByRole('dialog', { name: '掌握度试算' })
  const select = modal.getByRole('combobox')
  await expect(select).toHaveValue('theory-interval-01')
  await expect(modal).toContainText('9/10')
  await expect(modal).toContainText('90%')
  const range = modal.getByRole('slider')
  await range.press('ArrowLeft')
  await expect(modal).toContainText('8/10')
  await expect(modal).toContainText('80%')
  await select.selectOption('theory-notation-01')
  await expect(modal).toContainText('26/29')
  await expect(modal).toContainText('31/34')
  await modal.getByRole('button', { name: '少答对一题' }).click()
  await expect(modal).toContainText('30/34')
  await expect(range).toHaveAttribute('aria-valuetext', '答对 4 题，共 5 题')
  await expect(page.locator('.report-total')).toContainText('34')
  expect(await modal.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
  expect(violations.map(v => v.id)).toEqual([])
  await page.setViewportSize({ width: 568, height: 320 })
  await expect(range).toBeInViewport({ ratio: 1 })
  await expect(modal.getByRole('link', {name:'去练这一关'})).toBeInViewport({ ratio: 1 })
  expect(await modal.getByRole('button').evaluateAll(nodes => nodes.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(button).toBeFocused()
  expect(await state(page)).toEqual(before)
  await page.goto('/')
  await expect(page.locator('a.level-tile[href="/theory/theory-notation-01"]')).toHaveAttribute('data-mastered','false')
})

test('报告优先回到未答完的关卡，试算别的关卡或跳到备份区不会换掉草稿', async ({page}) => {
  await load(page)
  await page.goto('/theory/theory-notation-01')
  await page.getByRole('button', {name:/开始 5 题/}).click()
  await page.getByRole('button', {name:/G 谱号/}).click()
  await page.getByRole('button', {name:'下一题'}).click()
  await page.goto('/theory/report')
  const before=await state(page)
  await expect(page.locator('.report-next')).toContainText('继续上次练习')
  await expect(page.locator('.report-next')).toContainText('谱号与音符')
  await page.getByRole('button',{name:'掌握度试算'}).click()
  await page.getByRole('slider').press('Home')
  await page.getByRole('button',{name:'关闭试算'}).click()
  await page.getByRole('link',{name:'备份与恢复'}).click()
  await expect(page.locator('#learning-backup-title')).toBeFocused()
  expect(await state(page)).toEqual(before)
  await page.locator('.report-next').click()
  await expect(page.getByText('第 2 / 5 题',{exact:true})).toBeVisible()
})

test('试算跟随另页订正更新，清空所有进度后不显示过期结果', async ({ page, context }) => {
  const other = await context.newPage()
  await load(page)
  await other.goto('/theory/report')
  await page.getByRole('button',{name:'掌握度试算'}).click()
  await page.getByRole('combobox').selectOption('theory-notation-01')
  await other.evaluate(key => {
    const local=JSON.parse(localStorage.getItem(key)!)
    local.attempts[0].total=30
    local.attempts[0].correct=27
    localStorage.setItem(key,JSON.stringify(local))
  },key)
  await expect(page.getByRole('dialog')).toContainText('27/30')
  await other.getByRole('button',{name:'清空本机数据'}).click()
  await other.getByRole('button',{name:'确认清空'}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('还没有练习记录。')).toBeVisible()
})
