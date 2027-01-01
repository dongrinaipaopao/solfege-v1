import { expect, test, type Page } from '@playwright/test'

const MOCK_QUESTION_COUNT = 40
const INTERVAL_ANSWERS = ['大三度', '小三度', '纯五度', '小六度', '纯五度']

async function answer(page: Page, answers: string[]) {
  for (const [index, answer] of answers.entries()) {
    await page.getByRole('button', { name: new RegExp(answer) }).click()
    await page.getByRole('button', { name: index < answers.length - 1 ? '下一题' : '看结果' }).click()
  }
}

async function playInterval(page: Page, answers = INTERVAL_ANSWERS) {
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  await answer(page, answers)
}

test('完整闯关：5 题全对拿到三星', async ({ page }) => {
  await page.goto('/theory')
  await expect(page.getByRole('heading', { name: '选一个知识点' })).toBeVisible()
  await page.getByRole('link', { name: /C-01 度数与音数/ }).click()

  await expect(page.getByRole('heading', { name: '音程的识别' })).toBeVisible()
  await playInterval(page)

  await expect(page.getByText('5 / 5')).toBeVisible()
  await expect(page.locator('[aria-label="3 星"]').first()).toBeVisible()
  await expect(page.getByText('+15')).toBeVisible()
})

test('错题本：答错自动收录并给出正确答案', async ({ page }) => {
  await page.goto('/theory/theory-interval-01')
  await page.getByRole('button', { name: /开始 5 题/ }).click()

  // 第一题故意选错，其余答对
  await page.getByRole('button', { name: /小三度/ }).click()
  await page.getByRole('button', { name: '下一题' }).click()
  const rest = INTERVAL_ANSWERS.slice(1)
  for (const [index, answerText] of rest.entries()) {
    await page.getByRole('button', { name: new RegExp(answerText) }).click()
    await page.getByRole('button', { name: index < rest.length - 1 ? '下一题' : '看结果' }).click()
  }

  await page.getByRole('link', { name: /错题已记录/ }).click()
  await expect(page.getByRole('heading', { name: '答错的题在这里' })).toBeVisible()
  await expect(page.getByText('正确答案：大三度')).toBeVisible()
  await expect(page.getByText('C、D、E 是 3 度')).toBeVisible()
})

test('题库导入：空选项与判分，删除后保留历史并推荐内置关', async ({ page }) => {
  const csv = `level_id,level_title,chapter,knowledge_point,concept,question_id,prompt,option_a,option_b,option_c,option_d,answer,explanation,image
demo-e2e,导入示例·节奏,节奏,B-99 导入测试,节奏是音的长短组合。,r1,四分音符是几拍（以四分音符为一拍）？,2 拍,,1 拍,4 拍,3,四分音符为一拍。,`

  await page.goto('/theory/import')
  await page.locator('#csv-text').fill(csv.replace(',3,四分音符', ',B,四分音符'))
  await page.getByRole('button', { name: '校验并预览' }).click()
  await expect(page.getByText('第 2 行：answer 指向的选项为空')).toBeVisible()
  await expect(page.getByRole('button', { name: /导入这 1 题/ })).toHaveCount(0)

  await page.locator('#csv-text').fill(csv)
  await page.getByRole('button', { name: '校验并预览' }).click()
  await expect(page.getByText('1 关 · 1 题')).toBeVisible()
  await page.getByRole('button', { name: /导入这 1 题/ }).click()

  await page.goto('/theory')
  await page.getByRole('link', { name: /导入示例·节奏/ }).click()
  await page.getByRole('button', { name: /开始 1 题/ }).click()
  await page.getByRole('button', { name: /1 拍/ }).click()
  await expect(page.getByText('答对了', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '看结果', exact: true }).click()
  await expect(page.getByText('1 / 1', { exact: true })).toBeVisible()

  await page.goto('/theory/import')
  await page.getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('已删除')
  await page.goto('/')
  await expect(page.getByRole('link', { name: /练这一关/ })).toHaveAttribute('href', '/theory/theory-notation-01')
  await expect(page.getByText(/所有知识点都已掌握/)).toHaveCount(0)
  await page.goto('/theory/report')
  await expect(page.getByRole('link', { name: /下一步练/ })).toHaveAttribute('href', '/theory/theory-notation-01')
  await expect(page.getByText(/所有知识点都已掌握/)).toHaveCount(0)
  await expect(page.getByRole('region', { name: '近七天练习' }).getByRole('status')).toContainText('答对 1/1 题')
})

