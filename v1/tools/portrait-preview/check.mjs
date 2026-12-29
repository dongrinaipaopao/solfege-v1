// Standalone check of the generated file. No microphone, server, artist file, or account required.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'

const root = resolve(import.meta.dirname, '../../..')
const url = pathToFileURL(process.argv[2] || resolve(root, 'release/小汐-立绘预览.html')).href

async function checkLayout(page, width) {
  await page.setViewportSize({ width, height: width === 1366 ? 768 : 844 })
  await page.locator('[data-width="' + width + '"]').click()
  const rooms = page.locator('#frames button')
  assert.equal(await rooms.count(), 5)
  for (let tier = 0; tier < 5; tier++) {
    await rooms.nth(tier).click()
    const state = await page.evaluate(async () => {
      await Promise.all([...document.images].map((image) => image.decode()))
      const rect = (s) => document.querySelector(s).getBoundingClientRect()
      const frame = rect('#scene'),
        actor = rect('#scene .actor')
      return {
        id: document.querySelector('#scene').dataset.current,
        overflow: document.documentElement.scrollWidth - innerWidth,
        ratio: actor.width / frame.width,
        inset: (actor.left - frame.left) / frame.width,
        bottom: actor.bottom - frame.bottom,
        preview: rect('#home .actor').width / rect('#home').width,
      }
    })
    assert.equal(state.id, width + '-' + tier)
    assert.equal(state.overflow, 0)
    assert.ok(Math.abs(state.ratio - (width === 1366 ? 0.34 : 0.38)) < 0.001)
    assert.ok(Math.abs(state.inset - (width === 1366 ? -0.018 : -0.036)) < 0.001)
    assert.ok(Math.abs(state.bottom) < 1)
    assert.ok(state.preview > 0.32 && state.preview < 0.59)
  }
}

async function checkArtwork(page) {
  const fromImage = page.locator('[data-source="2"]')
  const input = page.locator('#upload')
  const status = page.getByRole('status').filter({ hasText: '512 × 512' })
  await input.setInputFiles(resolve(root, 'v1/apps/web/public/icon-512.png'))
  await status.waitFor()
  assert.equal(await fromImage.getAttribute('aria-pressed'), 'true')
  const actor = page.locator('#scene .actor')
  const box = await actor.boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 20, y - 14, { steps: 4 })
  await page.mouse.up()
  assert.ok(Number(await page.locator('#x').inputValue()) > 0)
  assert.ok(Number(await page.locator('#y').inputValue()) < 0)
  const size = page.locator('#scale')
  await size.press('ArrowRight')
  await page.locator('[data-source="1"]').click()
  assert.equal(await size.inputValue(), '100')
  await fromImage.click()
  assert.equal(await size.inputValue(), '101')
  await page.locator('#reset').click()
  assert.equal(await size.inputValue(), '100')
  await input.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('invalid') })
  await page.locator('#status').filter({ hasText: '未能读取' }).waitFor()
  assert.equal(await fromImage.getAttribute('aria-pressed'), 'true')
  await page.locator('#remove').click()
  assert.ok(await fromImage.isDisabled())
  assert.equal(await page.evaluate(() => localStorage.length), 0)
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ offline: true, hasTouch: true })
    page.setDefaultTimeout(6500)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (request) => {
      if (/^https?:/.test(request.url())) errors.push(request.url())
    })
    await page.goto(url)
    for (const width of [320, 390, 1366]) await checkLayout(page, width)
    await checkArtwork(page)
    assert.deepEqual(errors, [])
    console.log('✓', engine.name(), '15 处房型与裁切、首页入口、换图、拖动、缩放、重置、错误回退与断网检查')
  } finally {
    await browser.close()
  }
}
