import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const key = 'solfege.theory.custom.v1'
const progressKey = 'solfege.theory.v1'
const header = 'level_id,level_title,question_id,prompt,option_a,option_b,answer,explanation'
const csv = header + '\n音程/一?#,我的大三度,a,C 到 E 构成什么音程？,大三度,小三度,A,相隔四个半音。'
const other = header + '\n音程/一?#,新内容,b,C 到 G 构成什么音程？,纯四度,纯五度,B,相隔七个半音。'
const read = (page: Page, id: string) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), id)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function preview(page: Page, value: string) {
  await page.locator('#csv-text').fill(value)
  await button(page, '校验并预览').click()
  await expect(page.getByRole('region', { name: '题库预览' })).toBeVisible()
}

test('自编题库满额提示可重试，删除和撤销以实际存储为准，320px 预览可读', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 })
  await page.addInitScript(id => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === id && document.documentElement.dataset.quota === 'full') throw new DOMException('空间不足', 'QuotaExceededError')
      write.call(this, name, value)
    }
  }, key)
  const quota = (full: boolean) => page.evaluate(value => { document.documentElement.dataset.quota = value ? 'full' : '' }, full)
  await page.goto('/theory/import')
  await button(page, '填入示例').click()
  const raw = await page.locator('#csv-text').inputValue()
  await button(page, '校验并预览').click()
  await page.locator('.import-item summary').click()
  await expect(page.getByText('C 到 E 是什么音程？', { exact: true })).toBeVisible()
  await quota(true)
  await button(page, '导入这 2 题').click()
  await expect(page.getByRole('alert')).toContainText('未能保存')
  await expect(page.locator('#csv-text')).toHaveValue(raw)
  await expect(page.getByRole('status')).toHaveCount(0)
  expect(await read(page, key)).toBeNull()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(violations.map(v => [v.id, v.nodes[0].target])).toEqual([])
  await quota(false)
  await button(page, '导入这 2 题').click()
  await expect(page.getByRole('status')).toContainText('已导入 1 关、2 题')
  await quota(true)
  await button(page, '删除').click()
  await expect(page.getByRole('alert')).toContainText('未能保存')
  expect(await read(page, key)).toHaveLength(1)
  await quota(false)
  await button(page, '删除').click()
  expect(await read(page, key)).toHaveLength(0)
  await button(page, '撤销删除').click()
  await page.reload()
  await expect(page.getByRole('link', { name: /导入示例·音程/ })).toBeVisible()
})

test('自编题带特殊字符可打开，完成后同编号换题另存，成绩仍对应原题且能恢复', async ({ page }) => {
  await page.goto('/theory/import')
  await preview(page, csv)
  await button(page, '导入这 1 题').click()
  await page.getByRole('link', { name: /我的大三度/ }).click()
  await expect(page.getByRole('heading', { name: '我的大三度' })).toBeVisible()
  await expect(button(page, '听示范')).toHaveCount(0)
  await button(page, '开始 1 题').click()
  await page.getByRole('button', { name: /小三度/ }).click()
  await button(page, '看结果').click()
  await expect(page.getByText('0 / 1', { exact: true })).toBeVisible()
  const progress = await read(page, progressKey)
  await page.goto('/theory/import')
  await preview(page, other)
  await expect(page.getByText(/另存新关会保留/)).toBeVisible()
  await button(page, '另存冲突关卡并导入').click()
  expect((await read(page, key)).map((l: { id: string }) => l.id)).toEqual(['custom-音程/一?#', 'custom-音程/一?#-2'])
  expect(await read(page, progressKey)).toEqual(progress)
  await page.goto('/theory/review')
  await expect(page.getByText('C 到 E 构成什么音程？')).toBeVisible()
  await expect(page.getByText('C 到 G 构成什么音程？')).toHaveCount(0)
  await page.getByRole('link', { name: '回这一关重练' }).click()
  await expect(page.getByRole('heading', { name: '我的大三度' })).toBeVisible()
  await page.evaluate(async () => {
    const module = '/src/theory/backup.ts'
    const { exportBackup, resetLearningData, importBackup } = await import(module)
    const raw = exportBackup()
    resetLearningData()
    await importBackup(raw, () => {})
  })
  expect((await read(page, progressKey)).attempts).toEqual(progress.attempts)
  await page.goto('/')
  await page.getByRole('link', { name: /开始今日一练/ }).click()
  await expect(page.getByRole('heading', { name: '我的大三度' })).toBeVisible()
})

test('预览后其他标签页导入同号关卡会要求重新校验，选择文件慢于键入时保留后来的内容', async ({ page, context }) => {
  const second = await context.newPage()
  await Promise.all([page.goto('/theory/import'), second.goto('/theory/import')])
  await preview(page, csv)
  await preview(second, other)
  await button(second, '导入这 1 题').click()
  await button(page, '导入这 1 题').click()
  await expect(page.getByRole('alert')).toContainText('重新校验')
  expect((await read(page, key))[0].title).toBe('新内容')
  await page.evaluate(() => {
    File.prototype.text = () => new Promise(resolve => Object.assign(window, { finishRead: resolve }))
  })
  await page.locator('input[type=file]').setInputFiles({ name: 'demo.csv', mimeType: 'text/csv', buffer: Buffer.from(other) })
  await page.locator('#csv-text').fill('用户新输入')
  await page.evaluate(() => (window as any).finishRead('文件内容'))
  await expect(page.locator('#csv-text')).toHaveValue('用户新输入')
})
