#!/usr/bin/env node
/**
 * 乐理闯关 · 本地启动器（Node 版，Python 不可用时的备选）。
 * 默认只监听 127.0.0.1；加 --lan 监听局域网，手机同一 Wi-Fi 可打开。
 * 二维码只在 Python 版里画，这里打印纯文字地址。
 */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createConnection } from 'node:net'
import { once } from 'node:events'
import { networkInterfaces } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exec } from 'node:child_process'

const here = fileURLToPath(new URL('.', import.meta.url))
const ROOT = resolve(here, 'app')
const args = process.argv.slice(2)
const LAN = args.includes('--lan') || process.env.SOLFEGE_LAN === '1'
const NO_OPEN = args.includes('--no-open') || process.env.SOLFEGE_NO_OPEN === '1'
const portArg = args.indexOf('--port')
const START_PORT = portArg >= 0 ? Number(args[portArg + 1]) : 4173
const TRIES = 20

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
}

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error('找不到 app/index.html，请确认压缩包解压完整。')
  process.exit(1)
}

function lanAddress() {
  for (const list of Object.values(networkInterfaces())) {
    for (const item of list ?? []) {
      if (item.family === 'IPv4' && !item.internal) return item.address
    }
  }
  return null
}

// macOS 可能允许本机与局域网模式共用端口，导致电脑仍打开之前的服务。
function localInUse(port) {
  return new Promise(resolve => {
    const socket = createConnection({ host: '127.0.0.1', port, timeout: 250 })
    socket.once('error', () => resolve(false))
    socket.once('connect', () => { socket.destroy(); resolve(true) })
    socket.once('timeout', () => { socket.destroy(); resolve(true) })
  })
}

function announce(port) {
  const url = `http://127.0.0.1:${port}/`
  const lines = ['乐理闯关 · 本地版', `电脑：${url}`]
  if (LAN) {
    const ip = lanAddress()
    lines.push(ip ? `手机：http://${ip}:${port}/` : '手机：没识别到局域网地址，请手动查看本机 IP')
    if (ip) lines.push('      手机和电脑连同一个 Wi-Fi，用手机浏览器打开上面这个地址。')
    lines.push('      首次启动若系统询问是否允许传入网络连接，要选「允许」。')
  }
  lines.push('保持此窗口打开；按 Ctrl+C 退出。', '')
  console.log(lines.join('\n'))
  if (NO_OPEN) return
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start ""' : 'xdg-open'
  exec(`${opener} ${JSON.stringify(url)}`, () => {})
}

const server = createServer((req, res) => {
  let pathname = '/'
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
  } catch {
    res.writeHead(400).end('Bad Request')
    return
  }

  let filePath = resolve(join(ROOT, normalize(pathname)))
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403).end('Forbidden')
    return
  }
  // 无扩展名的前端路由回退到 index.html。
  if (!existsSync(filePath) && !extname(pathname)) filePath = join(ROOT, 'index.html')
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    const index = join(filePath, 'index.html')
    // /theory 既是路由又是资源目录：目录没有 index.html 时交给前端路由。
    filePath = existsSync(index) ? index : join(ROOT, 'index.html')
  }
  if (!existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404')
    return
  }

  res.writeHead(200, {
    'Content-Type': MIME[extname(filePath)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  })
  createReadStream(filePath).pipe(res)
})

async function start() {
  if (!Number.isInteger(START_PORT) || START_PORT < 1 || START_PORT > 65535) {
    throw new Error('端口号应在 1 到 65535 之间。')
  }
  const end = Math.min(65535, START_PORT + TRIES - 1)
  for (let port = START_PORT; port <= end; port++) {
    if (process.platform === 'darwin' && await localInUse(port)) continue
    try {
      server.listen(port, LAN ? '0.0.0.0' : '127.0.0.1')
      await once(server, 'listening')
      announce(server.address().port)
      return
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error
    }
  }
  throw new Error(`端口 ${START_PORT}-${end} 都被占用，请关掉占用程序后重试。`)
}

start().catch(error => {
  console.error('启动失败：' + error.message)
  process.exit(1)
})
