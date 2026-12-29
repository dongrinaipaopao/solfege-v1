import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const progress = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('solfege.theory.v1') ?? '{}'))
const button = (page: Page, name: RegExp | string) => page.getByRole('button', { name, exact: typeof name === 'string' })

async function checkDialog(page: Page) {
  const dialog = page.getByRole('dialog')
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
}

test('直接选关先练到 80% 即可回店交付，另一页同步，纪念卡不重复入账', async ({ page, context }) => {
  await page.goto('/theory/theory-notation-01')
  await button(page, '听示范').click()
  await button(page, '关闭声音示范').click()
  expect((await progress(page)).studio).toBeUndefined()
  await button(page, /开始 5 题/).click()
  for (const [i, name] of [/F 谱号/, /中央 C/, /升高半音/, /4 个/, /2 个/].entries()) {
    await button(page, name).click()
    expect((await progress(page)).studio).toBeUndefined()
    await button(page, i === 4 ? '看结果' : '下一题').click()
  }
  const deliver = page.getByRole('link', { name: /回琴房交付/ })
  await expect(deliver).toHaveAttribute('href', '/theory/room')
  const before = await progress(page)
  const order = before.studio.orders[0]
  expect(order.levelId).toBe('theory-notation-01')
  const shop = await context.newPage()
  await shop.setViewportSize({ width: 320, height: 568 })
  await shop.goto('/theory/room')
  await button(shop, '交付给' + order.student).click()
  await expect(deliver).toHaveCount(0)
  const paid = await progress(shop)
  expect(paid.points).toBe(before.points + order.reward)
  expect(paid.attempts).toHaveLength(1)
  const receipt = button(shop, '课后小票')
  await receipt.click()
  await expect(shop.locator('.ledger-cover b')).toHaveText('+' + paid.points)
  await expect(shop.locator('.ledger-lines')).toContainText('1 次 · 5 题')
  await expect(shop.locator('.ledger-students')).toContainText(order.student)
  await checkDialog(shop)
  await button(shop, '生成今日纪念卡').click()
  const save = shop.getByRole('link', { name: '保存纪念卡' })
  await expect(save).toBeFocused()
  await checkDialog(shop)
  const download = shop.waitForEvent('download')
  await save.click()
  const image = await download
  expect(image.suggestedFilename()).toBe('海边琴房-' + paid.studio.day + '.png')
  const data = await readFile(await image.path())
  expect(data.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([1080, 1350])
  await button(shop, '回到小票').click()
  await expect(button(shop, '查看今日纪念卡')).toBeFocused()
  await button(shop, '查看今日纪念卡').click()
  await shop.keyboard.press('Escape')
  await expect(receipt).toBeFocused()
  expect(await progress(shop)).toEqual(paid)
})

test('旧订单金额缺失如实标注，换日收起旧小票，今日获得与余额分开', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 30, 11))
  await page.goto('/theory/room')
  const wallet = button(page, /查看课后小票/)
  await expect(wallet).toBeVisible()
  await page.evaluate(() => {
    const key = 'solfege.theory.v1'
    const state = JSON.parse(localStorage.getItem(key)!)
    state.studio.orders[0].delivered = true
    state.studio.delivered = 1
    state.points = 32
    localStorage.setItem(key, JSON.stringify(state))
  })
  await page.reload()
  await wallet.click()
  await expect(page.getByRole('dialog')).toContainText('有 1 笔旧课没有记录金额')
  await expect(page.locator('.ledger-students')).toContainText('未记录')
  await expect(page.locator('.ledger-cover b')).toHaveText('+0')
  await page.clock.setFixedTime(new Date(2026, 11, 31, 8))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await wallet.click()
  await expect(page.locator('.ledger-cover time')).toHaveAttribute('datetime', '2026-12-31')
  await expect(page.locator('.ledger-lines')).toContainText('已交付 0 /')
  await expect(page.locator('.ledger-students')).toHaveCount(0)
  await expect(page.locator('.ledger-cover b')).toHaveText('+0')
  expect((await progress(page)).points).toBe(32)
})
