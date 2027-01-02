#!/usr/bin/env node
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'

const studio = process.argv.includes('--studio')
const input = process.argv.slice(2).find(arg => !arg.startsWith('--'))
const url = pathToFileURL(resolve(input || resolve(import.meta.dirname, '../../../release/' + (studio ? '海边琴房' : '小汐来信') + '-离线试玩.html'))).href
const allLevels = process.argv.includes('--all-levels')

// 样式、立绘和题图可以反复引用同一张图，但每份 HTML 只随带一份数据。
const html = await readFile(new URL(url), 'utf8')
const credits = html.match(/<template id="software-notices">([\s\S]*?)<\/template>/)?.[1] ?? ''
assert.match(credits, /MIT License/)
assert.match(credits, /## react - /)
assert.match(credits, /## react-dom - /)
const images = html.match(/data:image\/[\w+.-]+;base64,[A-Za-z0-9+/=]+/g) ?? []
assert.ok(images.length > 0, '未找到内嵌插图')
assert.equal(new Set(images).size, images.length, '单文件有重复内嵌的图片')
console.log('✓ ' + images.length + ' 张内嵌插图无重复')

// 全关核对时使用应用测试刚刚编译的题库，逐题选择已登记的答案。
// 这项检查只能验证展示与判分一致，内容是否正确仍要教师复核。
async function checkLevels(page) {
  await import('../../tests/app/support/register.mjs')
  const { THEORY_LEVELS: levels } = await import('../../tests/app/.build/apps/web/src/theory/levels.js')
  let questions = 0
  for (const level of levels) {
    await page.getByRole('link', { name: '选关', exact: true }).click()
    await page.locator('a[href="/theory/' + level.id + '"]').click()
    await page.getByRole('button', { name: /开始 5 题/ }).waitFor()
    await fits(page)
    await page.getByRole('button', { name: /开始 5 题/ }).click()
    for (const question of level.questions) {
      const escaped = question.options[question.answer].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const option = page.getByRole('button', { name: new RegExp('^[A-D]\\s*' + escaped + '$') })
      await option.waitFor()
      await fits(page)
      await option.click()
      await page.getByText('答对了', { exact: true }).waitFor()
      await fits(page)
      questions++
      await page.keyboard.press('Enter')
    }
    await page.getByRole('heading', { name: '全对，漂亮' }).waitFor()
    await fits(page)
  }
  return levels.length + ' 关 / ' + questions + ' 题全对结算'
}

async function fits(page) {
  const fit = await page.evaluate(async () => {
    await Promise.all(Array.from(document.images, image => image.decode()))
    return document.documentElement.scrollWidth <= window.innerWidth
  })
  assert.ok(fit, '页面横向溢出')
}

async function checkBackdrop(page, selector, name) {
  const image = await readFile(resolve(import.meta.dirname, '../../apps/web/public/studio', name), 'base64')
  const ok = await page.locator(selector).evaluate(async (element, data) => {
    if (!getComputedStyle(element, '::before').backgroundImage.includes(data)) return false
    const img = new Image()
    img.src = 'data:image/webp;base64,' + data
    await img.decode()
    return img.naturalWidth > 0
  }, image)
  assert.ok(ok, selector + ' 缺少琴房背景 ' + name)
}

async function checkStudio(page, button, link) {
  const home = () => link(/试玩首页/).click()
  const heading = name => page.getByRole('heading', { name, exact: true }).waitFor()
  const check = async name => { await heading(name); await fits(page) }
  await check('海边琴房')
  await link('听辨三轮').click()
  await check('听辨小课')
  await link(/节奏听写/).click()
  await check('听出空白的位置')
  await checkBackdrop(page, '.rhythm-room', 'room-3.webp')
  await button('看提示').click()
  await button(/^先停再敲/).click()
  await button('对照听').click()
  await page.getByText('我的排法', { exact: true }).waitFor()
  await button('核对节奏').click()
  await button('下一小节').click()
  await check('听准最后两拍')
  await button('听鼓接力').click()
  await check('拼两小节')
  const pattern = [/^先停再敲/, /^敲一下/, /^均分两下/, /^均分两下/]
  for (const label of pattern) await button(label).click()
  await button('分享题码').click()
  await button('生成题卡').click()
  await link('保存题卡').waitFor()
  await check('给同学的题卡')
  const [invite] = await Promise.all([page.waitForEvent('download'), link('保存题卡').click()])
  assert.equal(invite.suggestedFilename(), '听鼓接力-2-058-1.png')
  await button('回到出题').click()
  await button('传给同学').click()
  await check('先听，再还原')
  await button('听题').click()
  await check('拼回原来的鼓点')
  for (const label of pattern) await button(label).click()
  await button('核对鼓点').click()
  await check('接住啦！')
  await button('回到排练').click()
  await check('听准最后两拍')
  await link('返回听辨').click()
  await check('听辨小课')
  await link(/琴键小课/).click()
  await button('听目标').waitFor()
  await checkBackdrop(page, '.keys-room', 'room-0.webp')
  await button(/选择 E4/).click()
  await button('确认三音').click()
  await button('下一轮').waitFor()
  await fits(page)
  await link('返回听辨').click()
  await check('听辨小课')
  await button('音程').click()
  await button(/开始听辨/).click()
  for (let i = 0; i < 3; i++) {
    await button('播放题目').click()
    await button(/^选择 A/).click({ timeout: 10000 })
    await page.locator('.listen-feedback').waitFor()
    await fits(page)
    await button(i === 2 ? '查看结果' : '下一轮').click()
  }
  await button(/重听/).first().click()
  await button(/^试听 B/).click()
  await button('关闭声音示范').click()
  await home()
  await button('载入示例进度').click()
  await check('还记得这几题吗？')
  await button('开始回顾 · 1 题').click()
  await button(/大三度/).click()
  await button('完成复习').click()
  await check('今天的回顾完成了')
  await button('只练错题').click()
  await button(/大三和弦/).click()
  await button('完成复习').click()
  await link('去听两个结尾').click()
  await button('连听 A / B').click()
  await button('选 A').click({ timeout: 18000 })
  await button(/动手改编/).click()
  await button(/三音/).click()
  await button(/降半音/).click()
  await button(/试一题/).click()
  await button('F♯').click()
  await button(/听听 F♯/).click()
  await button(/^试听 B/).click()
  assert.equal(await button(/^分步听/).textContent(), 'D4 · F4 · A4')
  await button('关闭声音示范').click()
  await link('完成，回错题本').click()
  await check('回顾安排好了')
  await home()
  await link(/我的琴房/).click()
  await check('我的琴房')
  const banner = page.locator('.room-banner')
  await banner.click()
  await banner.click()
  await page.locator('.xiaoxi-face').waitFor()
  assert.ok(await page.locator('.xiaoxi-face').evaluate(n => getComputedStyle(n).backgroundImage.includes('data:image/webp')))
  await page.locator('.studio-order').filter({ hasText: '三和弦的构成' }).getByRole('link', { name: '去备课' }).click()
  await button('听示范').click()
  await button('连听 A / B').click()
  await button('关闭声音示范').click()
  await button(/开始 5 题/).click()
  for (const [i, answer] of ['大三和弦', '小三度 + 大三度', '小三和弦', '大三度 + 大三度', 'E'].entries()) {
    await page.getByText(answer, { exact: true }).click()
    await button(i === 4 ? '看结果' : '下一题').click()
  }
  await link(/回琴房交付/).click()
  await button(/交付给/).click()
  await page.locator('.studio-order[data-done=true]').waitFor()
  await fits(page)
  await button(/课后答疑/).click()
  await check('课后答疑')
  for (let i = 0; i < 3; i++) {
    await button(i ? '再想想' : '选对了').click()
    await page.locator('.class-result').waitFor()
    await fits(page)
    if (!i) {
      await button('听本课示范').click()
      await button(/^试听 A/).click()
      await button('关闭声音示范').click()
    }
    await button(i === 2 ? '结束答疑' : '下一题').click()
  }
  await button('课后小票').click()
  await page.locator('.ledger-cover img').evaluate(image => image.decode())
  await fits(page)
  await button('生成今日纪念卡').click()
  await page.locator('.ledger-preview img').evaluate(image => image.decode())
  await fits(page)
  const download = page.waitForEvent('download')
  await link('保存纪念卡').click()
  const png = await download
  assert.match(png.suggestedFilename(), /^海边琴房-\d{4}-\d{2}-\d{2}-试玩\.png$/)
  const bytes = await readFile(await png.path())
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1080, 1350])
  await button('回到小票').click()
  await button('关闭').click()
  await home()
  await link(/学习报告/).click()
  await check('练得怎么样')
  assert.equal(await button(/导入备份|清空学习记录/).count(), 0)
  assert.equal(await link('备份与恢复').count(), 0)
  await button('掌握度试算').click()
  await page.getByRole('slider').press('Home')
  await fits(page)
  await button('关闭试算').click()
  await home()
  await link(/模拟卷/).click()
  await check('乐理模拟卷')
  // 固定示例卷的随机源，按真实按钮提交，确保第一道和弦题为带谱的 D-01。
  await page.evaluate(() => { window.examRandom = Math.random; Math.random = () => 0.99999 })
  await button('开始模拟考').click()
  await page.evaluate(() => { Math.random = window.examRandom; delete window.examRandom })
  await fits(page)
  if (allLevels) {
    for (let i = 0; i < 40; i++) {
      await page.locator('.answer-option').nth(1).click()
      if (i < 39) await button('下一题').click()
    }
    await button('交卷').click()
    await check('模拟考成绩')
    const original = await page.locator('.exam-score').textContent()
    await button(/^和弦/).click()
    await button('错题再练').click()
    await page.getByText('大三和弦', { exact: true }).click()
    await page.getByText(/原卷选择了「小三和弦」/).waitFor()
    await fits(page)
    await button('返回成绩').click()
    await button('制作练习单').click()
    await check('模考错题练习单')
    const ready = page.waitForEvent('download')
    await button('下载练习单').click()
    const file = await ready
    const contents = await readFile(await file.path(), 'utf8')
    assert.match(contents, /谱例中的三和弦是什么/)
    assert.match(contents, /data:image\/svg\+xml;base64,/)
    assert.doesNotMatch(contents, /原卷选择|答案与解析|<script|wrongMarks/)
    await button('返回模考成绩').click()
    assert.equal(await page.locator('.exam-score').textContent(), original)
  }
  assert.deepEqual(await page.evaluate(() => window.storageTouches), [])
  await button('重置试玩').click()
  await button('取消').click()
  await button('重置试玩').click()
  await button('确认重置').click()
  await check('海边琴房')
  await page.getByText('离线试玩', { exact: true }).waitFor()
  await link(/错题本/).click()
  await page.getByText('还没有错题。').waitFor()
  assert.deepEqual(await page.evaluate(() => window.storageTouches), [])
  await page.reload()
  await check('海边琴房')
}

