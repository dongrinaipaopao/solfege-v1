import { test, expect } from '@playwright/test'

test('浮光直接打开九键琴，保留回奏、乐章和音色切换，不改学习成绩', async ({ page }) => {
  // 真实 Web Audio 与全屏画布在共享 CI runner 上会比本机慢，留足启动与交互时间。
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  const before = await page.evaluate(() => localStorage.getItem('solfege.theory.v1'))
  await page.getByRole('link', { name: /浮光/ }).click()
  await expect(page.locator('#title')).toHaveText('浮光')
  await expect(page.locator('#challenge')).toHaveCount(0)
  await expect(page.locator('.key:visible b')).toHaveText([...'ASDFGHJKL'])
  await expect(page.locator('#reply')).toHaveAttribute('aria-checked', 'true')
  // Listen for the actual Web Audio starts. The renderer can skip transient key
  // highlights on a slow GPU even when both answering notes play on time.
  const starts = await page.evaluateHandle(() => {
    const events: number[] = []
    const original = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      original.apply(this, args)
      events.push(args[0] ?? 0)
    }
    return events
  })
  await page.keyboard.press('a')
  await expect.poll(() => starts.evaluate(events => events.length), {timeout: 10000}).toBe(3)
  const [played, first, second] = await starts.jsonValue()
  expect(first).toBeGreaterThan(played)
  expect(second).toBeGreaterThan(first)
  await page.locator('#reply').click()
  await expect(page.locator('#reply')).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#title')).toHaveText('夜航')
  await page.locator('#forward').click()
  await expect(page.locator('#title')).toHaveText('晨潮')
  await page.locator('#tone').click()
  await page.getByRole('button', {name: '毡音钢琴'}).click()
  await expect(page.locator('#tone')).toContainText('毡音钢琴')
  await page.keyboard.press('i')
  await expect(page.locator('body')).toHaveClass(/focus/)
  await page.keyboard.press('i')
  await expect(page.locator('body')).not.toHaveClass(/focus/)
  await page.goBack()
  await expect(page.getByRole('heading', { name: '选一个知识点' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('solfege.theory.v1'))).toBe(before)
})

test('手机从节奏直接进入浮光，支持九键触控、横屏录音与导出，后退回节奏页', async ({ page }) => {
  test.setTimeout(120000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/ear#rhythm')
  const start = page.frameLocator('iframe').locator('#btnRhythmStart')
  await expect(start).toBeVisible()
  await page.getByRole('link', { name: '浮光演奏' }).tap()
  const keys = page.locator('.key:visible')
  await expect(keys).toHaveCount(9)
  for (const [width, height] of [[320, 568], [390, 844], [844, 390]]) {
    await page.setViewportSize({width, height})
    await expect(keys.first()).toBeInViewport({ratio: 1})
    await expect(keys.last()).toBeInViewport({ratio: 1})
    await expect(page.locator('#volume')).toBeInViewport({ratio: 1})
    await expect(page.locator('#rec')).toBeInViewport({ratio: 1})
    await keys.first().tap()
    await page.locator('#tone').tap()
    const tones = page.locator('#tones')
    await expect(tones).toBeInViewport({ ratio: 1 })
    await expect(page.locator('#play')).toBeInViewport({ ratio: 1 })
    expect(await page.locator('#play').evaluate(play => {
      const r = play.getBoundingClientRect()
      return play.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })).toBe(true)
    await tones.getByRole('button', { name: '毡音钢琴' }).tap()
    await expect(tones).toBeHidden()
  }
  await page.locator('#rec').tap()
  await expect(page.locator('#rec')).toContainText('停止')
  await keys.last().tap()
  await expect(page.locator('#clock')).not.toHaveText('00:00')
  await page.locator('#rec').tap()
  await expect(page.locator('#take')).toBeVisible()
  for (const id of ['download', 'midi']) {
    await expect(page.locator('#' + id)).toHaveAttribute('href', /^blob:/)
  }
  await page.locator('#take .close').tap()
  await page.goBack()
  await expect(start).toBeVisible()
  expect(errors).toEqual([])
})
