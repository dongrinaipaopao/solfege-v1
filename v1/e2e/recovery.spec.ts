import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const progress = 'solfege.theory.v1'
const custom = 'solfege.theory.custom.v1'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const region = (page: Page) => page.getByRole('region', { name: '学习记录备份' })
const read = (page: Page, key: string) => page.evaluate(k => localStorage.getItem(k), key)

async function save(page: Page, label: string) {
  const response = page.waitForEvent('download')
  await button(page, label).click()
  const file = await response
  return { buffer: await readFile(await file.path()), mimeType: 'application/json', name: file.suggestedFilename() }
}

test('原进度无法读取时不覆盖，原始副本排除草稿，可用记录能在另一台设备导入', async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 660 })
  await page.goto('/theory/import')
  await button(page, '填入示例').click()
  await button(page, '校验并预览').click()
  await button(page, '导入这 2 题').click()
  const before = await read(page, custom)
  const damaged = '{"损坏的记录'
  await page.evaluate(([key, data]) => {
    localStorage.setItem(key, data)
    localStorage.setItem('not-for-backup', '其他应用的数据')
    sessionStorage.setItem('solfege.theory.level.draft.v1', '未交卷的私人草稿')
  }, [progress, damaged])
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('暂停保存')
  await page.goto('/theory/room')
  await expect(page.getByRole('alert')).toContainText('保护原记录')
  expect(await read(page, progress)).toBe(damaged)
  await page.getByRole('link', { name: '去学习报告查看副本' }).click()
  await expect(region(page).getByRole('heading')).toBeFocused()
  await expect(region(page)).toContainText('不含闯关和琴房进度')
  await expect(page.getByText('还没有练习记录。')).toHaveCount(0)
  await expect(page.getByLabel('导入学习记录（JSON）')).toHaveCount(0)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const raw = await save(page, '下载原始副本')
  const portable = await save(page, '导出可用记录')
  expect(JSON.parse(raw.buffer.toString()).records[progress]).toBe(damaged)
  expect(raw.buffer.toString() + portable.buffer.toString()).not.toMatch(/其他应用的数据|未交卷的私人草稿/)
  expect(await read(page, progress)).toBe(damaged)
  const clean = await browser.newPage({ baseURL })
  try {
    await clean.goto('/theory/report')
    await clean.getByLabel('导入学习记录（JSON）').setInputFiles(raw)
    await expect(region(clean).getByRole('status')).toContainText('原始副本只供排查')
    expect(await read(clean, custom)).toBeNull()
    await clean.getByLabel('导入学习记录（JSON）').setInputFiles(portable)
    await clean.getByRole('button', { name: '下载副本并合并' }).click()
    await expect(region(clean).getByRole('status')).toHaveText('学习记录已合并。')
    expect(await read(clean, custom)).toEqual(before)
    await clean.goto('/theory/import')
    await expect(clean.getByRole('link', { name: /导入示例·音程/ })).toBeVisible()
  } finally { await clean.close() }
})

test('未能写入的课表明确标为临时，恢复空间后可正常排课，取消清空还原焦点', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(id => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === id) throw new DOMException('空间不足', 'QuotaExceededError')
      write.call(this, key, value)
    }
  }, progress)
  await page.getByRole('link', { name: /我的琴房/ }).click()
  await expect(page.getByRole('alert')).toContainText('课表暂未保存')
  expect(await read(page, progress)).toBeNull()
  await page.reload()
  await expect(page.getByRole('button', { name: /排特别课/ }).first()).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(JSON.parse((await read(page, progress))!).studio.orders.length).toBe(2)
  await page.goto('/theory/report')
  await button(page, '清空本机数据').click()
  await expect(button(page, '取消')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, '清空本机数据')).toBeFocused()
  expect(await read(page, progress)).not.toBeNull()
})

