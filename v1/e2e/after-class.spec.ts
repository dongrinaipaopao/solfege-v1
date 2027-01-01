import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const room = '/theory/room'
const entry = (page: Page) => page.getByRole('button', { name: /课后答疑/ }).first()
const dialog = (page: Page) => page.getByRole('dialog', { name: '课后答疑' })
const save = (page: Page) => page.evaluate(() => [
  localStorage.getItem('solfege.theory.v1'),
  sessionStorage.getItem('solfege.theory.level.draft.v1'),
  sessionStorage.getItem('solfege.theory.mock.draft.v1'),
])

async function delivered(page: Page, levelId = 'theory-interval-01') {
  await page.goto(room)
  await page.getByRole('list', { name: '今日学员订单' }).waitFor()
  await page.evaluate(levelId => {
    const key = 'solfege.theory.v1'
    const progress = JSON.parse(localStorage.getItem(key)!)
    const { studio } = progress
    const order = studio.orders[0]
    Object.assign(order, { levelId, delivered: true, paid: order.reward })
    studio.album = { [order.student]: 1 }
    studio.delivered = 1
    progress.attempts = [{
      levelId, points: 6, stars: 2, correct: 4, total: 5, maxCombo: 4, finishedAt: order.issuedAt,
      answers: Array.from({ length: 5 }, (_, i) => ({ questionId: 'q' + (i + 1), correct: i !== 0 })),
    }]
    localStorage.setItem(key, JSON.stringify(progress))
  }, levelId)
  await page.reload()
  await page.getByRole('list', { name: '今日学员订单' }).waitFor()
}

test('备课交付后才可答疑，先讲备课错题，核对后可听示范，讲完不改进度或草稿', async ({ page }) => {
  await page.goto(room)
  const btn = (name: RegExp) => page.getByRole('button', { name }).first()
  await page.getByRole('link', { name: /去备课/ }).first().click()
  await btn(/开始 5 题/).click()
  for (const [index, name] of [/F 谱号/, /中央 C/, /升高半音/, /4 个/, /2 个/].entries()) {
    await btn(name).click()
    await btn(index === 4 ? /看结果/ : /下一题/).click()
  }
  await page.getByRole('link', { name: /回琴房交付/ }).click()
  await expect(entry(page)).toHaveCount(0)
  await btn(/交付给/).click()
  await expect(btn(/读.*的来信/)).toBeVisible()
  const before = await save(page)
  await entry(page).click()
  const panel = dialog(page)
  await expect(panel.getByText('高音谱号又叫什么谱号？')).toBeVisible()
  await expect(panel.getByText(/螺旋圈住第二线/)).toHaveCount(0)
  await expect(panel.getByRole('button', { name: '听本课示范' })).toHaveCount(0)
  const prompts = new Set()
  for (let i = 0; i < 3; i++) {
    prompts.add(await panel.locator('.class-prompt').textContent())
    const picked = await panel.locator('[data-picked="true"]').innerText()
    await panel.getByRole('button', { name: i ? '再想想' : '选对了' }).click()
    if (!i) {
      await expect(panel.getByText(/螺旋圈住第二线/)).toBeVisible()
      await expect(panel.locator('.class-result')).toContainText(picked.includes('G 谱号') ? '判断正确' : '一起再看')
      await panel.getByRole('button', { name: '听本课示范' }).click()
      await expect(page.getByRole('button', { name: '关闭声音示范' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel.getByRole('button', { name: '听本课示范' })).toBeFocused()
    }
    await panel.getByRole('button', { name: i === 2 ? '结束答疑' : '下一题' }).click()
  }
  expect(prompts.size).toBe(3)
  await expect(panel).toHaveCount(0)
  await expect(entry(page)).toBeFocused()
  expect(await save(page)).toEqual(before)
})

test('纸上谱例可见，320 像素屏答疑和讲解无横溢，无障碍检查通过，跨日自动收起', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.clock.install({ time: new Date(2026, 11, 30, 23, 56) })
  await delivered(page)
  await entry(page).click()
  const panel = dialog(page)
  const figure = panel.getByRole('img', { name: '题目谱例' })
  await expect.poll(() => figure.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  for (const reveal of [false, true]) {
    if (reveal) await panel.getByRole('button', { name: '再想想' }).click()
    expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(audit.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  }
  await panel.getByRole('button', { name: '放大题目谱例' }).click()
  await expect(page.getByRole('dialog', { name: '查看谱例' })).toBeVisible()
  await page.clock.fastForward(5 * 60000)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '我的琴房' })).toBeFocused()
  await expect(entry(page)).toHaveCount(0)
  await expect(page.getByRole('link', { name: '去备课' })).toHaveCount(2)
})

test('谱例丢失可原地重载，移除或自编的课只保留原来信和报酬', async ({ page }) => {
  await delivered(page)
  await entry(page).click()
  const panel = dialog(page)
  const img = panel.getByRole('img', { name: '题目谱例' })
  await expect(img).toBeVisible()
  await img.dispatchEvent('error', { bubbles: false })
  await expect(panel.getByRole('alert')).toContainText('谱例')
  await expect(panel.getByRole('button', { name: '选对了' })).toBeDisabled()
  await panel.getByRole('button', { name: '重载谱例' }).click()
  await expect(panel.getByRole('button', { name: '选对了' })).toBeEnabled()
  await page.keyboard.press('Escape')
  await delivered(page, 'custom-absent')
  await expect(page.getByRole('button', { name: /读.*的来信/ })).toBeVisible()
  await expect(entry(page)).toHaveCount(0)
  await expect(page.getByText(/已交付 \+3/)).toBeVisible()
})

test('设备校时后回调早于跨年午夜，仍会再次换课并收起嵌套谱例', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 23, 52) })
  await delivered(page)
  await entry(page).click()
  await dialog(page).getByRole('button', { name: '放大题目谱例' }).click()
  const before = await save(page)
  const day = page.locator('.agenda-heading time')
  await expect(day).toHaveAttribute('datetime', '2026-12-31')
  // 仅调整墙上时钟。原定八分钟后响的闹钟现在会在 23:57 左右提前到达。
  await page.clock.setSystemTime(new Date(2026, 11, 31, 23, 49))
  await page.clock.fastForward(9 * 60_000)
  await expect(page.getByRole('dialog', { name: '查看谱例' })).toBeVisible()
  expect(await save(page)).toEqual(before)
  await page.clock.fastForward(3 * 60_000)
  await expect(day).toHaveAttribute('datetime', '2027-01-01')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '我的琴房' })).toBeFocused()
  const after = await save(page)
  const old = JSON.parse(before[0]!)
  const next = JSON.parse(after[0]!)
  expect(after.slice(1)).toEqual(before.slice(1))
  expect(next.attempts).toEqual(old.attempts)
  expect(next.points).toBe(old.points)
  expect(next.studio.album).toEqual(old.studio.album)
  expect(next.studio.delivered).toBe(1)
  expect(next.studio.orders.every((o: { paid?: number }) => !o.paid)).toBe(true)
})
