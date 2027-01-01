#!/usr/bin/env node
/** 安装包复验。要求安装包已在本机启动，只使用新建的临时浏览器。
 * node scripts/check-installed.mjs http://127.0.0.1:4173
 */
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:4173')
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), '请输入安装包启动后显示的本机地址')
const browserTypes = process.argv[3] ? [({ chromium, webkit })[process.argv[3]]] : [chromium, webkit]
for (const engine of browserTypes) {
  assert.ok(engine, '浏览器参数应为 chromium 或 webkit')
  const browser = await engine.launch()
  try {
    const context = await browser.newContext({
      baseURL: base.origin, viewport: { width: 390, height: 844 }, locale: 'zh-CN',
      reducedMotion: 'reduce', hasTouch: true, isMobile: true, acceptDownloads: true,
    })
    const page = await context.newPage()
    const errors = []
    page.setDefaultTimeout(16000)
    page.on('pageerror', e => errors.push(e.message))
    const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
    const frame = page.frameLocator('iframe')
    await page.goto('/')
    await page.getByRole('link', { name: /开始今日一练/ }).waitFor()
    await page.waitForFunction(() => navigator.serviceWorker?.controller && !document.querySelector('.offline-notice'))
    await context.setOffline(true)
    console.log('✓ ' + engine.name() + ' · 只联网访问首页 · 已断网')
    await page.reload()
    await page.getByRole('link', { name: /开始今日一练/ }).waitFor()
    await page.goto('/challenge')
    const levels = button(/^第 \d+ 关/)
    await levels.first().waitFor()
    assert.equal(await levels.count(), 20)
    await levels.first().tap()
    await page.waitForURL('**/practice')
    await frame.getByText('C 大调音阶（上行）', { exact: true }).first().waitFor()
    await page.reload()
    await frame.locator('#btnStart').waitFor()
    await page.goto('/ear')
    await frame.locator('#btnStart').waitFor()
    await frame.locator('#tabRhythm').tap()
    await frame.locator('#vrvRhythmScore .current').first().waitFor()
    await frame.locator('#btnRhythmHit').tap()
    // WebKit 唤醒音频设备时会短暂显示「开启声音」。等试音真正开始再读分数。
    await frame.locator('#rhythmJudge').filter({ hasText: /^试音$/ }).waitFor({ timeout: 5500 })
    assert.equal(await frame.locator('#rhythmJudge').innerText(), '试音')
    assert.equal(await frame.locator('#rhythmScore').innerText(), '0')
    console.log('✓ 视唱地图 20 关、进入练习、重载、练耳谱面与鼓面试音')
    await page.goto('/pelagia.html')
    await page.locator('.key:visible').first().waitFor()
    assert.equal(await page.locator('.key:visible').count(), 9)
    await page.goto('/theory/room/listen')
    await button('和弦').tap()
    await button(/开始听辨/).tap()
    for (let i = 0; i < 3; i++) {
      await button('播放题目').tap()
      await button(/^选择 A/).tap()
      await page.locator('.listen-feedback').waitFor()
      await button(i === 2 ? '查看结果' : '下一轮').tap()
    }
    await button(/重听/).first().waitFor()
    const record = () => page.evaluate(() => localStorage.getItem('solfege.theory.v1'))
    const before = await record()
    await page.goto('/theory/room/rehearsal')
    await button(/^均分两下/).waitFor()
    await page.reload()
    await button(/^均分两下/).tap()
    await button('对照听').tap()
    await page.locator('.rhythm-source').filter({ hasText: '我的排法' }).waitFor()
    await button('核对节奏').tap()
    await button('下一小节').tap()
    await page.getByRole('heading', { name: '给休止留位置' }).waitFor()
    assert.equal(await record(), before)
    console.log('✓ 节奏排练可断网重载、对照听、换小节，不改变进度')
    await page.goto('/theory/room')
    await button(/查看课后小票/).tap()
    await button('生成今日纪念卡').tap()
    const png = page.waitForEvent('download')
    await page.getByRole('link', { name: '保存纪念卡' }).tap()
    const bytes = await readFile(await (await png).path())
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1080, 1350])
    console.log('✓ 浮光九键、听辨三轮、生成并保存 PNG')
    await page.goto('/theory/mock')
    await button('开始模拟考').tap()
    await page.locator('.answer-option').first().tap()
    await page.reload()
    await page.getByText('已恢复上次未交卷的作答').waitFor()
    await page.goto('/theory/report')
    const file = page.waitForEvent('download')
    await button('导出学习记录').tap()
    const data = await readFile(await (await file).path())
    assert.equal(JSON.parse(data.toString()).kind, 'solfege.theory.backup')
    const copy = page.waitForEvent('download')
    await page.getByLabel('导入学习记录（JSON）').setInputFiles({
      name: 'backup.json', buffer: data, mimeType: 'application/json',
    })
    await page.getByRole('heading', { name: '核对合并结果' }).waitFor()
    await button('下载副本并合并').tap()
    assert.match((await copy).suggestedFilename(), /导入前/)
    await page.getByText('学习记录已合并。', { exact: true }).waitFor()
    await page.goto('/theory/mock')
    await page.getByText('已恢复上次未交卷的作答').waitFor()
    assert.deepEqual(errors, [])
    console.log('✓ 模考续答、报告导出与合并、保留模考草稿')
  } finally {
    await browser.close()
  }
}
