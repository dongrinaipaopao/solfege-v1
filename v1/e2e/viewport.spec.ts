import { expect, test } from '@playwright/test'

// 复用 playwright.config.ts 的 Vite dev 服务和 baseURL（http://127.0.0.1:5174）。
const paths = [
  '/',
  '/theory',
  '/theory/room',
  '/theory/review',
  '/theory/report',
  '/theory/mock',
  '/theory/import',
  '/theory/theory-notation-01',
  '/ear',
  '/practice',
]

for (const viewport of [{ width: 320, height: 700 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

    for (const path of paths) {
      test(`${path} 无横向溢出且只有一个 main`, async ({ page }) => {
        await page.goto(path)
        // 等待演示身份就绪，避免测到 /practice 进入练习前的过渡页。
        if (path === '/practice' || path === '/ear') {
          await expect(page.locator('main iframe')).toBeVisible()
        } else {
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        }
        await expect(page).toHaveURL(path)
        await expect(page.locator('main')).toHaveCount(1)
        await expect(page.locator('main main')).toHaveCount(0)

        const { clientWidth, scrollWidth } = await page.evaluate(async () => {
          await document.fonts.ready
          const { clientWidth, scrollWidth } = document.documentElement
          return { clientWidth, scrollWidth }
        })
        expect(clientWidth).toBe(viewport.width)
        expect(scrollWidth - clientWidth).toBe(0)
      })
    }
  })
}
