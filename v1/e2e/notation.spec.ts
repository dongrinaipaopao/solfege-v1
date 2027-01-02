import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// 断图由测试路由复现。此处不让生产环境已缓存的谱例绕过请求拦截。
test.use({ serviceWorkers: 'block' })

const library = 'solfege.theory.custom.v1'
const progress = 'solfege.theory.v1'
const exam = 'solfege.theory.mock.draft.v1'
const file = 'interval-third.svg'
const data = (image: string) => 'level_id,level_title,question_id,prompt,option_a,option_b,answer,explanation,image\n'
  + 'score,读一读谱例,q1,两音构成什么音程？,大三度,小三度,A,两个音相隔四个半音。,' + image
const btn = (p: Page, name: RegExp | string) => p.getByRole('button', { name, exact: typeof name === 'string' })
const picks = (p: Page) => p.locator('.answer-option')
const saved = (p: Page) => p.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])
const check = async (p: Page, image: string) => {
  await p.locator('#csv-text').fill(data(image))
  await btn(p, '校验并预览').click()
}

test('导入题图先核对内置谱例，按行提示错误文件，复制与预览不写入题库', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (text: string) => { (window as any).copied = text },
    } })
  })
  await page.goto('/theory/import')
  await check(page, '../icon.svg')
  const preview = page.getByRole('region', { name: '题库预览' })
  await expect(preview).toContainText(/第 2 行.*image.*谱例/)
  await expect(btn(page, /导入这/)).toHaveCount(0)
  const entry = btn(page, /内置谱例/)
  await entry.tap()
  const panel = page.getByRole('dialog', { name: '内置谱例' })
  await expect(panel.locator('img')).toHaveCount(12)
  await expect.poll(() => panel.locator('img').evaluateAll(items => items.every(img => (img as HTMLImageElement).naturalWidth > 0))).toBeTruthy()
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(audit.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  await panel.getByRole('button', { name: '复制 ' + file, exact: true }).click()
  expect(await page.evaluate(() => (window as any).copied)).toBe(file)
  await page.keyboard.press('Escape')
  await expect(entry).toBeFocused()
  await expect(page.locator('#csv-text')).toHaveValue(data('../icon.svg'))
  await check(page, file)
  await preview.locator('summary').click()
  await expect(preview.getByRole('img', { name: '谱例' })).toHaveAttribute('src', '/theory/' + file)
  expect(await page.evaluate(key => localStorage.getItem(key), library)).toBeNull()
  await btn(page, '导入这 1 题').tap()
  await page.goto('/theory/custom-score')
  await btn(page, /开始 1 题/).tap()
  await btn(page, /大三度/).tap()
  await expect(btn(page, '看结果')).toBeEnabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('旧自编题不请求其他路径，保留原文件与进度，给出修正办法', async ({ page }) => {
  const requests: string[] = []
  await page.goto('/theory/import')
  await check(page, file)
  await btn(page, '导入这 1 题').click()
  await page.evaluate(key => {
    const levels = JSON.parse(localStorage.getItem(key)!)
    levels[0].questions[0].image = '../retired-image.svg'
    levels[0].concept.image = '../retired-concept.svg'
    localStorage.setItem(key, JSON.stringify(levels))
  }, library)
  page.on('request', req => { if (req.url().includes('retired-')) requests.push(req.url()) })
  await page.goto('/theory/custom-score')
  await expect(page.getByRole('alert').first()).toContainText('内置谱例')
  const before = await saved(page)
  const start = btn(page, /开始 1 题/)
  if (await start.count() && await start.isEnabled()) await start.click()
  await expect(page.getByRole('alert').first()).toContainText('重新导入')
  await page.keyboard.press('a')
  expect(await saved(page)).toEqual(before)
  expect(requests).toEqual([])
})

test('闯关题图在加载和出错时都不接受按键或提示，重试保留原题及顺序', async ({ page }) => {
  await page.clock.install()
  await page.goto('/theory/import')
  await check(page, file)
  await btn(page, '导入这 1 题').click()
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ upgrades: { instrument: 1 } })), progress)
  await page.goto('/theory/custom-score')
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/theory/' + file, async route => {
    await pending
    await route.abort()
  }, { times: 1 })
  await btn(page, /开始 1 题/).click()
  await expect(picks(page).first()).toBeDisabled()
  await expect(btn(page, /排除一个错误选项/)).toBeDisabled()
  const order = await picks(page).allTextContents()
  const before = await saved(page)
  await page.keyboard.press('a')
  const retry = btn(page, '重载谱例')
  await page.clock.fastForward(8100)
  await expect(retry).toBeVisible()
  release()
  await page.keyboard.press('b')
  expect(await saved(page)).toEqual(before)
  await expect(picks(page).first()).toBeDisabled()
  await retry.click()
  await expect(picks(page).first()).toBeEnabled()
  await expect(btn(page, /排除一个错误选项/)).toBeEnabled()
  expect(await picks(page).allTextContents()).toEqual(order)
  await btn(page, /大三度/).click()
  await expect(btn(page, '看结果')).toBeEnabled()
})

test('专项复习断图不移走错题，恢复题图后才写入本次回答', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({
    points: 12, bestStars: {}, members: [], upgrades: {},
    attempts: [{ levelId: 'theory-interval-01', total: 1, correct: 0, stars: 0, maxCombo: 0, points: 0,
      answers: [{ questionId: 'q1', correct: false }], finishedAt: new Date().toISOString() }],
  })), progress)
  await page.route('**/theory/' + file, route => route.abort())
  await page.goto('/theory/review')
  await btn(page, '只练错题').click()
  await expect(btn(page, '重载谱例')).toBeVisible()
  const before = await saved(page)
  await page.keyboard.press('a')
  await expect(btn(page, /大三度/)).toBeDisabled()
  expect(await saved(page)).toEqual(before)
  await page.unroute('**/theory/' + file)
  await btn(page, '重载谱例').click()
  await btn(page, /大三度/).click()
  await expect(btn(page, '完成复习')).toBeEnabled()
  const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progress)
  expect(after.attempts).toHaveLength(2)
  expect(after.points).toBe(12)
})

