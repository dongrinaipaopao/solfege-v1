#!/usr/bin/env node
/**
 * 生产构建的离线可用性检查。
 *
 * 做法：构建 → vite preview 起静态站点 → 等 Service Worker 就绪 →
 *       断网重载首页 → 进入知识点答题 → 确认谱例题面离线可见。
 *
 * 用法：node scripts/check-offline.mjs [--skip-build]
 * 退出码 0 表示通过；失败会打印具体阶段并以 1 退出。
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { chromium } from 'playwright'
import { checkEntry } from './check-entry.mjs'

const root = path.resolve(import.meta.dirname, '..')
const skipBuild = process.argv.includes('--skip-build')

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: 'inherit', ...options })
    child.on('error', reject)
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`${command} 退出码 ${code}`))))
  })
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

async function reachable(url) {
  try {
    const response = await fetch(url)
    return response.ok
  } catch {
    return false
  }
}

async function waitFor(url, timeoutMs = 30_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await reachable(url)) return
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`等待 ${url} 超时`)
}

function fail(stage, error) {
  console.error(`\n✖ ${stage}：${error instanceof Error ? error.message : error}`)
  process.exitCode = 1
}

async function checkImages(page, label, dir, ext, failures) {
  const names = fs
    .readdirSync(path.join(root, 'apps/web/public', dir))
    .filter(name => name.endsWith(ext))
    .sort()
  const cachedPaths = new Set(
    await page.evaluate(async () => {
      const cache = await caches.open('solfege-v1')
      const keys = await cache.keys()
      return keys.map(request => new URL(request.url).pathname)
    }),
  )
  const bad = []
  for (const name of names) {
    const url = `/${dir}/${name}`
    if (!cachedPaths.has(url)) {
      bad.push(`${name}(未缓存)`)
      continue
    }
    try {
      await page.evaluate(async src => {
        const image = new Image()
        image.src = src
        await image.decode()
      }, url)
    } catch {
      bad.push(name)
    }
  }
  console.log(
    `${bad.length ? '✖' : '✓'} offline ${label}: ${names.length - bad.length}/${names.length}${bad.length ? ` · 坏图：${bad.join(', ')}` : ''}`,
  )
  if (bad.length) failures.push(`${dir}: ${bad.join(', ')}`)
}

let server, browser
try {
  if (!skipBuild) {
    console.log('· 构建生产包…')
    await run('npm', ['run', 'build'], { stdio: 'ignore' }).catch(error => {
      throw new Error(`构建失败：${error.message}。先单独运行 npm run build 查看完整输出`)
    })
  }
  if (!fs.existsSync(path.join(root, 'apps/web/dist/index.html'))) {
    throw new Error('缺少 apps/web/dist，先运行 npm run build')
  }

  checkEntry(path.join(root, 'apps/web/dist'))
  const port = await freePort()
  // 独占随机端口，可与正在演示的 preview 共存。
  server = spawn('npx', ['vite', 'preview', 'apps/web', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'], {
    cwd: root,
    stdio: 'ignore',
  })
  const base = `http://127.0.0.1:${port}`
  await waitFor(`${base}/theory`)

  browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const page = await context.newPage()

  await page.goto(`${base}/theory`, { waitUntil: 'networkidle' })
  const sw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'unsupported'
    const registration = await navigator.serviceWorker.ready
    return registration.active ? 'active' : 'none'
  })
  if (sw !== 'active') throw new Error(`Service Worker 未激活：${sw}`)

  // 等到整份分包清单和可断网导航的入口都写好，第一份脚本落盘还不够。
  await page.locator('.offline-notice').waitFor({ state: 'detached', timeout: 30000 })
  const cached = await page.evaluate(async () => {
    const cache = await caches.open('solfege-v1')
    const keys = new Set((await cache.keys()).map(request => new URL(request.url).pathname))
    const chunks = document.querySelector('meta[name="offline-chunks"]').content.split(' ')
    const missing = ['/', ...chunks].filter(path => !keys.has(path))
    if (missing.length) throw new Error('离线缺少 ' + missing.join('、'))
    return [...keys]
  })

  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  const title = await page.locator('h1').first().textContent({ timeout: 10_000 })
  if (!title || !title.includes('每天 10 分钟')) throw new Error(`断网后首页异常：${title}`)

  await page.getByRole('link', { name: /C-01 度数与音数/ }).click()
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  const image = page.locator('img').first()
  await image.evaluate(node => node.decode(), null, { timeout: 5_000 })

  const imageFailures = []
  await checkImages(page, 'scores', 'theory', '.svg', imageFailures)
  console.log(`✓ sw active · cached ${cached.length} entries`)
  console.log(`✓ offline home: ${title}`)
  console.log('✓ offline quiz image: true')
  await checkImages(page, 'atlas images', 'atlas', '.webp', imageFailures)
  await checkImages(page, 'ocean images', 'ocean', '.webp', imageFailures)

  await page.goto(base + '/theory/room')
  await page.getByRole('heading', { name: '我的琴房' }).waitFor({ timeout: 5000 })
  await page.locator('.room-banner img').evaluate(node => node.decode(), null, { timeout: 5000 })
  await checkImages(page, 'studio images', 'studio', '.webp', imageFailures)
  await page.getByRole('button', { name: '布置琴房', exact: true }).click({ timeout: 5000 })
  const decor = page.getByRole('dialog')
  await decor.getByRole('button', { name: /海港音乐厅/ }).click({ timeout: 5000 })
  const painting = decor.locator('.room-painting[src$="/studio/room-4.webp"]')
  await painting.waitFor({ timeout: 5000 })
  await painting.evaluate(node => node.decode(), null, { timeout: 5000 })
  await page.keyboard.press('Escape')
  await decor.waitFor({ state: 'detached', timeout: 5000 })
  await page.getByRole('button', { name: /排特别课/ }).first().click({ timeout: 5000 })
  await page.getByRole('dialog').getByRole('button', { name: /陪练课/ }).click({ timeout: 5000 })
  await page.reload()
  await page.getByRole('list', { name: '今日学员订单' }).getByText('陪练课').waitFor({ timeout: 5000 })
  console.log('✓ offline studio: portrait and saved lesson')
  await page.getByRole('link', { name: /配乐委托/ }).click()
  await page.getByRole('checkbox', { name: /只听末/ }).check()
  await page.getByRole('button', { name: '连听 A / B' }).click()
  await page.getByRole('button', { name: '都可以' }).click({ timeout: 20000 })
  await page.getByText(/只把三音/).waitFor({ timeout: 5000 })
  console.log('✓ offline ferry: both endings and reveal')

  const directPages = [
    ['/theory/report', '练得怎么样'],
    ['/theory/review', '答错的题在这里'],
    ['/theory/import', '题库导入'],
    ['/theory/mock', '乐理模拟卷'],
  ]
  for (const [route, heading] of directPages) {
    await page.goto(base + route)
    await page.getByRole('heading', { name: heading, exact: true }).waitFor({ state: 'visible', timeout: 5000 })
  }
  console.log(`✓ offline theory pages: ${directPages.length}/${directPages.length}`)
  if (imageFailures.length) throw new Error(`断网图片检查失败：${imageFailures.join('；')}`)

  await context.setOffline(false)
  console.log('\n离线检查通过。')
} catch (error) {
  fail('离线检查', error)
} finally {
  await browser?.close()
  if (server) server.kill()
}
