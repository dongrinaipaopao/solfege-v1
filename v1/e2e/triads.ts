import { expect, type Page } from '@playwright/test'

export async function answerTriads(page: Page, missFirst = false) {
  const answers = [missFirst ? '小三和弦' : '大三和弦', '小三度 + 大三度', '小三和弦', '大三度 + 大三度', 'E']
  for (const [i, answer] of answers.entries()) {
    // 精确匹配 E，选项里还有「降 E」。
    await page.getByText(answer, { exact: true }).click()
    await page.getByRole('button', { name: i === 4 ? '看结果' : '下一题' }).click()
  }
}

export async function missTriad(page: Page) {
  await page.goto('/theory/theory-chord-01')
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  await answerTriads(page, true)
  await expect(page.getByText('4 / 5', { exact: true })).toBeVisible()
  await expect(page.getByText('小汐来信')).toHaveCount(0)
}

export async function correctTriad(page: Page) {
  await page.getByRole('link', { name: /错题已记录/ }).click()
  await page.getByRole('button', { name: '只练错题' }).click()
  await page.getByRole('button', { name: /大三和弦/ }).click()
  await expect(page.getByText('小汐来信')).toHaveCount(0)
  await page.getByRole('button', { name: '完成复习' }).click()
  await expect(page.getByRole('heading', { name: '错题都订正好了' })).toBeFocused()
}
