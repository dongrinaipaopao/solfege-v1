import { expect, test, type Page } from '@playwright/test'

async function firstLesson(page: Page, perfect: boolean) {
  await page.getByRole('link', { name: /去备课/ }).first().click()
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  const answers = [perfect ? /G 谱号/ : /F 谱号/, /中央 C/, /升高半音/, /4 个/, /2 个/]
  for (const [index, name] of answers.entries()) {
    await page.getByRole('button', { name }).click()
    await page.getByRole('button', { name: index === 4 ? '看结果' : '下一题' }).click()
  }
  await page.getByRole('link', { name: /回琴房交付/ }).click()
}

test('琴房排课后刷新保留，挑战全对回店交付，买琴不改变已结算的报酬', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 16, 23, 55) })
  await page.goto('/theory/room')
  const assistant = page.locator('.room-banner')
  await expect(assistant).toHaveAttribute('data-expression', 'smile')
  await page.getByRole('button', { name: /排特别课/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: /挑战课/ }).click()
  await expect(assistant).toHaveAttribute('data-expression', 'focus')
  await page.reload()
  await expect(assistant).toHaveAttribute('data-expression', 'focus')
  const first = page.getByRole('list', { name: '今日学员订单' }).getByRole('listitem').first()
  await expect(first).toContainText('挑战课')
  await firstLesson(page, true)
  await first.getByRole('button', { name: /交付给/ }).click()
  await expect(assistant).toHaveAttribute('data-expression', 'happy')
  await expect(assistant).toContainText('贝壳风铃')
  await expect(first).toContainText('已交付 +8')
  await expect(page.getByRole('img', { name: /贝壳风铃/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /排特别课/ })).toHaveCount(0)
  await page.getByRole('button', { name: /琴房手记/ }).click()
  const journal = page.getByRole('dialog')
  await expect(journal).toContainText('第一串风铃')
  await page.keyboard.press('Escape')
  await expect(journal).not.toBeVisible()
  await page.getByRole('button', { name: '12 点', exact: true }).click()
  await page.reload()
  await expect(first).toContainText('已交付 +8')
  await expect(page.getByRole('img', { name: /已摆放钢琴/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /交付给/ })).toHaveCount(0)
  // 页面不关闭也要在午夜释放名额，保留手记与设施。
  await page.clock.fastForward(5 * 60 * 1000)
  await expect(page.getByRole('button', { name: /排特别课/ })).toHaveCount(2)
  await expect(page.getByRole('button', { name: /琴房手记 1\/3/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /已摆放钢琴.*贝壳风铃/ })).toBeVisible()
})

test('琴房可以改排，挑战课四题正确可重练或按普通报酬交付', async ({ page }) => {
  await page.goto('/theory/room')
  // 场景里的渐变与裁剪路径需要独立标识，否则 Chromium 无法绘制地板。
  const scene = page.getByRole('img', { name: /街角琴房/ })
  await expect(scene).toBeVisible()
  const ids = await scene.locator('[id]').evaluateAll(nodes => nodes.map(n => n.id))
  expect(new Set(ids).size).toBe(ids.length)
  const plan = page.getByRole('button', { name: /排特别课/ })
  await plan.last().click()
  await page.getByRole('dialog').getByRole('button', { name: /陪练课/ }).click()
  await plan.first().click()
  await page.getByRole('dialog').getByRole('button', { name: /挑战课/ }).click()
  await firstLesson(page, false)
  await expect(page.getByRole('link', { name: /再冲全对/ })).toBeVisible()
  await expect(plan).toHaveCount(0)
  await page.getByRole('button', { name: /交付给/ }).click()
  await expect(page.getByText('已交付 +3', { exact: false })).toBeVisible()
})

test('首页先练再进店：续答沿用原课表，4/5 直接交付一次', async ({ page }) => {
  await page.goto('/')
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('solfege.theory.v1') ?? '{}'))
  await expect(page.getByRole('link', { name: /开始今日一练/ })).toBeVisible()
  expect((await save()).studio).toBeUndefined()
  await page.getByRole('link', { name: /开始今日一练/ }).click()
  const { studio } = await save()
  const order = studio.orders[0]
  await expect(page.getByText(/普通课 · 80% 可交付/)).toContainText(order.student)
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  for (const [i, name] of [/F 谱号/, /中央 C/, /升高半音/, /4 个/, /2 个/].entries()) {
    if (i === 2) {
      await page.getByRole('link', { name: '回首页' }).click()
      await page.getByRole('link', { name: /继续上次练习/ }).click()
      await expect(page.getByText('第 3 / 5 题')).toBeVisible()
      expect((await save()).studio).toEqual(studio)
    }
    await page.getByRole('button', { name }).click()
    await page.getByRole('button', { name: i === 4 ? '看结果' : '下一题' }).click()
  }
  await page.getByRole('link', { name: /回琴房交付/ }).click()
  const before = await save()
  await page.getByRole('button', { name: '交付给' + order.student }).click()
  await page.reload()
  const paid = await save()
  expect(paid.points).toBe(before.points + order.reward)
  expect(paid.studio.delivered).toBe(1)
  expect(paid.attempts).toHaveLength(1)
  await expect(page.getByRole('button', { name: /交付给/ })).toHaveCount(0)
})