test('专项复习仅出现错题，正确订正移出且星星、练习点不变', async ({ page }) => {
  await page.goto('/theory/theory-interval-01')
  await playInterval(page, ['小三度', '大三度', ...INTERVAL_ANSWERS.slice(2)])
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('solfege.theory.v1')!))
  const initial = await progress()
  await page.getByRole('link', { name: /错题已记录/ }).click()
  await page.getByRole('button', { name: /只练错题/ }).click()
  await expect(page.getByText(/正确答案/)).toHaveCount(0)
  const choice = page.getByRole('button', { name: /大三度/ })
  await expect(choice).toBeEnabled()
  const key = await choice.getAttribute('aria-keyshortcuts')
  await page.keyboard.press(key!.toLowerCase())
  await expect(page.getByText(/C、D、E 是 3 度/)).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByText('第 2 / 2 题')).toBeVisible()
  await page.getByRole('button', { name: /小三度/ }).click()
  await page.getByRole('button', { name: /完成复习/ }).click()
  await page.reload()
  await expect(page.getByText('还没有错题。')).toBeVisible()
  const after = await progress()
  expect(after.attempts).toHaveLength(3)
  expect(after.bestStars).toEqual(initial.bestStars)
  expect(after.points).toEqual(initial.points)
})

test('琴房：闯关练习点可以升级琴房', async ({ page }) => {
  await page.goto('/theory/theory-interval-01')
  await playInterval(page)
  await page.goto('/theory/room')

  await expect(page.getByText('练习点').first()).toBeVisible()
  await expect(page.getByText('15', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '10 点' }).click()
  await expect(page.getByText('Lv.1 / 2')).toBeVisible()
  await expect(page.getByText('5', { exact: true }).first()).toBeVisible()
})


test('模拟卷：答完 40 题才能交卷并看到成绩', async ({ page }) => {
  await page.goto('/theory/mock')
  await page.getByRole('button', { name: '开始模拟考' }).click()

  await expect(page.getByRole('button', { name: '交卷' })).toBeDisabled()
  for (let index = 0; index < MOCK_QUESTION_COUNT; index += 1) {
    await page.getByRole('button', { name: /^A/ }).click()
    if (index + 1 < MOCK_QUESTION_COUNT) await page.getByRole('button', { name: '下一题' }).click()
  }
  await page.getByRole('button', { name: '交卷' }).click()

  await expect(page.getByRole('heading', { name: '模拟考成绩' })).toBeVisible()
  await expect(page.getByText(/得分 \d+\/40/)).toBeVisible()
  await expect(page.getByRole('heading', { name: '错题清单' })).toBeVisible()
  const score = await page.getByText(/得分 \d+\/40/).textContent()
  await page.reload()
  await page.getByRole('button', { name: /回顾上次模考/ }).click()
  await expect(page.getByText(score!, { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: '错题清单' })).toBeVisible()
})

test('模拟卷：刷新后接着上次的作答，重新开始才清空', async ({ page }) => {
  await page.goto('/theory/mock')
  await page.getByRole('button', { name: '开始模拟考' }).click()
  await page.getByRole('button', { name: /^A/ }).click()
  await page.getByRole('button', { name: '下一题' }).click()
  await page.getByRole('button', { name: /^B/ }).click()

  await page.reload()
  await expect(page.getByText('已恢复上次未交卷的作答')).toBeVisible()
  await expect(page.getByText('已答 2/40')).toBeVisible()
  await expect(page.getByText('第 2 / 40 题')).toBeVisible()

  await page.getByRole('button', { name: '重新开始' }).click()
  await expect(page.getByText('已答 0/40')).toBeVisible()
  await expect(page.getByText('已恢复上次未交卷的作答')).toBeHidden()
})

test('知识点树：按记谱→调式分章，章内有进度', async ({ page }) => {
  await page.goto('/theory')
  // 知识点数量随内容扩容变化，用正则匹配「N 章 · M 个知识点」结构而非固定数字
  await expect(page.getByText(/5 章 · \d+ 个知识点/)).toBeVisible()
  for (const chapter of ['记谱', '节奏', '音程', '和弦', '调式']) {
    const heading = page.getByRole('heading', { name: new RegExp(chapter) })
    await expect(heading).toBeVisible()
    const section = page.locator('section').filter({ has: heading })
    const links = await section.getByRole('link').count()
    expect(links).toBeGreaterThanOrEqual(4)
    await expect(section.getByText(new RegExp(`已掌握 0/${links}`))).toBeVisible()
  }
  await expect(page.getByText('七和弦与属七', { exact: true })).toBeVisible()
  await expect(page.getByText('调号与五度圈', { exact: true })).toBeVisible()
})

test('学习记录：导出、确认清空、重新导入后恢复闯关进度', async ({ page }, testInfo) => {
  await page.goto('/theory/theory-interval-01')
  await playInterval(page)
  await page.goto('/theory/report')
  const backup = page.getByRole('region', { name: '学习记录备份' })
  const downloaded = page.waitForEvent('download')
  await backup.getByRole('button', { name: '导出学习记录' }).click()
  const saved = testInfo.outputPath('backup.json')
  await (await downloaded).saveAs(saved)
  await page.getByRole('button', { name: '清空本机数据' }).click()
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.getByText('5 / 5', { exact: false }).first()).toBeVisible()
  await page.getByRole('button', { name: '清空本机数据' }).click()
  await page.getByRole('button', { name: '确认清空' }).click()
  await expect(page.getByText('还没有练习记录。')).toBeVisible()
  await expect(backup.getByRole('status')).toHaveText('本机学习记录已清空。')
  const beforeImport = page.waitForEvent('download')
  await page.getByLabel('导入学习记录（JSON）').setInputFiles(saved)
  await expect(backup.getByRole('heading', { name: '核对合并结果' })).toBeFocused()
  await expect(page.getByText('还没有练习记录。')).toBeVisible()
  await backup.getByRole('button', { name: '下载副本并合并' }).click()
  expect((await beforeImport).suggestedFilename()).toContain('导入前')
  await expect(backup.getByRole('status')).toHaveText('学习记录已合并。')
  await expect(page.getByRole('region', { name: '近七天练习' }).getByRole('status')).toContainText('答对 5/5 题')
  await page.goto('/theory')
  await expect(page.getByRole('link', {name: /C-01 度数与音数/})).toContainText('最佳 ★★★')
})