async function check(engine, width, height) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ offline: true, acceptDownloads: true, viewport: { width, height } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 160)) })
    page.on('request', request => {
      const path = request.url()
      if (path !== url && !/^(blob:|data:)/.test(path)) errors.push(path.slice(0, 100))
    })
    await page.addInitScript(() => {
      // 即使应用捕获了浏览器拒绝访问的异常，也要能发现真实存储访问。
      window.storageTouches = []
      for (const key of ['localStorage', 'sessionStorage']) {
        Object.defineProperty(window, key, { get() {
          window.storageTouches.push(key)
          throw Error('试玩不应访问浏览器存档')
        } })
      }
    })
    const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
    const link = name => page.getByRole('link', { name, exact: typeof name === 'string' })
    page.setDefaultTimeout(6000)
    await page.goto(url)
    if (studio) await checkStudio(page, button, link)
    else {
      await link('从错题开始').waitFor()
      await fits(page)
      await link('从错题开始').click()
      await button('只练错题').click()
      await button(/大三和弦/).click()
      await button('完成复习').click()
      await link('去听两个结尾').waitFor()
      await fits(page)
      await link('去听两个结尾').click()
      await button('连听 A / B').click()
      await button('选 B').click({ timeout: 18000 })
      await button(/动手改编/).click()
      await button(/三音/).click()
      await button(/降半音/).click()
      await page.getByText('播放完毕').waitFor({ timeout: 10000 })
      const download = page.waitForEvent('download', { timeout: 10000 })
      await button('保存 WAV').click()
      const wav = await readFile(await (await download).path())
      assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
      assert.equal(wav.length, 44 + 12 * 32000 * 4)
      await button(/试一题/).click()
      await button('F♯').click()
      await page.getByText('首答正确').waitFor()
      await fits(page)
      await link('完成，回错题本').click()
      await page.getByText('还没有错题。').waitFor()
      await link('去练一关').click()
      await page.getByRole('heading', { name: '选一个知识点' }).waitFor()
      assert.equal(await page.locator('.level-tile').count(), 40)
      await fits(page)
      assert.deepEqual(await page.evaluate(() => window.storageTouches), [])
      await page.reload()
      await link('从错题开始').waitFor()
      await link('直接听配乐').click()
      assert.equal(await page.getByRole('checkbox').isChecked(), false)
      await link(/我的琴房/).click()
      await link('从错题开始').waitFor()
    }
    const result = allLevels ? await checkLevels(page) : '选关页'
    assert.deepEqual(await page.evaluate(() => window.storageTouches), [])
    assert.deepEqual(errors, [])
    const flow = studio ? '听辨、节奏听写、听鼓接力与题卡、琴键、隔天回顾、来信、换题、交付、答疑、纪念卡下载、报告、模考' : '订正、改编、WAV、换题'
    console.log('✓ ' + engine.name() + ' ' + width + 'px · 离线、' + flow + '、刷新重置、存储隔离、' + result)
  } finally {
    await browser.close()
  }
}

await Promise.all([check(chromium, 390, 844), check(webkit, 320, 700)])
