import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const progressKey = 'solfege.theory.v1'
const levelsKey = 'solfege.theory.custom.v1'
const button = (page: Page, name: RegExp | string) => page.getByRole('button', { name, exact: typeof name === 'string' })
const orders = (page: Page) => page.getByRole('list', { name: '今日学员订单' }).getByRole('listitem')
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey)
const csv = 'level_id,level_title,question_id,prompt,option_a,option_b,answer,explanation\n'
  + 'extra,合唱排练,q1,高音谱号又叫什么谱号？,G 谱号,F 谱号,A,高音谱号又叫 G 谱号。'

// 用真实导入、练错、进店、排课和删除流程制造无法备课的情形。
async function removeBooked(page: Page) {
  await page.goto('/theory/import')
  await page.locator('#csv-text').fill(csv)
  await button(page, '校验并预览').click()
  await button(page, '导入这 1 题').click()
  await page.locator('.shelf-row a').click()
  await button(page, /开始 1 题/).click()
  await button(page, /F 谱号/).click()
  await button(page, '看结果').click()
  await expect.poll(async () => (await saved(page))?.attempts?.length).toBe(1)
  await page.goto('/theory/room')
  const first = orders(page).first()
  await expect(first).toContainText('合唱排练')
  await first.getByRole('button', { name: '排特别课' }).click()
  await button(page, /挑战课/).click()
  await expect(first).toContainText('挑战课')
  const shelf = await page.context().newPage()
  await shelf.goto('/theory/import')
  await button(shelf, '删除').click()
  await expect(first).toContainText('关卡已移除')
  return shelf
}

test('删除已排课的自编关卡后可先预览，撤销删除使旧预览失效，确认换课不发奖励', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const shelf = await removeBooked(page)
  const before = await saved(page)
  const [old, other] = before.studio.orders
  const change = button(page, '换一堂课')
  const panel = page.getByRole('dialog', { name: '给' + old.student + '换课' })
  await change.click()
  await expect(panel).toContainText('挑战课')
  await expect(panel).toContainText('3 练习点')
  expect(await panel.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(result.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  await button(page, '暂不换课').click()
  await expect(change).toBeFocused()
  expect(await saved(page)).toEqual(before)
  await change.click()
  await button(shelf, '撤销删除').click()
  await expect(panel).toHaveCount(0)
  await expect(change).toHaveCount(0)
  await expect(orders(page).first()).toContainText('合唱排练')
  expect(await saved(page)).toEqual(before)
  await button(shelf, '删除').click()
  await change.click()
  await button(page, '确认换课').click()
  const first = orders(page).first()
  await expect(first.getByRole('link', { name: '去备课' })).toBeFocused()
  const after = await saved(page)
  const replacement = after.studio.orders[0]
  expect(replacement).toMatchObject({ issuedAt: old.issuedAt, student: old.student, reward: 3, kind: 'new' })
  expect(replacement.id).not.toBe(old.id)
  expect([old.levelId, other.levelId]).not.toContain(replacement.levelId)
  expect(after).toEqual({ ...before, studio: { ...before.studio, orders: [replacement, other],
    special: { orderId: replacement.id, mode: 'stage' } } })
  await button(shelf, '撤销删除').click()
  await page.reload()
  await expect(first).toContainText('挑战课')
  await expect(first).not.toContainText('合唱排练')
  expect(await saved(page)).toEqual(after)
  await first.getByRole('link', { name: '去备课' }).click()
  await expect(page).toHaveURL(new RegExp('/theory/' + replacement.levelId + '\\?from=room'))
  await expect(button(page, /开始 5 题/)).toBeEnabled()
})

test('旧题缺少谱例时可换课，达标的原订单保留交付资格，另一单不能被重复结算', async ({ page }) => {
  const shelf = await removeBooked(page)
  await button(shelf, '撤销删除').click()
  const first = orders(page).first()
  await expect(first).toContainText('合唱排练')
  await shelf.evaluate(key => {
    const levels = JSON.parse(localStorage.getItem(key)!)
    levels[0].questions[0].image = 'gone.svg'
    localStorage.setItem(key, JSON.stringify(levels))
  }, levelsKey)
  await expect(first).toContainText('谱例不可用')
  await expect(first.getByRole('link', { name: '去备课' })).toHaveCount(0)
  await button(page, '换一堂课').click()
  await shelf.evaluate(key => {
    const p = JSON.parse(localStorage.getItem(key)!)
    const order = p.studio.orders[0]
    p.attempts.push({ levelId: order.levelId, correct: 1, total: 1, points: 0, maxCombo: 1, stars: 3,
      answers: [{ questionId: 'q1', correct: true }], finishedAt: order.issuedAt })
    localStorage.setItem(key, JSON.stringify(p))
  }, progressKey)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, '换一堂课')).toHaveCount(0)
  const next = await saved(page)
  await first.getByRole('button', { name: /交付给/ }).click()
  await expect(first).toContainText('已交付 +10')
  await page.reload()
  await expect(first).toContainText('已交付 +10')
  await expect(button(page, '换一堂课')).toHaveCount(0)
  const paid = await saved(page)
  expect(paid.points).toBe(next.points + 10)
  expect(paid.studio.orders[1]).toEqual(next.studio.orders[1])
})
