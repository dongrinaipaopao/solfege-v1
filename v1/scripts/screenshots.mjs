#!/usr/bin/env node
/**
 * 重拍产品截图（390×844 @2x 和 1366×768），输出到 tests/screenshots/。
 *
 * 用法：node scripts/screenshots.mjs [baseUrl] [--ferry-only]
 * 无 baseUrl 时自动在 :5177 起 dev server。需要先 npm install。
 *
 * 覆盖：首页、知识点树长图、学习报告（带示例进度）、
 *       模拟卷介绍/答题/结果、导入后的知识点树、音程转位概念页与谱例题面、
 *       琴房入口、视唱练习页与节奏游戏页（390 与 1366），另含附点与二分时值。
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { chromium } from 'playwright'

const root = path.resolve(import.meta.dirname, '..')
const output = path.join(root, 'tests/screenshots')
const ferryOnly = process.argv.includes('--ferry-only')
let base = process.argv.slice(2).find(arg => !arg.startsWith('--'))

async function reachable(url) {
  try {
    const response = await fetch(url)
    return response.ok
  } catch {
    return false
  }
}

let server
if (!base) {
  base = 'http://127.0.0.1:5177'
  if (!(await reachable(`${base}/theory`))) {
    server = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5177', '--bypass-lock'], {
      cwd: root,
      stdio: 'ignore',
    })
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (await reachable(`${base}/theory`)) break
      await new Promise(resolve => setTimeout(resolve, 300))
    }
  }
}
if (!(await reachable(`${base}/theory`))) {
  console.error(`✖ 无法访问 ${base}`)
  process.exit(1)
}

// 报告页需要一份有进度的示例数据，否则只能拍到空状态。
// 练习时间按截图当天的当地日期倒推，保证近七天周图每次都有多天样例。
const today = new Date()
function localDaysAgo(daysAgo, hours, minutes) {
  return new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - daysAgo,
    hours,
    minutes,
  ).toISOString()
}
const seed = {
  points: 37,
  upgrades: { room: 1, instrument: 1 },
  members: ['pitch', 'rhythm'],
  bestStars: {
    'theory-notation-01': 3,
    'theory-value-01': 2,
    'theory-rhythm-01': 2,
    'theory-interval-01': 1,
    'theory-chord-01': 2,
  },
  attempts: [
    ['theory-notation-01', 5, 3, 15, localDaysAgo(6, 9, 12)],
    ['theory-value-01', 4, 2, 11, localDaysAgo(4, 18, 20)],
    ['theory-rhythm-01', 4, 2, 12, localDaysAgo(3, 20, 5)],
    ['theory-interval-01', 3, 1, 8, localDaysAgo(1, 20, 15)],
    ['theory-chord-01', 4, 2, 11, localDaysAgo(0, 8, 40)],
  ].map(([levelId, correct, stars, points, at]) => ({
    levelId,
    correct,
    total: 5,
    maxCombo: correct,
    stars,
    points,
    finishedAt: at,
    answers: Array.from({ length: 5 }, (_, index) => ({ questionId: `q${index + 1}`, correct: index < correct })),
  })),
}

const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
const page = await context.newPage()

async function settle(target) {
  for (const frame of target.frames()) {
    await frame.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images).filter(image => image.currentSrc).map(image => image.decode()))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
  }
}

async function waitForEar(target, rhythm) {
  const frame = target.frameLocator('iframe[title="视唱练耳 AI 陪练"]')
  const score = rhythm ? '#vrvRhythmScore' : '#vrvPracticeScore'
  await frame.locator(rhythm ? '#tabRhythm.on' : '#tabPractice.on').waitFor()
  await frame.locator(score + ' svg g.note').first().waitFor({ state: 'visible' })
}

async function shot(name, { url, fullPage = false, target = page, example = false, prepare } = {}) {
  if (url) await target.goto(`${base}${url}`, { waitUntil: 'networkidle' })
  if (prepare) await prepare(target)
  await settle(target)
  const style = example
    ? `body::after { content: "示例数据"; ${fullPage ? 'display:block; text-align:center' : 'position:fixed; right:6px; bottom:6px'}; z-index:999; padding:4px 8px; color:white; background:#17233a; font-size:12px; border-radius:6px; }`
    : ''
  await target.screenshot({
    path: path.join(output, `${name}.png`),
    fullPage,
    style,
    animations: 'disabled',
    caret: 'hide',
  })
  console.log(`✓ ${name}.png`)
}

async function cleanShot(name, contextOptions, url, prepare) {
  const clean = await browser.newContext(contextOptions)
  try {
    const target = await clean.newPage()
    await shot(name, { target, url, prepare })
  } finally {
    await clean.close()
  }
}

async function ferryShots(width, options) {
  const clean = await browser.newContext(options)
  try {
    const target = await clean.newPage()
    await target.goto(`${base}/theory/theory-chord-01`)
    await target.getByRole('button', { name: /开始 5 题/ }).click()
    // 第一题故意选错，按真实流程触发来信。图中标注示例。
    for (const [index, answer] of ['小三和弦', '小三度 + 大三度', '小三和弦', '大三度 + 大三度', 'E'].entries()) {
      await target.getByText(answer, { exact: true }).click()
      await target.getByRole('button', { name: index === 4 ? '看结果' : '下一题' }).click()
    }
    await target.getByRole('link', { name: /错题已记录/ }).click()
    await target.getByRole('button', { name: '只练错题' }).click()
    await target.getByRole('button', { name: /大三和弦/ }).click()
    await target.getByRole('button', { name: '完成复习' }).click()
    const entry = target.getByRole('link', { name: '去听两个结尾' })
    await entry.waitFor()
    await target.evaluate(() => window.scrollTo(0, 0))
    await shot(`ferry-letter-${width}`, { target, example: true })
    await entry.click()
    await target.getByRole('button', { name: '直接进入配乐台' }).click()
    await target.getByRole('button', { name: /三音/ }).click()
    await target.getByRole('button', { name: /降半音/ }).click()
    await target.getByRole('button', { name: /试一题/ }).click()
    await target.getByRole('button', { name: 'F♯' }).click()
    await target.getByText('首答正确').waitFor()
    await shot(`ferry-transfer-${width}`, { target, fullPage: true, example: true })
  } finally {
    await clean.close()
  }
}

async function standardShots() {
  const desktop = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  await shot('home-1366', { target: desktop, url: '/' })
  await desktop.goto(`${base}/theory/theory-interval-01`)
  await desktop.getByRole('button', { name: '开始 5 题' }).click()
  await desktop.getByRole('img', { name: '谱例' }).evaluate(image => image.decode())
  await shot('quiz-1366', { target: desktop })
  await desktop.goto(`${base}/theory/mock`)
  await desktop.getByRole('button', { name: '开始模拟考' }).click()
  await desktop.keyboard.press('b')
  await desktop.keyboard.press('Enter')
  await desktop.getByText('第 2 / 40 题').waitFor()
  await shot('mock-1366', { target: desktop, example: true })
  await desktop.evaluate(data => localStorage.setItem('solfege.theory.v1', JSON.stringify(data)), seed)
  await shot('report-1366', { target: desktop, url: '/theory/report', example: true })
  await desktop.close()

  await shot('home-390', { url: '/theory' })
  await shot('theory-home', { url: '/theory', fullPage: true })

  await shot('theory-score-concept', { url: '/theory/theory-interval-02', fullPage: true })
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  await page.locator('img[src$="interval-inversion.svg"]').evaluate(image => image.decode())
  await shot('theory-score-question')

  // 注入进度后再拍报告，避免拍到空状态。
  await context.addInitScript(data => {
    localStorage.setItem('solfege.theory.v1', JSON.stringify(data))
  }, seed)
  await shot('theory-report', { url: '/theory/report', fullPage: true, example: true })
  await shot('theory-review', { url: '/theory/review', fullPage: true, example: true })

  await shot('theory-mock-intro', { url: '/theory/mock' })
  await page.getByRole('button', { name: '开始模拟考' }).click()
  await page.getByRole('button', { name: /^A/ }).click()
  await page.getByRole('button', { name: '下一题' }).click()
  await page.getByRole('button', { name: /^A/ }).click()
  await page.getByRole('button', { name: '下一题' }).click()
  await shot('theory-mock-quiz', { example: true })

  // 答完剩余题目再交卷：不写死题数，跟着页面走。
  for (let guard = 0; guard < 60; guard += 1) {
    const submit = page.getByRole('button', { name: '交卷' })
    if (await submit.isEnabled()) break
    await page.getByRole('button', { name: /^A/ }).click()
    const next = page.getByRole('button', { name: '下一题' })
    if (await next.isEnabled()) await next.click()
  }
  await page.getByRole('button', { name: '交卷' }).click()
  await shot('theory-mock-result', { fullPage: true, example: true })

  // 导入一道示例题，拍“导入关卡落在对应章节”的树。
  const csv = `level_id,level_title,chapter,knowledge_point,concept,question_id,prompt,option_a,option_b,option_c,option_d,answer,explanation,image
demo-shot,导入示例·节奏听辨,节奏,B-98 导入示例,机构自编的节奏题。,r1,在 4/4 拍中，四分音符是几拍？,1 拍,2 拍,半拍,4 拍,A,4/4 拍以四分音符为一拍，每小节四拍，所以四分音符占一拍。,`
  await page.goto(`${base}/theory/import`, { waitUntil: 'networkidle' })
  await page.locator('#csv-text').fill(csv)
  await page.getByRole('button', { name: '校验并预览' }).click()
  await page.getByRole('button', { name: /导入这 1 题/ }).click()
  await shot('theory-list-imported', { url: '/theory', fullPage: true, example: true })

  const mobile = {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  }
  const desktopViewport = { viewport: { width: 1366, height: 768 } }
  for (const [width, options] of [[390, mobile], [1366, desktopViewport]]) {
    await cleanShot(`studio-${width}`, options, '/theory/room')
    await cleanShot(`ear-practice-${width}`, options, '/ear', target => waitForEar(target, false))
    await cleanShot(`rhythm-${width}`, options, '/ear#rhythm', target => waitForEar(target, true))
    const dotted = width === 1366
    await cleanShot(`rhythm-${dotted ? 'dotted' : 'half'}-${width}`, options, '/ear#rhythm', async target => {
      await waitForEar(target, true)
      const frame = target.frameLocator('iframe')
      if (dotted) await frame.locator('.chart[data-id="dotted"]').click()
      else await frame.locator('#chartSelect').selectOption('rest')
      await frame.locator('#scoreLengths .scoreLength').filter({ hasText: dotted ? '1.5 拍' : '2 拍' }).first().waitFor()
    })
  }
}

try {
  if (!ferryOnly) await standardShots()
  await ferryShots(390, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await ferryShots(1366, { viewport: { width: 1366, height: 768 } })
} finally {
  await browser.close()
  if (server) server.kill()
}