test('模拟卷断图可跳过和重试，键盘不会在看不到图时修改草稿', async ({ page }) => {
  await page.route('**/theory/' + file, route => route.abort())
  await page.goto('/theory/mock')
  await btn(page, '开始模拟考').click()
  await page.evaluate(key => {
    const draft = JSON.parse(sessionStorage.getItem(key)!)
    draft.index = draft.paper.findIndex((item: any) => item.levelId === 'theory-interval-01')
    draft.paper[draft.index].question.id = 'q1'
    draft.revisions[draft.index] = 'fixture-old-revision'
    delete draft.orders
    sessionStorage.setItem(key, JSON.stringify(draft))
  }, exam)
  await page.reload()
  await expect(btn(page, '重载谱例')).toBeVisible()
  await expect(picks(page).first()).toBeDisabled()
  const before = await saved(page)
  await page.keyboard.press('a')
  expect(await saved(page)).toEqual(before)
  const forward = await btn(page, '下一题').isEnabled()
  const index = () => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!).index, exam)
  const here = await index()
  await btn(page, forward ? '下一题' : '上一题').click()
  await expect.poll(index).toBe(here + (forward ? 1 : -1))
  await btn(page, forward ? '上一题' : '下一题').click()
  await expect.poll(index).toBe(here)
  await expect(btn(page, '重载谱例')).toBeVisible()
  // 造题夹具替换了题号：一次真实翻题会同步该空白题的版本指纹。
  // 除这一个预期变化外，原始存档（包括其他答案、题号及指纹）必须完全相同。
  const after = await saved(page)
  const beforeSession = JSON.parse(before[1])
  const afterSession = JSON.parse(after[1])
  const beforeDraft = JSON.parse(beforeSession[exam])
  const afterDraft = JSON.parse(afterSession[exam])
  expect(afterDraft.revisions[here]).not.toBe('fixture-old-revision')
  expect(afterDraft.revisions[here]).toMatch(/^[0-9a-f]+$/)
  beforeDraft.revisions[here] = afterDraft.revisions[here]
  beforeSession[exam] = JSON.stringify(beforeDraft)
  expect(afterSession).toEqual(beforeSession)
  expect(after[0]).toBe(before[0])
  await page.unroute('**/theory/' + file)
  await btn(page, '重载谱例').click()
  await expect(picks(page).first()).toBeEnabled()
  await page.keyboard.press('a')
  await expect(picks(page).first()).toHaveAttribute('aria-pressed', 'true')
})

test('看谱时可放大和横移，键盘不会误答或翻题，收起后返回原题', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/theory/theory-interval-01')
  await btn(page, /开始 5 题/).click()
  const opener = btn(page, '放大谱例')
  const panel = page.getByRole('dialog', { name: '查看谱例' })
  const before = await saved(page)
  await opener.tap()
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('img', { name: '谱例' })).toBeVisible()
  await btn(page, '放大').tap()
  await page.keyboard.press('=')
  await expect(panel).toContainText('200%')
  const paper = panel.getByRole('region')
  const map = panel.getByRole('button', { name: /在全图中定位/ })
  await expect(map).toBeVisible()
  await map.tap({ position: { x: 3, y: 12 } })
  await expect.poll(() => paper.evaluate(node => node.scrollLeft)).toBe(0)
  await btn(page, '放大').click()
  await btn(page, '放大').click()
  await expect(panel).toContainText('400%')
  await page.keyboard.press('End')
  await expect.poll(() => paper.evaluate(node => node.scrollLeft + node.clientWidth >= node.scrollWidth - 1)).toBe(true)
  await paper.focus()
  await page.keyboard.press('Home')
  await expect.poll(() => paper.evaluate(node => node.scrollLeft)).toBe(0)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => paper.evaluate(node => node.scrollLeft)).toBeGreaterThan(0)
  await page.keyboard.press('a')
  await page.keyboard.press('Enter')
  expect(await saved(page)).toEqual(before)
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(audit.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  await page.setViewportSize({ width: 568, height: 320 })
  await page.keyboard.press('0')
  await expect(panel).toContainText('100%')
  await expect(map).toHaveCount(0)
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await expect(picks(page).first()).toBeEnabled()
  await page.keyboard.press('a')
  await expect(btn(page, '下一题')).toBeEnabled()
})

test('谱例库放大后可单独关闭，无法写剪贴板时可直接复制选中的文件名', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }) })
  await page.goto('/theory/import')
  await btn(page, /内置谱例/).tap()
  const shelf = page.getByRole('dialog', { name: '内置谱例' })
  const opener = shelf.getByRole('button', { name: /放大.*拍号与音值/ })
  await opener.tap()
  await btn(page, '放大').tap()
  await page.keyboard.press('Escape')
  await expect(shelf).toBeVisible()
  await expect(opener).toBeFocused()
  await btn(page, '复制 meter-groups.svg').tap()
  await expect(shelf.getByRole('status')).toContainText('手动复制')
  expect(await page.evaluate(() => {
    const input = document.activeElement as HTMLInputElement
    return input.value.slice(input.selectionStart!, input.selectionEnd!)
  })).toBe('meter-groups.svg')
})
