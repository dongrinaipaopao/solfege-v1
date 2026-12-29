#!/usr/bin/env node
/**
 * Record a scripted product demo at phone size.
 *
 * Usage: node scripts/record-demo.mjs [baseUrl]
 * Starts Vite on :5175 when no server is running, writes tests/videos/theory-demo.webm
 * and converts it to .mp4 with Playwright's bundled ffmpeg when available.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const base = process.argv[2] ?? 'http://127.0.0.1:5175'
const root = path.resolve(import.meta.dirname, '..')
const videoDir = path.join(root, 'tests/videos')
const rawDir = path.join(videoDir, 'raw')
fs.mkdirSync(rawDir, { recursive: true })

async function reachable(url) {
  try {
    const response = await fetch(url)
    return response.ok
  } catch {
    return false
  }
}

let server
if (!(await reachable(base))) {
  server = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5175', '--bypass-lock'], {
    cwd: root,
    stdio: 'ignore',
  })
  for (let i = 0; i < 60; i += 1) {
    if (await reachable(`${base}/theory`)) break
    await new Promise(resolve => setTimeout(resolve, 300))
  }
}

const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  recordVideo: { dir: rawDir, size: { width: 390, height: 780 } },
})
const page = await context.newPage()
const wait = ms => page.waitForTimeout(ms)

// 首页的「今日一练」会按掌握度挑关，录屏要固定拍音程关，所以直接进关卡。
await page.goto(`${base}/theory/theory-interval-01`)
await wait(2600)

await page.getByRole('button', { name: /开始 5 题/ }).click()
await wait(1500)

// 第一题故意答错，展示解析
await page.getByRole('button', { name: /小三度/ }).click()
await wait(2400)
await page.getByRole('button', { name: '下一题' }).click()
await wait(900)

for (const [index, answer] of ['小三度', '纯五度', '小六度', '纯五度'].entries()) {
  await page.getByRole('button', { name: new RegExp(answer) }).click()
  await wait(1200)
  await page.getByRole('button', { name: index < 3 ? '下一题' : '看结果' }).click()
  await wait(900)
}
await wait(2600)

await page.getByRole('link', { name: /错题已记录/ }).click()
await wait(2800)

await page.goto(`${base}/`)
await wait(2400)
await page.goto(`${base}/theory/room`)
await wait(2600)

await page.goto(`${base}/theory/import`)
await wait(1500)
const csv = `level_id,level_title,chapter,knowledge_point,concept,question_id,prompt,option_a,option_b,option_c,option_d,answer,explanation,image
demo-video,导入示例·节奏,节奏,B-99 导入测试,节奏是音的长短组合。,r1,四分音符是几拍？,1 拍,2 拍,半拍,4 拍,A,以四分音符为一拍时，四分音符是一拍。,`
await page.locator('#csv-text').fill(csv)
await wait(800)
await page.getByRole('button', { name: '校验并预览' }).click()
await wait(2200)
await page.getByRole('button', { name: /导入这 1 题/ }).click()
await wait(2200)
await page.goto(`${base}/theory`)
await wait(2400)

const video = page.video()
await context.close()
await browser.close()
if (server) server.kill()

const rawPath = await video.path()
const target = path.join(videoDir, 'theory-demo.webm')
fs.copyFileSync(rawPath, target)
console.log('video:', target)

// Playwright's bundled ffmpeg has no libx264; use a full ffmpeg when present.
const candidates = [process.env.FFMPEG, '/opt/homebrew/bin/ffmpeg', 'ffmpeg'].filter(Boolean)
const ffmpeg = candidates.find(candidate => candidate === 'ffmpeg' || fs.existsSync(candidate))
if (ffmpeg) {
  const mp4 = path.join(videoDir, 'theory-demo.mp4')
  const code = await new Promise(resolve => {
    const child = spawn(ffmpeg, ['-y', '-i', target, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { stdio: 'ignore' })
    child.on('exit', resolve)
    child.on('error', () => resolve(1))
  })
  console.log(code === 0 ? `mp4: ${mp4}` : 'mp4 conversion failed (webm kept)')
} else {
  console.log('no full ffmpeg found; webm kept')
}
