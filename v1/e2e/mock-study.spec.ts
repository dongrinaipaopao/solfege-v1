import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { THEORY_LEVELS } from '../apps/web/src/theory/levels'

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const state = (page: Page) => page.evaluate(() => ({
  grade: localStorage.getItem('solfege.theory.mock.v1'),
  progress: localStorage.getItem('solfege.theory.v1'),
  exam: sessionStorage.getItem('solfege.theory.mock.draft.v1'),
  level: sessionStorage.getItem('solfege.theory.level.draft.v1'),
}))

async function audit(page: Page) {
  const scan = await new AxeBuilder({ page }).analyze()
  expect(scan.violations.map(v => [v.id, v.nodes[0].target])).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

async function submit(page: Page, errors: string[] = ['A-01', 'C-01', 'D-01']) {
  // 完成一份已知答卷，题序和选项都反转。最后一步通过真实交卷按钮进入。
  const levels = [...THEORY_LEVELS].reverse()
  const draft = {
    paper: levels.map(l => ({ levelId: l.id, question: { id: l.questions[0].id } })),
    orders: levels.map(l => l.questions[0].options.map((_, i) => i).reverse()),
    answers: levels.map(l => {
      const q = l.questions[0]
      return errors.includes(l.knowledgePoint.slice(0, 4)) ? (q.answer + 1) % q.options.length : q.answer
    }),
    index: levels.length - 1,
  }
  await page.goto('/theory/mock')
  await page.evaluate(data => sessionStorage.setItem('solfege.theory.mock.draft.v1', JSON.stringify(data)), draft)
  await page.reload()
  await button(page, '交卷').click()
  await expect(page.getByText(`得分 ${levels.length - errors.length}/${levels.length}`, { exact: true })).toBeVisible()
}

test('模考按章回看原选择，答错再练后换一道同知识点题，返回时保留筛选和成绩', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await submit(page)
  await page.reload()
  await button(page, /回顾上次模考/).click()
  const chapter = button(page, /^和弦/)
  await chapter.click()
  await expect(chapter).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.exam-miss')).toHaveCount(1)
  await expect(page.locator('.exam-miss')).toContainText('原卷第 16 题')
  await expect(page.getByText(/你的答案/)).toBeHidden()
  await page.getByText('查看解析', { exact: true }).click()
  await expect(page.getByText('你的答案：小三和弦')).toBeVisible()
  await audit(page)
  const before = await state(page)
  const begin = button(page, '错题再练')
  await begin.click()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.getByText(/原卷选择了/)).toHaveCount(0)
  await button(page, '放大谱例').click()
  await page.keyboard.press('A')
  await button(page, '关闭大图').click()
  await expect(page.locator('.retake-feedback')).toHaveCount(0)
  const wrong = page.locator('.answer-option', { hasText: '小三和弦' })
  await page.keyboard.press((await wrong.locator('kbd').innerText()).toLowerCase())
  await expect(page.locator('.retake-feedback')).toContainText('答错了')
  await expect(page.locator('.retake-feedback')).toContainText('原卷选择了「小三和弦」')
  await audit(page)
  await page.keyboard.press('Enter')
  await button(page, '再练剩下 1 题').click()
  await page.getByText('大三和弦', { exact: true }).click()
  await expect(page.locator('.retake-feedback')).toContainText('答对了')
  await button(page, '听知识点示范').click()
  await expect(button(page, '停止')).toBeDisabled()
  await button(page, /^试听 A/).click()
  await button(page, '关闭声音示范').click()
  await button(page, '看本轮小结').click()
  await button(page, '换题巩固').click()
  await expect(page.locator('.retake-topic')).toHaveText('三和弦的构成')
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('谱例中的三和弦是什么？')
  await button(page, '返回成绩').click()
  await expect(begin).toBeFocused()
  await expect(chapter).toHaveAttribute('aria-pressed', 'true')
  expect(await state(page)).toEqual(before)
})

test('失效谱例不可盲答，可以跳过，再练时重载看图后答题', async ({ page }) => {
  const pattern = '**/theory/chord-major.svg'
  await page.route(pattern, route => route.abort())
  await submit(page, ['D-01'])
  await button(page, '错题再练').click()
  await expect(button(page, '重载谱例')).toBeVisible()
  await expect(page.locator('.answer-option:disabled')).toHaveCount(4)
  await page.keyboard.press('D')
  await expect(page.locator('.retake-feedback')).toHaveCount(0)
  await button(page, '先跳过').click()
  await expect(page.getByText('跳过 1 题。')).toBeVisible()
  await button(page, '再练剩下 1 题').click()
  await expect(button(page, '重载谱例')).toBeVisible()
  await page.unroute(pattern)
  await button(page, '重载谱例').click()
  await page.getByText('大三和弦', { exact: true }).click()
  await button(page, '看本轮小结').click()
  await expect(page.getByRole('heading', { name: '本轮答对 1/1 题' })).toBeFocused()
  expect((await state(page)).progress).toBeNull()
})

