import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const key = 'solfege.theory.v1'
const state = (page: Page) => page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])

async function enter(page: Page) {
  await page.goto('/')
  const build = (levelId: string, correct: boolean, day: number) => ({
    levelId, kind: 'review', total: 1, correct: Number(correct), stars: 0, points: 0, maxCombo: 0,
    answers: [{ questionId: 'q1', correct }], finishedAt: new Date(2026, 2, day, 11).toISOString(),
  })
  const attempts = [build('theory-interval-01', false, 1), build('theory-interval-01', true, 2), build('theory-chord-01', false, 3)]
  await page.evaluate(({ key, attempts }) => localStorage.setItem(key, JSON.stringify({
    points: 23, bestStars: {}, members: [], upgrades: {}, attempts,
  })), { key, attempts })
  await page.goto('/theory/review')
  await page.getByRole('link', { name: /制作练习单/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: '制作练习单' })).toBeVisible()
}

test('手机选题和打印只含当前勾选题，附答案的独立文件可断网查看，不带历史记录', async ({ page, context }, info) => {
  await page.setViewportSize({ width: 320, height: 620 })
  await enter(page)
  const before = await state(page)
  const paper = page.locator('.work-paper')
  const questions = paper.locator('.paper-questions > li')
  await expect(questions).toHaveCount(2)
  await expect(paper).not.toContainText('答案与解析')
  await page.getByRole('button', { name: /逐题勾选/ }).click()
  await page.getByRole('checkbox', { name: /谱例中的三和弦/ }).uncheck()
  await expect(questions).toHaveCount(1)
  await page.getByRole('combobox', { name: '章节范围' }).selectOption('chord')
  await expect(page.getByRole('button', { name: '下载练习单' })).toBeDisabled()
  await expect(paper).toHaveCount(0)
  await page.getByRole('button', { name: '全选' }).click()
  await expect(questions).toHaveCount(1)
  await expect(paper).toContainText('三和弦是什么')
  await page.getByRole('combobox', { name: '章节范围' }).selectOption('')
  await page.getByRole('button', { name: /到期回顾/ }).click()
  await expect(questions).toHaveCount(1)
  await expect(paper).toContainText('两个音构成什么音程')
  await page.getByRole('checkbox', { name: '文末附答案与解析' }).check()
  await expect(paper.locator('.paper-key')).toContainText('C–E 含 4 个半音')
  await expect(questions).not.toContainText('4 个半音')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '下载练习单' })).toHaveCount(0)
  await expect(questions).toHaveCount(1)
  expect(await paper.locator('.paper-key').evaluate(el => getComputedStyle(el).breakBefore)).toBe('page')
  await page.emulateMedia({ media: 'screen' })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载练习单' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/含答案.*\.html$/)
  const target = info.outputPath('练习单.html')
  await file.saveAs(target)
  expect(await readFile(target, 'utf8')).not.toMatch(/三和弦|theory-interval|interval-third|\.musicxml|<script|订正|到期|solfege\./)
  expect(await state(page)).toEqual(before)
  const standalone = await context.newPage()
  await context.setOffline(true)
  await standalone.goto(pathToFileURL(target).href)
  await expect(standalone.locator('.paper-key')).toContainText('4 个半音')
  expect(await standalone.locator('img').evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
  expect(await standalone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('缺谱先停下，重试成功才能输出，其他页面的订正不会悄悄改变练习单', async ({ page, context }) => {
  await page.route('**/theory/chord-major.svg', route => route.fulfill({ contentType: 'text/html', body: '<h1>无此页面</h1>' }))
  await enter(page)
  await expect(page.getByRole('alert')).toContainText('谱例')
  const print = page.getByRole('button', { name: '打印', exact: true })
  await expect(print).toBeDisabled()
  await expect(page.getByRole('button', { name: '下载练习单' })).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('D-01 · 第 1 题')
  await page.getByRole('button', { name: '暂不选缺图题' }).click()
  await expect(print).toBeEnabled()
  await expect(page.locator('.paper-questions > li')).toHaveCount(1)
  await page.getByRole('button', { name: /逐题勾选/ }).click()
  await page.getByRole('button', { name: '全选' }).click()
  await expect(print).toBeDisabled()
  await page.unroute('**/theory/chord-major.svg')
  await page.getByRole('button', { name: '重试加载谱例' }).click()
  await expect(print).toBeEnabled()
  const printed: string[] = []
  page.on('console', message => { if (message.text() === '进入打印') printed.push(message.text()) })
  await page.evaluate(() => { window.print = () => console.log('进入打印') })
  await print.click()
  await expect.poll(() => printed.length).toBe(1)
  await page.getByRole('checkbox', { name: '文末附答案与解析' }).check()
  const other = await context.newPage()
  await other.goto('/')
  await other.evaluate(key => {
    const progress = JSON.parse(localStorage.getItem(key)!)
    const wrong = progress.attempts.at(-1)
    progress.attempts.push({ ...wrong, finishedAt: new Date().toISOString(), correct: 1, answers: [{ questionId: 'q1', correct: true }] })
    localStorage.setItem(key, JSON.stringify(progress))
  }, key)
  await expect(page.getByRole('alert')).toContainText('题目已更新')
  await expect(page.locator('.work-paper')).toHaveCount(0)
  await page.getByRole('button', { name: '重新选题' }).click()
  await expect(page.locator('.paper-questions > li')).toHaveCount(1)
  await expect(page.locator('.work-paper')).not.toContainText('三和弦')
  await expect(page.getByRole('checkbox', { name: '文末附答案与解析' })).not.toBeChecked()
  await page.getByRole('link', { name: '返回错题本' }).click()
  await expect(page).toHaveURL(/\/theory\/review$/)
})
