import { expect, test } from '@playwright/test'

for (const [width, height] of [[320, 700], [390, 844], [834, 1024], [1366, 768], [1440, 900]]) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: width < 768, hasTouch: width < 1024 })
    test('首页核心入口首屏可点，收起后可跳转并展开章节', async ({ page }) => {
      await page.goto('/')
      for (const name of [/今日一练/, /错题本/, /乐理模拟卷/, /查看学习报告/, /视唱练耳/]) {
        const link = page.getByRole('link', { name })
        await expect(link).toBeInViewport({ ratio: 1 })
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (width > 1100) {
        const main = page.getByRole('main')
        expect((await main.boundingBox())!.width).toBeGreaterThan(1100)
        await expect(page.getByRole('link', { name: /A-08/ })).toBeInViewport()
      }
      const section = page.getByRole('heading', { name: /音程/ }).getByRole('button')
      await section.click()
      await expect(section).toHaveAttribute('aria-expanded', 'false')
      await page.getByRole('navigation', { name: '跳转到章节' }).getByRole('button', { name: '音程' }).click()
      await expect(section).toHaveAttribute('aria-expanded', 'true')
      await expect(page.getByRole('link', { name: /C-01/ })).toBeInViewport()
      const rail = page.getByRole('navigation', { name: '跳转到章节' })
      const last = rail.getByRole('button', { name: '调式' })
      await last.click()
      await expect(last).toHaveAttribute('aria-current', 'location')
      await expect(page.getByRole('link', { name: /E-01/ })).toBeInViewport()
      await page.evaluate(() => window.scrollTo(0, 0))
      await expect(rail.getByRole('button', { name: '记谱' })).toHaveAttribute('aria-current', 'location')
      await page.getByRole('link', { name: /开始今日一练/ }).focus()
      await page.keyboard.press('Tab')
      await expect(page.getByRole('link', { name: /我的琴房/ })).toBeFocused()
    })
  })
}

test.describe('电脑端', () => {
  test.use({ viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false })
  test('模考支持键盘改答和跳题，末题 Enter 不会自动交卷', async ({ page }) => {
    await page.goto('/theory/mock')
    await page.getByRole('button', { name: '开始模拟考' }).click()
    const card = page.getByRole('region', { name: '答题卡' })
    await expect(card.getByRole('button', { name: /第 40 题/ })).toBeInViewport()
    await expect(page.getByRole('button', { name: /^A/ })).toBeEnabled()
    await page.keyboard.press('a')
    await page.keyboard.press('d')
    await expect(page.getByRole('button', { name: /^D/ })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Enter')
    await expect(page.getByText('第 2 / 40 题')).toBeVisible()
    await card.getByRole('button', { name: /第 40 题/ }).click()
    await expect(page.getByRole('button', { name: /^C/ })).toBeEnabled()
    await page.keyboard.press('c')
    await expect(page.getByRole('button', { name: /^C/ })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Enter')
    await expect(page.getByText('第 40 / 40 题')).toBeVisible()
    await expect(page.getByRole('button', { name: '交卷' })).toBeDisabled()
  })

  test('谱例与选项分栏，快捷键跟随显示次序，刷新不乱序，Enter 只结算一次', async ({ page }) => {
    await page.goto('/theory/theory-interval-01')
    await page.getByRole('button', { name: '开始 5 题' }).click()
    const options = page.getByRole('button', { name: /^[A-D]/ })
    const score = page.getByRole('img', { name: '谱例' })
    await expect(score).toBeVisible()
    const bounds = (await score.boundingBox())!
    expect(bounds.width).toBeGreaterThan(360)
    expect(bounds.x + bounds.width).toBeLessThan((await options.first().boundingBox())!.x)
    await page.keyboard.press('Alt+A')
    await expect(options.first()).toBeEnabled()
    for (const [index, answer] of ['大三度', '小三度', '纯五度', '小六度', '纯五度'].entries()) {
      await expect(options).toHaveCount(4)
      await expect(options.first()).toBeEnabled()
      const labels = await options.allTextContents()
      const key = labels.find(label => label.endsWith(answer))![0]
      await page.keyboard.press(key.toLowerCase())
      await expect(page.getByText('答对了', { exact: true })).toBeVisible()
      if (index === 0) {
        await page.reload()
        await expect(options).toHaveText(labels)
      }
      await page.keyboard.press('Enter')
    }
    await expect(page.getByText('5 / 5', { exact: true })).toBeVisible()
    await page.keyboard.press('Enter')
    const history = await page.evaluate(() => JSON.parse(localStorage.getItem('solfege.theory.v1')!))
    expect(history.attempts).toHaveLength(1)
    expect(history.points).toBe(15)
  })
})

test('手机模拟卷答题卡能跳题、补漏、刷新保留选项', async ({ page }) => {
  await page.goto('/theory/mock')
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  await button('开始模拟考').click()
  await button('展开答题卡').click()
  await button(/第 40 题，未答/).click()
  await button(/^B/).click()
  const selected = await button(/^B/).textContent()
  await page.reload()
  await expect(button(/^B/)).toHaveText(selected!)
  await expect(button(/^B/)).toHaveAttribute('aria-pressed', 'true')
  await button('展开答题卡').click()
  await button('跳到首道未答').click()
  await expect(page.getByText('第 1 / 40 题', { exact: true })).toBeVisible()
  await expect(button('交卷')).toBeDisabled()
})