test('备份合并前可核对余额和草稿，取消不会下载，另一页变更会撤销旧预览', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/theory/theory-notation-01')
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  await page.getByRole('button', { name: /G 谱号/ }).click()
  const level = 'solfege.theory.level.draft.v1'
  const draft = await page.evaluate(k => sessionStorage.getItem(k), level)
  await page.goto('/theory/report')
  const empty = { points: 0, members: [], attempts: [], bestStars: {}, upgrades: {} }
  const data = {
    name: 'record.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      kind: 'solfege.theory.backup', version: 1, exportedAt: new Date().toISOString(),
      progress: { ...empty, points: 18 }, customLevels: [], mock: null,
    })),
  }
  let downloads = 0
  page.on('download', () => downloads++)
  const picker = page.getByLabel('导入学习记录（JSON）')
  const panel = page.getByRole('region', { name: '核对合并结果' })
  await picker.setInputFiles(data)
  await expect(panel.getByRole('heading')).toBeFocused()
  await expect(panel.getByRole('row', { name: /练习点/ }).getByRole('cell')).toHaveText(['0', '18', '18'])
  await expect(panel).toContainText('清除本页未完成的关卡草稿')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  await page.keyboard.press('Escape')
  await expect(picker).toBeFocused()
  await expect(panel).toHaveCount(0)
  expect(await read(page, progress)).toBeNull()
  expect(await page.evaluate(k => sessionStorage.getItem(k), level)).toBe(draft)
  await picker.setInputFiles(data)
  await expect(panel).toBeVisible()
  const other = await context.newPage()
  await other.goto('/')
  await other.evaluate(() => localStorage.setItem('another-app', 'ignore'))
  await expect(panel).toBeVisible()
  await other.evaluate(([k, v]) => localStorage.setItem(k, v), [progress, JSON.stringify({ ...empty, points: 7 })])
  await expect(panel).toHaveCount(0)
  await expect(region(page).getByRole('status')).toContainText('本机记录已更新')
  expect(downloads).toBe(0)
  expect(await page.evaluate(k => sessionStorage.getItem(k), level)).toBe(draft)
  await picker.setInputFiles(data)
  await expect(panel.getByRole('row', { name: /练习点/ }).getByRole('cell')).toHaveText(['7', '18', '25'])
  const local = await save(page, '下载副本并合并')
  expect(JSON.parse(local.buffer.toString()).progress.points).toBe(7)
  await expect(region(page).getByRole('status')).toHaveText('学习记录已合并。')
  expect(await page.evaluate(k => sessionStorage.getItem(k), level)).toBeNull()
  expect(JSON.parse((await read(page, progress))!).points).toBe(25)
  expect(downloads).toBe(1)
})

test('另一页清空学习记录后，琴房关掉旧面板并等店长主动开门，不写回空课表', async ({ page, context }) => {
  const room = await context.newPage()
  await room.setViewportSize({ width: 320, height: 700 })
  await room.clock.install({ time: new Date(2026, 11, 30, 23, 38) })
  await room.goto('/theory/room')
  await button(room, '店长指南').click()
  await expect(room.getByRole('dialog')).toBeVisible()
  await page.goto('/theory/report')
  await expect.poll(() => read(page, progress)).not.toBeNull()
  await room.evaluate(() => sessionStorage.setItem('solfege.theory.mock.draft.v1', '仅限另一标签页'))
  await button(page, '清空本机数据').click()
  await button(page, '确认清空').click()
  await expect(room.getByRole('dialog')).toHaveCount(0)
  const closed = room.getByRole('heading', { name: '琴房已重置' })
  await expect(closed).toBeFocused()
  await expect(room.locator('.agenda-heading')).toHaveCount(0)
  await expect(region(page).getByRole('status')).toContainText('已清空')
  expect(await read(page, progress)).toBeNull()
  expect(await room.evaluate(() => sessionStorage.getItem('solfege.theory.mock.draft.v1'))).toBe('仅限另一标签页')
  await room.clock.fastForward(30 * 60 * 1000)
  await room.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(closed).toBeVisible()
  expect(await read(page, progress)).toBeNull()
  expect(await room.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const { violations } = await new AxeBuilder({ page: room }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
  expect(violations.map(entry => entry.id)).toEqual([])
  await button(room, '重新开门').click()
  await expect(room.locator('.agenda-heading time')).toHaveAttribute('datetime', '2026-12-31')
  const value = JSON.parse((await read(page, progress))!)
  expect(value).toMatchObject({ points: 0, bestStars: {}, attempts: [], studio: { day: '2026-12-31' } })
  expect(value.studio.orders.length).toBeGreaterThanOrEqual(2)
})

test('跨页清空后在另一间琴房重新开门，两个窗口同步同一张课表', async ({ page, context }) => {
  const a = await context.newPage(), b = await context.newPage()
  await a.goto('/theory/room')
  await expect(a.locator('.agenda-heading')).toBeVisible()
  await b.goto('/theory/room')
  await expect(b.locator('.agenda-heading')).toBeVisible()
  await page.goto('/theory/report')
  await button(page, '清空本机数据').click()
  await button(page, '确认清空').click()
  await expect(button(a, '重新开门')).toBeVisible()
  await expect(button(b, '重新开门')).toBeVisible()
  expect(await read(page, progress)).toBeNull()
  await button(a, '重新开门').click()
  await expect(b.locator('.agenda-heading')).toBeVisible()
  await expect(button(b, '重新开门')).toHaveCount(0)
  expect(await a.locator('.room-workspace').innerText()).toEqual(await b.locator('.room-workspace').innerText())
})