test('关卡断点续答：恢复第 3 题和末题反馈，结算仅入账一次', async ({ page }) => {
  const readDraft = () => page.evaluate(() => sessionStorage.getItem('solfege.theory.level.draft.v1'))
  await page.goto('/theory/theory-interval-01')
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  for (const option of [/^[A-D].*大三度/, /^[A-D].*小三度/]) {
    await page.getByRole('button', { name: option }).click()
    await page.getByRole('button', { name: '下一题' }).click()
  }
  await expect.poll(async () => JSON.parse(await readDraft() ?? 'null')).toMatchObject({
    levelId: 'theory-interval-01', index: 2, answers: { q1: 0, q2: 1 },
  })

  await page.getByRole('link', { name: '回首页' }).click()
  await page.getByRole('link', { name: /继续上次练习/ }).click()
  await expect(page.getByText('第 3 / 5 题', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('第 3 / 5 题', { exact: true })).toBeVisible()
  await expect(page.getByText('已恢复上次未答完的作答')).toBeVisible()
  await expect(page.getByText('连击 ×2')).toBeVisible()
  for (const option of INTERVAL_ANSWERS.slice(2, -1)) {
    await page.getByRole('button', { name: new RegExp(option) }).click()
    await page.getByRole('button', { name: '下一题' }).click()
  }
  const lastOption = page.getByRole('button', { name: new RegExp(INTERVAL_ANSWERS.at(-1)!) })
  await lastOption.click()
  await expect(page.getByText('答对了', { exact: true })).toBeVisible()
  const readAttempts = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('solfege.theory.v1') ?? '{}').attempts ?? [],
  )
  expect(await readAttempts()).toHaveLength(0)
  await page.reload()
  await expect(page.getByText('第 5 / 5 题', { exact: true })).toBeVisible()
  await expect(page.getByText('答对了', { exact: true })).toBeVisible()
  await expect(lastOption).toBeDisabled()
  expect(await readAttempts()).toHaveLength(0)
  await page.getByRole('button', { name: '看结果', exact: true }).click()
  await expect(page.getByText('5 / 5', { exact: true })).toBeVisible()
  await expect.poll(readDraft).toBeNull()
  const attempts = await readAttempts()
  expect(attempts).toHaveLength(1)
  expect(attempts[0]).toMatchObject({ correct: 5, total: 5 })
  expect(new Set(attempts[0].answers.map((item: { questionId: string }) => item.questionId)).size).toBe(5)
})

test('演示身份深链：直达 /practice 和刷新均保留练习页与本机身份', async ({ page }) => {
  const paths: string[] = []
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) paths.push(new URL(frame.url()).pathname)
  })
  async function expectPractice() {
    await expect(page.locator('iframe')).toHaveAttribute('src', '/legacy/index.html')
    await expect(page).toHaveURL('/practice')
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('solfege.demo.identity.v1') ?? 'null'),
    )).toMatchObject({ version: 1, kind: 'local-demo' })
  }

  await page.goto('/practice')
  await expectPractice()
  await page.reload()
  await expectPractice()
  expect(paths).not.toContain('/login')
})

test('坏备份拒绝：版本不符时显示错误并保留掌握度与学习记录', async ({ page }) => {
  await page.goto('/theory/theory-interval-01')
  await playInterval(page, ['小三度', ...INTERVAL_ANSWERS.slice(1)])
  await page.goto('/theory/report')
  const chapter = page.locator('section').filter({ has: page.getByRole('heading', { name: /音程/ }) })
  async function expectProgress() {
    await expect(chapter.getByText('80%', { exact: true })).toBeVisible()
    await expect(chapter.getByText(/已答 5 题 · 最佳/)).toBeVisible()
  }
  await expectProgress()
  const readProgress = () => page.evaluate(() => localStorage.getItem('solfege.theory.v1'))
  const before = await readProgress()
  expect(before).not.toBeNull()

  await page.getByLabel('导入学习记录（JSON）').setInputFiles({
    name: 'wrong-version.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ kind: 'solfege.theory.backup', version: 999 })),
  })
  const notice = page.getByRole('region', { name: '学习记录备份' }).getByRole('status')
  await expect(notice).toHaveText('备份格式有误：文件类型或版本')
  await expect(notice).toBeVisible()
  await expectProgress()
  expect(await readProgress()).toBe(before)
  await expect(page.getByRole('button', { name: '导出学习记录' })).toBeEnabled()
})
