#!/usr/bin/env node
/** 从解压后的软件包重拍 390 / 1366 两套界面，练习记录仅在临时浏览器中创建。
 * node scripts/capture-study.mjs http://127.0.0.1:4173 [输出文件夹]
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const baseURL = process.argv[2] ?? 'http://127.0.0.1:4173'
const output = resolve(process.argv[3] ?? resolve(import.meta.dirname, '../tests/screenshots'))
const gallery = Boolean(process.argv[3])
const featured = new Set(['listen', 'ledger', 'revisit', 'demo'])
await mkdir(output, { recursive: true })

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
    await page.screenshot({ path: resolve(output, id + '-' + width + '.png'), animations: 'disabled', caret: 'hide' })
    shots.push(id)
  }
  const answer = async labels => {
    await button(/开始 5 题/).click()
    for (const [i, label] of labels.entries()) {
      await page.getByText(label, { exact: true }).click()
      await button(i === labels.length - 1 ? '看结果' : '下一题').click()
    }
  }

  await setDay(28)
  await page.goto('/')
  await link(/开始今日一练/).waitFor()
  await page.waitForFunction(() => navigator.serviceWorker?.controller && !document.querySelector('.offline-notice'))
  await context.setOffline(true)
  await shot('home')
  await page.goto('/theory/theory-chord-01')
  await button('听示范').waitFor()
  await shot('lesson')
  await button('听示范').click()
  await button('盲听一题').waitFor()
  await shot('demo')
  await button('关闭声音示范').click()
  await answer(['小三和弦', '小三度 + 大三度', '小三和弦', '大三度 + 大三度', 'E'])
  await link(/错题已记录/).click()
  await button('只练错题').click()
  await button(/大三和弦/).click()
  await button('完成复习').click()
  await link('去听两个结尾').waitFor()
  await shot('letter')
  await link('去听两个结尾').click()
  await button('连听 A / B').waitFor()
  await shot('ferry')
  await setDay(29)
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
  await page.goto('/theory/room')
  const order = page.locator('.studio-order').filter({ hasText: '三和弦的构成' })
  await order.getByRole('link', { name: '去备课' }).click()
  await answer(['大三和弦', '小三度 + 大三度', '小三和弦', '大三度 + 大三度', 'E'])
  await link(/回琴房交付/).click()
  await order.getByRole('button', { name: /交付给/ }).click()
  await button('课后小票').click()
  await button('生成今日纪念卡').waitFor()
  await shot('ledger')
  await button('生成今日纪念卡').click()
  await link('保存纪念卡').waitFor()
  await shot('card')
  await page.goto('/theory/report')
  await page.getByRole('heading', { name: '练得怎么样' }).waitFor()
  await shot('report')
  await page.goto('/theory/import')
  await button('填入示例').click()
  await button('校验并预览').click()
  await page.locator('.import-item summary').click()
  await shot('import')
  assert.deepEqual(errors, [])
  console.log(width, 'px · 断网 · ' + shots.join(' / '))
  await context.close()
}
try {
  await capture(390, 844)
  await capture(1366, 768)
} finally {
  await browser.close()
}
