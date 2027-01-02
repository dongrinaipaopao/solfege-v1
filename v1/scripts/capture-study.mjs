#!/usr/bin/env node
/** 从解压后的软件包重拍 390 / 1366 两套界面，练习记录仅在临时浏览器中创建。
 * node scripts/capture-study.mjs http://127.0.0.1:4173 [输出文件夹] [--github]
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const baseURL = process.argv[2] ?? 'http://127.0.0.1:4173'
const output = resolve(process.argv[3] ?? resolve(import.meta.dirname, '../tests/screenshots'))
const gallery = Boolean(process.argv[3])
const github = process.argv.includes('--github')
if (github && (!gallery || process.argv[3].startsWith('--'))) throw new Error('请在 --github 前指定截图目录')
const featured = new Set(['listen', 'ledger', 'revisit', 'demo'])
await mkdir(output, { recursive: true })

// 仅从本地题库准备一份示例草稿。两套截图使用相同试题，成绩由页面正常交卷生成。
async function samplePaper() {
  const { createServer } = await import('vite')
  const local = await createServer({
    root: resolve(import.meta.dirname, '..'), configFile: false, appType: 'custom',
    server: { middlewareMode: true, watch: null, hmr: false }, optimizeDeps: { noDiscovery: true },
  })
  try {
    const { THEORY_LEVELS: levels } = await local.ssrLoadModule('/apps/web/src/theory/levels.ts')
    const missed = new Set(['B-01', 'C-01', 'D-01', 'D-02', 'D-03', 'E-01', 'E-02'])
    return {
      paper: levels.map(l => ({ levelId: l.id, question: { id: l.questions[0].id } })),
      answers: levels.map(l => {
        const q = l.questions[0]
        return missed.has(l.knowledgePoint.slice(0, 4)) ? (q.answer + 1) % q.options.length : q.answer
      }),
      index: levels.length - 1,
    }
  } finally { await local.close() }
}
const exam = gallery ? await samplePaper() : null
const browser = await chromium.launch()
async function capture(width, height) {
  const mobile = width < 700
  const context = await browser.newContext({
    baseURL, viewport: { width, height }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai',
    deviceScaleFactor: mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(10000)
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
  const link = name => page.getByRole('link', { name, exact: typeof name === 'string' })
  const setDay = day => page.clock.setFixedTime(new Date('2026-12-' + day + 'T10:00:00+08:00'))
  const shots = []
  async function shot(id) {
    if (!gallery && !featured.has(id)) return
    await page.mouse.move(0, 0)
    await page.locator('.offline-notice').waitFor({ state: 'hidden' })
    await page.evaluate(async () => {
      if (!document.querySelector('dialog[open]')) window.scrollTo(0, 0)
      await document.fonts.ready
      await Promise.all(Array.from(document.images, img => img.decode()))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '越界 ' + id)
    const path = resolve(output, id + '-' + width + (github ? '.jpg' : '.png'))
    await page.screenshot({
      path, animations: 'disabled', caret: 'hide',
      ...(github ? { type: 'jpeg', quality: 89 } : {}),
    })
    shots.push(id)
  }
  const answer = async labels => {
    await button(/开始 5 题/).click()
    for (const [i, label] of labels.entries()) {
      await page.getByText(label, { exact: true }).click()
      await button(i === labels.length - 1 ? '看结果' : '下一题').click()
    }
  }

  await setDay(29)
  await page.goto('/')
  await link(/开始今日一练/).waitFor()
  await page.waitForFunction(() => navigator.serviceWorker?.controller && !document.querySelector('.offline-notice'))
  await context.setOffline(true)
  await shot('home')
  if (gallery) {
    await button('离线练习包，可离线').click()
    await button('重新检查').click()
    await button('重新检查').waitFor()
    await shot('offline-pack')
    await button('关闭离线练习包').click()
  }
  await button('查找知识点').click()
  const finder = page.getByRole('dialog', { name: '查找知识点' })
  await finder.getByRole('searchbox').fill('三和弦')
  const chord = finder.getByRole('link', { name: /D-01/ })
  await chord.waitFor()
  await shot('finder')
  await chord.click()
  await button('听示范').waitFor()
  await shot('lesson')
  await button('放大谱例').click()
  await button('放大').click()
  await page.getByRole('dialog', { name: '查看谱例' }).getByRole('button', { name: /在全图中定位/ }).waitFor()
  await shot('reader')
  await page.keyboard.press('Escape')
  await button('听示范').click()
  await button('盲听一题').waitFor()
  await shot('demo')
  await button('关闭声音示范').click()
  await answer(['小三和弦', '小三度 + 大三度', '小三和弦', '大三度 + 大三度', 'E'])
  await link(/错题已记录/).click()
  await link(/制作练习单/).click()
  await page.locator('.work-paper img').waitFor()
  await shot('sheet')
  await page.goto('/theory/review')
  await button('只练错题').click()
  await button(/大三和弦/).click()
  await button('完成复习').click()
  await link('去听两个结尾').waitFor()
  await shot('letter')
  await link('去听两个结尾').click()
  await button('连听 A / B').waitFor()
  await shot('ferry')
  await setDay(30)
  await page.goto('/theory/review')
  await button(/开始回顾/).waitFor()
  await shot('revisit')
  await button(/开始回顾/).click()
  await button(/大三和弦/).click()
  await button('完成复习').click()
  await page.goto('/theory/room')
  await page.locator('.room-banner').waitFor()
  await shot('room')
  await page.goto('/theory/room/listen')
  // 只在本次截图的浏览器里固定选课抽样，让手机图和电脑图可以逐项对照。
  await button('节奏').waitFor()
  await page.evaluate(() => {
    const original = Math.random
    let seed = 42
    let remaining = 6
    Math.random = () => {
      if (--remaining === 0) Math.random = original
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      return seed / 2 ** 32
    }
  })
  await button('节奏').click()
  await shot('listen')
  await button(/开始听辨/).click()
  await button('播放题目').waitFor()
  await shot('listen-round')
  await page.goto('/theory/room/keys')
  await button(/选择 E4/).click()
  await button('确认三音').click()
  await button('分解听').waitFor()
  await shot('keys')
  await page.goto('/theory/room/rehearsal')
  await button(/^均分两下/).click()
  await button('核对节奏').click()
  await button('下一小节').click()
  await button(/^均分两下/).click()
  await button(/^先停再敲/).click()
  await shot('rehearsal')
  if (gallery) {
    await button('听鼓接力').click()
    const one = /^敲一下/, pair = /^均分两下/, late = /^先停再敲/
    for (const name of ['3/4', one, pair, late, pair, one, one]) await button(name).click()
    await shot('relay')
    await button('分享题码').click()
    await button('生成题卡').click()
    await link('保存题卡').waitFor()
    await shot('relay-invite')
    await button('回到出题').click()
    await button('传给同学').click()
    await button('听题').click()
    await button(pair).waitFor()
    for (const name of [one, pair, late, one, one, one, '核对鼓点']) await button(name).click()
    await page.getByRole('status').filter({ hasText: /第 2 小节第 1 拍/ }).waitFor()
    await shot('relay-check')
  }
  await page.goto('/theory/room')
  const order = page.locator('.studio-order').filter({ hasText: '三和弦的构成' })
  await order.getByRole('link', { name: '去备课' }).click()
  await answer(['大三和弦', '小三度 + 大三度', '小三和弦', '大三度 + 大三度', 'E'])
  await link(/回琴房交付/).click()
  await order.getByRole('button', { name: /交付给/ }).click()
  // 同一道谱例和学员回答便于在画册里比较手机与电脑布局。
  await page.evaluate(() => { window.restoreRandom = Math.random; Math.random = () => 0.05 })
  await order.getByRole('button', { name: /课后答疑/ }).click()
  await page.getByRole('img', { name: '题目谱例' }).waitFor()
  await page.evaluate(() => { Math.random = window.restoreRandom; delete window.restoreRandom })
  await button('选对了').click()
  await button('下一题').waitFor()
  await shot('after-class')
  await button('关闭').click()
  await button('课后小票').click()
  await button('生成今日纪念卡').waitFor()
  await shot('ledger')
  await button('生成今日纪念卡').click()
  await link('保存纪念卡').waitFor()
  await shot('card')
  await page.goto('/theory/report')
  await page.getByRole('heading', { name: '练得怎么样' }).waitFor()
  await shot('report')
  await button('掌握度试算').click()
  await page.getByRole('slider').press('ArrowLeft')
  await shot('forecast')
  await button('关闭试算').click()
  await page.goto('/theory/import')
  await button('填入示例').click()
  await button('校验并预览').click()
  await page.locator('.import-item summary').click()
  await shot('import')
  if (exam) {
    await page.evaluate(draft => sessionStorage.setItem('solfege.theory.mock.draft.v1', JSON.stringify(draft)), exam)
    await page.goto('/theory/mock')
    await button('交卷').click()
    await button(/^和弦/).click()
    await shot('mock-study')
    await button('错题再练').click()
    await page.getByText('大三和弦', { exact: true }).click()
    await page.locator('.retake-feedback').waitFor()
    await shot('mock-retry')
  }
  assert.deepEqual(errors, [])
  console.log(width, 'px · 断网 · ' + shots.join(' / '))
  await context.close()
}
try {
  await capture(390, 844)
  await capture(1366, github ? 850 : 768)
} finally {
  await browser.close()
}