test('模考错题练习单只输出所选章节和谱例，默认不附原卷选择、分数或答案', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await submit(page)
  const before = await state(page)
  await button(page, /^和弦/).click()
  const enter = button(page, '制作练习单')
  await enter.click()
  await expect(page.getByRole('heading', { name: '模考错题练习单' })).toBeFocused()
  await expect(page.locator('.paper-questions > li')).toHaveCount(1)
  await expect(page.locator('.work-paper img')).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/)
  await audit(page)
  async function download() {
    const file = page.waitForEvent('download')
    await button(page, '下载练习单').click()
    return readFile(await (await file).path(), 'utf8')
  }
  const plain = await download()
  expect(plain).toContain('谱例中的三和弦是什么')
  expect(plain).not.toMatch(/<script|答案与解析|所以是 C 大三和弦|两个音构成什么音程|chord-major|原卷|37\/40|模考|wrongMarks/)
  await page.getByLabel('文末附答案与解析').check()
  expect(await download()).toContain('所以是 C 大三和弦')
  await button(page, '返回模考成绩').click()
  await expect(enter).toBeFocused()
  await enter.click()
  await expect(page.getByLabel('文末附答案与解析')).not.toBeChecked()
  expect(await state(page)).toEqual(before)
})

test('另一页修改成绩时停止导出，不能把不同试卷的题拼在一起', async ({ page, context }) => {
  await submit(page)
  await button(page, '制作练习单').click()
  await expect(button(page, '下载练习单')).toBeEnabled()
  const other = await context.newPage()
  await submit(other, [])
  await expect(page.getByRole('alert')).toContainText('本机模考记录已更改')
  await expect(button(page, '下载练习单')).toHaveCount(0)
  await page.reload()
  await button(page, /回顾上次模考/).click()
  await expect(page.getByText('得分 40/40')).toBeVisible()
  await expect(button(page, '错题再练')).toHaveCount(0)
  await expect(button(page, '制作练习单')).toHaveCount(0)
  await audit(page)
})

test('首页和学习报告提示本页未交卷进度，换卷后可以找回题号和选项', async ({ page }) => {
  await page.goto('/theory/mock')
  await button(page, '开始模拟考').click()
  await page.locator('.answer-option').first().click()
  await button(page, '下一题').click()
  await page.locator('.answer-option').last().click()
  const before = await state(page)
  await page.getByRole('link', { name: '返回首页' }).click()
  await expect(page.getByRole('link', { name: /乐理模拟卷 已答 2\/40/ })).toBeVisible()
  await page.getByRole('link', { name: '查看学习报告' }).click()
  await page.getByRole('link', { name: /模拟考.*继续第 2 题/ }).click()
  await button(page, '重新开始').click()
  await button(page, '撤销换卷').click()
  await expect(page.getByText('已答 2/40')).toBeVisible()
  await expect(page.locator('.answer-option').last()).toHaveAttribute('aria-pressed', 'true')
  expect(await state(page)).toEqual(before)
  await page.reload()
  await expect(page.getByText('第 2 / 40 题')).toBeVisible()
  expect(await state(page)).toEqual(before)
})

test('题库修订后恢复模考只要求重答受影响的题，其他答案和旧成绩保留', async ({ page }) => {
  await submit(page, [])
  const grade = (await state(page)).grade
  await button(page, '再考一次').click()
  const choices = page.locator('.answer-option')
  await expect(choices.first()).toBeEnabled()
  await choices.first().click()
  await button(page, '下一题').click()
  await expect(choices.last()).toBeEnabled()
  await choices.last().click()
  const before = await page.evaluate(() => {
    const key = 'solfege.theory.mock.draft.v1'
    const draft = JSON.parse(sessionStorage.getItem(key)!)
    draft.revisions[0] = 'old-revision'
    sessionStorage.setItem(key, JSON.stringify(draft))
    return draft
  })
  await page.reload()
  await expect(page.getByRole('status').filter({ hasText: '题库已更新' })).toContainText('1 道')
  await expect(page.getByText('第 1 / 40 题')).toBeVisible()
  await expect(page.getByText('已答 1/40')).toBeVisible()
  await expect(page.locator('.answer-option[aria-pressed="true"]')).toHaveCount(0)
  await expect(button(page, '交卷')).toBeDisabled()
  await button(page, '下一题').click()
  await expect(choices.last()).toHaveAttribute('aria-pressed', 'true')
  const after = JSON.parse((await state(page)).exam!)
  expect(after.answers[0]).toBeNull()
  expect(after.answers[1]).toBe(before.answers[1])
  expect(after.orders).toEqual(before.orders)
  expect((await state(page)).grade).toBe(grade)
})
