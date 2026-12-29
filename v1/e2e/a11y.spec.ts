import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const PAGES = [
  '/',
  '/theory/theory-interval-01',
  '/theory/theory-mode-02',
  '/theory/room',
  '/theory/review',
  '/theory/report',
  '/theory/import',
  '/theory/mock',
]

for (const path of PAGES) {
  test(`无障碍：${path}`, async ({ page }) => {
    await page.goto(path)
    await checkPage()
    if (path !== '/theory/review' && path !== '/theory/report') return
    // Empty states cannot expose unreadable drill prompts or misplaced report controls.
    await page.goto('/theory/theory-interval-01')
    await page.getByRole('button', { name: /开始 5 题/ }).click()
    for (let i = 0; i < 5; i++) {
      await page.getByRole('button', { name: i ? /^A/ : /小三度/ }).click()
      await page.getByRole('button', { name: i < 4 ? '下一题' : '看结果', exact: true }).click()
    }
    await page.setViewportSize({ width: 320, height: 700 })
    await page.goto(path)
    if (path === '/theory/review') {
      await page.getByRole('button', { name: /只练错题/ }).click()
      const paper = page.locator('.prompt-card')
      const ink = await paper.evaluate(el => getComputedStyle(el).color)
      await expect(paper.getByRole('heading')).toHaveCSS('color', ink)
    } else {
      const days = page.getByRole('region', { name: '近七天练习' }).getByRole('button')
      await expect(days).toHaveCount(7)
      expect(await days.evaluateAll(items => items.every(item =>
        item.offsetWidth >= 44 && item.offsetHeight >= 44,
      ))).toBe(true)
      await page.getByRole('link', { name: /下一步练/ }).focus()
      await page.keyboard.press('Tab')
      await expect(days.first()).toBeFocused()
    }
    await checkPage()

    async function checkPage() {
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const serious = results.violations.filter(
        violation => violation.impact === 'serious' || violation.impact === 'critical',
      )
      expect(
        serious.map(violation => ({
          id: violation.id,
          nodes: violation.nodes.map(node => node.target.join(' ')),
        })),
      ).toEqual([])
    }
  })
}
