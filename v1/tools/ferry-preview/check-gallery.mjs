#!/usr/bin/env node
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

if (!process.argv[2]) throw Error('请传入解压后的海边琴房目录')
const url = pathToFileURL(resolve(process.argv[2], '00 从这里开始.html')).href

async function check(engine, width, height) {
  const browser = await engine.launch()
  const narrow = width <= 760
  try {
    const ctx = await browser.newContext({ viewport: { width, height }, offline: true,
      locale: 'zh-CN', hasTouch: narrow, isMobile: narrow, reducedMotion: 'reduce' })
    ctx.setDefaultTimeout(8000)
    const errors = []
    ctx.on('request', r => {
      if (!/^(file|data|blob):/.test(r.url())) errors.push(r.url().slice(0, 96))
    })
    ctx.on('page', page => {
      page.on('pageerror', e => errors.push(e.message.slice(0, 140)))
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)) })
    })
    const page = await ctx.newPage()
    await page.goto(url)
    const button = name => page.getByRole('button', { name, exact: true })
    const jump = page.getByRole('combobox', { name: '跳到画面' })
    const fits = async () => assert.ok(await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images).filter(img => img.src).map(img => img.decode()))
      return document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll('a,button,h1,h2,h3')).every(n => !n.offsetWidth || n.scrollWidth <= n.clientWidth + 1)
    }), '横向溢出 ' + width)
    await fits()
    if (process.argv[3]) await page.screenshot({ path: resolve(process.argv[3], 'album-' + width + '.png'), fullPage: true })
    const a = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    assert.deepEqual(a.violations.map(v => [v.id, v.nodes.map(n => n.target)]), [])
    await page.getByRole('link', { name: '翻阅画册' }).click()
    const count = await jump.locator('option').count()
    assert.equal(count, 26)
    assert.equal((await page.locator('.count').innerText()).trim(), '01 / ' + count)
    const sources = new Set()
    for (let i = 0; i < count; i++) {
      await jump.selectOption(String(i))
      await fits()
      for (const [type, ctl] of [['手机', '.mobile'], ['电脑', '.pc']]) {
        if (narrow) await button(type).click()
        const trigger = page.locator('.screens ' + ctl)
        const src = await trigger.locator('img').getAttribute('src')
        sources.add(src)
        if (i !== 0 && i !== count - 1 && !/(after-class|reader|rehearsal|relay|relay-invite|relay-check|mock-study|offline-pack)-/.test(src)) continue
        await trigger.click()
        const dialog = page.getByRole('dialog')
        await dialog.waitFor()
        assert.ok((await dialog.locator('img').getAttribute('src')).endsWith(src.split('/').pop()))
        await fits()
        await button('关闭大图').click()
        await dialog.waitFor({ state: 'hidden' })
      }
    }
    assert.equal(sources.size, count * 2)
    await button('下一页').click()
    assert.equal(await jump.inputValue(), '0')
    await button('上一页').click()
    assert.equal(await jump.inputValue(), String(count - 1))
    await button('上一页').press('ArrowRight')
    assert.equal(await jump.inputValue(), '0')
    await page.getByRole('link', { name: '回到页首' }).click()
    for (const [start, landing] of [['进入琴房试玩', '听辨三轮'], ['拆开小汐的信', '从错题开始']]) {
      const target = ctx.waitForEvent('page')
      await page.getByRole('link', { name: start }).click()
      const tab = await target
      await tab.getByRole('link', { name: landing, exact: true }).waitFor()
      assert.ok(await tab.evaluate(() => !window.opener && document.documentElement.scrollWidth <= innerWidth))
      await tab.close()
    }
    assert.deepEqual(errors, [])
    console.log('✓', engine.name(), width + 'px · 断网、两份试玩入口、' + sources.size + ' 张画面、放大与翻页、axe')
  } finally { await browser.close() }
}

for (const args of [[chromium, 1366, 768], [webkit, 320, 700], [chromium, 390, 844], [webkit, 834, 1112]]) await check(...args)
