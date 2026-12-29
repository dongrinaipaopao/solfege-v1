// Run after npm run build in v1. No artist files or personal browser state are used.
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'

const tool = import.meta.dirname
const repo = resolve(tool, '../../..')
const web = join(repo, 'v1/apps/web')
const art = join(repo, 'docs/art')
const output = join(repo, 'release')
const file = '小汐-立绘预览.html'
const source = (name) => readFileSync(join(tool, name), 'utf8')
const asset = (name) => readFileSync(join(web, 'dist', name), 'base64')
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
const frames = {}
const tiers = [0, 15, 40, 80, 140]

async function capture(page, width, tier, selector, portrait) {
  const container = page.locator(selector)
  await container.waitFor()
  // Visibility keeps layout, text and clipping identical to the playable room.
  await page.addStyleTag({ content: portrait + '{visibility:hidden!important}' })
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].filter((img) => img.currentSrc).map((img) => img.decode()))
  })
  const dims = await container.evaluate((element, query) => {
    const target = element.querySelector(query)
    const outer = element.getBoundingClientRect(),
      child = target.getBoundingClientRect()
    return [
      outer.width,
      outer.height,
      child.x - outer.x,
      child.y - outer.y,
      child.width,
      child.height,
      getComputedStyle(target).backgroundSize,
    ]
  }, portrait)
  const image = await container.screenshot({ animations: 'disabled' })
  const data = execFileSync('cwebp', ['-quiet', '-q', '87', '-m', '5', '-sharp_yuv', '-o', '-', '--', '-'], {
    input: image,
  })
  const id = width + '-' + tier
  frames[id] = [id, dims, data.toString('base64')]
}

async function captureViewport(browser, baseURL, width) {
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height: width === 1366 ? 768 : 844 },
    isMobile: width < 500,
    deviceScaleFactor: width > 1000 ? 1.5 : 2,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  try {
    await page.goto('/', { waitUntil: 'networkidle' })
    await capture(page, width, 'home', '.spot.piano', '.concierge')
    await page.goto('/theory/room')
    await page.locator('.room-window .room-painting').waitFor()
    for (const [tier, delivered] of tiers.entries()) {
      if (tier > 0) {
        await page.evaluate((count) => {
          const key = 'solfege.theory.v1'
          const progress = JSON.parse(localStorage.getItem(key))
          progress.studio.delivered = count
          localStorage.setItem(key, JSON.stringify(progress))
        }, delivered)
        await page.reload()
      }
      await page.locator('.room-window img[src$="room-' + tier + '.webp"]').waitFor()
      await capture(page, width, tier, '.room-window', '.xiaoxi-portrait')
    }
  } finally {
    await page.close()
  }
}

async function prepare() {
  const server = await preview({ root: web, logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } })
  try {
    const browser = await chromium.launch()
    try {
      for (const width of [320, 390, 1366])
        await captureViewport(browser, server.resolvedUrls.local[0], width)
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
}

function render() {
  const samples = ['smile', 'happy'].map((name) => asset('studio/xiaoxi-' + name + '.webp'))
  return source('template.html')
    .replaceAll('$ICON', () => asset('icon.svg'))
    .replace('/* INSERT_STYLE */', () => source('style.css'))
    .replace('FRAME_DATA', () => JSON.stringify(frames))
    .replace('SAMPLE_DATA', () => JSON.stringify(samples))
    .replace('/* INSERT_SCRIPT */', () => source('portrait.js'))
}

// The zip is an explicit allowlist. Never walk release/ or include private drawings.
function pack(work) {
  const date = new Date()
  const stamp = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')
  const archive = '小汐-人物约稿与立绘预览-' + stamp + '.zip'
  const brief = readFileSync(join(art, 'README.md'), 'utf8')
  writeFileSync(join(work, 'README.md'), brief)
  writeFileSync(
    join(work, '先读我.txt'),
    brief
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1（$2）')
      .replace(/^[#]+ /gm, '')
      .replaceAll('**', '')
      .replaceAll('`', '')
  )
  mkdirSync(join(work, 'ref'))
  for (const name of ['s3-desktop', 's3-mobile', 's3-delivery', 's3-journal', 's3-preview']) {
    const path = join('ref', name + '.png')
    copyFileSync(join(art, path), join(work, path))
  }
  const zip = (...args) => execFileSync(python, ['-m', 'zipfile', ...args], { cwd: work })
  zip('-c', archive, '先读我.txt', 'README.md', file, 'ref')
  zip('-t', archive)
  renameSync(join(work, archive), join(output, archive))
  console.log('✓', archive)
}

await prepare()
mkdirSync(output, { recursive: true })
const work = mkdtempSync(join(output, '.portrait-'))
try {
  writeFileSync(join(work, file), render())
  if (process.argv.includes('--zip')) pack(work)
  renameSync(join(work, file), join(output, file))
  console.log('✓', file, Object.keys(frames).length, '个场景与入口')
} finally {
  rmSync(work, { recursive: true, force: true })
}
