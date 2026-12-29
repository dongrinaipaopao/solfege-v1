import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const progressKey = 'solfege.theory.v1'
const levelKey = 'solfege.theory.level.draft.v1'
const mockKey = 'solfege.theory.mock.draft.v1'
const pageState = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey)
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })

test('复制标签页后同一份满分草稿只结算一次，重新练习仍可独立入账', async ({ page, context }) => {
  await page.goto('/theory/theory-chord-01')
  await button(page, /开始 5 题/).click()
  const answers = ['大三和弦', '小三度 + 大三度', '小三和弦', '大三度 + 大三度', 'E']
  for (const [i, answer] of answers.entries()) {
    await page.getByText(answer, { exact: true }).click()
    if (i < 4) await button(page, '下一题').click()
  }
  const draft = await page.evaluate(key => sessionStorage.getItem(key), levelKey)
  const other = await context.newPage()
  await other.goto('/')
  await other.evaluate(({ key, value }) => sessionStorage.setItem(key, value!), { key: levelKey, value: draft })
  await other.goto('/theory/theory-chord-01')
  await expect(button(other, '看结果')).toBeVisible()
  await button(page, '看结果').click()
  const first = await pageState(page)
  expect(first.attempts).toHaveLength(1)
  expect(first.attempts[0].roundId).toBe(JSON.parse(draft!).roundId)
  await button(other, '看结果').click()
  await expect(other.getByRole('status')).toContainText('已经结算')
  await expect(button(other, '重新保存成绩')).toHaveCount(0)
  await expect(other.getByText('5 / 5', { exact: true })).toBeVisible()
  expect(await pageState(other)).toEqual(first)
  expect(await other.evaluate(key => sessionStorage.getItem(key), levelKey)).toBeNull()
  await button(other, '再练一次').click()
  for (const [i, answer] of answers.entries()) {
    await other.getByText(answer, { exact: true }).click()
    await button(other, i === 4 ? '看结果' : '下一题').click()
  }
  const next = await pageState(page)
  expect(next.attempts).toHaveLength(2)
  expect(next.attempts[1].roundId).not.toBe(next.attempts[0].roundId)
  expect(next.points).toBe(first.points + next.attempts[1].points)
})

test('模考交卷存储不足，刷新仍可看分重试，放弃前可取消并恢复焦点', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/theory/mock')
  await button(page, '开始模拟考').click()
  await page.evaluate(k => {
    const draft = JSON.parse(sessionStorage.getItem(k)!)
    draft.answers.fill(0)
    draft.index = draft.answers.length - 1
    sessionStorage.setItem(k, JSON.stringify(draft))
  }, mockKey)
  await page.reload()
  await page.evaluate(() => {
    const put = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, value) {
      if (k === 'solfege.theory.mock.v1') throw new DOMException('空间不足', 'QuotaExceededError')
      put.call(this, k, value)
    }
  })
  await button(page, '交卷').click()
  await expect(page.getByRole('alert')).toContainText('暂留')
  const score = await page.getByText(/得分 \d+\/40/).textContent()
  await page.reload()
  await expect(page.getByText(score!, { exact: true })).toBeVisible()
  await button(page, '再考一次').click()
  await expect(button(page, '保留成绩')).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  await page.keyboard.press('Escape')
  await expect(button(page, '再考一次')).toBeFocused()
  await button(page, '重新保存成绩').click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await page.evaluate(key => sessionStorage.getItem(key), mockKey)).toBeNull()
  expect(await page.evaluate(key => localStorage.getItem(key), progressKey)).toBeNull()
  await page.reload()
  await expect(button(page, /回顾上次模考/)).toBeVisible()
})
