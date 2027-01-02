/* 生产构建把需离线使用的文件与内容摘要注入这里。入口最后更新。 */
const CACHE = 'solfege-v1'
const FILES = /* build-files */ {}
const CHUNKS = new Set(Object.keys(FILES).filter(path => /^\/assets\/[\w.-]+\.(js|css)$/.test(path)))
const STATIC = Object.keys(FILES).filter(path => path !== '/' && !CHUNKS.has(path))
const VERSION = 'X-Solfege-Revision'
const matchOptions = { ignoreVary: true, ignoreSearch: true }

function usable(path, response) {
  if (response?.status !== 200) return false
  const html = response.headers.get('content-type')?.toLowerCase().includes('text/html')
  return path === '/' || path.endsWith('.html') ? html : !html
}

// 首次入库、从旧缓存迁移或学习者主动核对时读正文。先验证再替换。
async function checked(path, response) {
  if (!usable(path, response)) return
  const expected = FILES[path]
  if (!expected) return
  const bytes = await response.arrayBuffer()
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (btoa(String.fromCharCode(...digest)) !== expected) return
  const headers = new Headers(response.headers)
  headers.set(VERSION, expected)
  if (path.endsWith('.js')) headers.set('Content-Type', 'text/javascript;charset=utf-8')
  if (path.endsWith('.css')) headers.set('Content-Type', 'text/css;charset=utf-8')
  // arrayBuffer 读到的已经是解压后的文件。
  headers.delete('Content-Encoding')
  headers.delete('Content-Length')
  return new Response(bytes, { headers })
}

async function available(cache, path, audit = false) {
  const stored = await cache.match(path, matchOptions)
  if (!usable(path, stored)) return
  const version = stored.headers.get(VERSION)
  // 老标签页仍可能需要上次构建的带哈希分包。
  if (!FILES[path]) return stored
  if (version === FILES[path]) {
    if (!audit) return stored
    const verified = await checked(path, stored)
    // 错误正文即使沿用了版本标记也不能继续作为有效缓存。
    if (!verified && path !== '/') await cache.delete(path, matchOptions)
    return verified
  }
  if (version) return
  const migrated = await checked(path, stored)
  if (migrated) await cache.put(path, migrated.clone())
  return migrated
}

async function fill(cache, path, audit = false) {
  if (await available(cache, path, audit)) return false
  const response = await checked(path, await fetch(path, { cache: 'no-cache' }))
  if (!response) throw new Error('资源不可用 ' + path)
  await cache.put(path, response)
  return true
}

self.addEventListener('install', event => {
  // 个别资源失败不阻塞接管。客户端收到失败回执后可只补缺项。
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await Promise.allSettled(STATIC.map(path => fill(cache, path)))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  // 同一来源可能还有其他应用的缓存，不能在激活时全删。
  event.waitUntil(self.clients.claim())
})

function group(path) {
  if (path.startsWith('/theory/')) return 'scores'
  if (path.startsWith('/legacy/') || path === '/pelagia.html') return 'music'
  if (/^\/(atlas|ocean|studio)\//.test(path)) return 'art'
  return 'app'
}

// 手动检查会重读独立页面和大图，限制同时解码的文件数。
async function inspect(cache, paths, audit) {
  let cursor = 0
  let repaired = 0
  const files = {}
  async function next() {
    while (cursor < paths.length) {
      const path = paths[cursor++]
      const counts = files[group(path)] ??= { ready: 0, total: 0 }
      counts.total++
      try {
        if (await fill(cache, path, audit)) repaired++
        counts.ready++
      } catch { /* 单个资源失败仍核对其他文件 */ }
    }
  }
  await Promise.all(Array.from({ length: audit ? 6 : 16 }, next))
  return { files, repaired }
}

/** 先备齐所有分包，再切换断网入口。更新中断时仍能打开上次完整的版本。 */
async function prepare(urls, audit) {
  const different = { cached: false, reason: 'edition' }
  const chunks = urls.map(url => new URL(url))
  if (!chunks.length || chunks.length !== CHUNKS.size || !chunks.every(url => url.origin === self.location.origin &&
    CHUNKS.has(url.pathname) && !url.search && !url.hash)) return different
  const paths = chunks.map(url => url.pathname)
  if (new Set(paths).size !== CHUNKS.size) return different
  const cache = await caches.open(CACHE)
  // 入口很小，始终核对正文，避免只剩清单却没有可执行脚本的残页。
  let page = await available(cache, '/', true)
  const current = Boolean(page)
  if (!page) {
    try { page = await checked('/', await fetch('/', { cache: 'no-cache' })) }
    catch { /* 入口缺失也要逐项报告其余文件 */ }
  }
  if (page) {
    const manifest = (await page.clone().text()).match(/<meta\s+name=["']offline-chunks["']\s+content=["']([^"']+)["']/i)
    if (manifest?.[1].trim().split(/\s+/).join(' ') !== paths.join(' ')) return different
  }
  const { files, repaired } = await inspect(cache, [...STATIC, ...paths], audit)
  const cached = Boolean(page) && Object.values(files).every(counts => counts.ready === counts.total)
  if (cached && !current) await cache.put('/', page)
  files.app.total++
  if (current || cached) files.app.ready++
  return { cached, files, repaired: repaired + Number(cached && !current) }
}

self.addEventListener('message', event => {
  const data = event.data
  // 兼容老标签页的 cache-urls 和只读取 cached 的调用方。
  if (!data || !['cache-urls', 'verify-offline'].includes(data.type) || !Array.isArray(data.urls)) return
  const reply = result => event.ports[0]?.postMessage({ protocol: 2, ...result })
  event.waitUntil(prepare(data.urls, data.audit === true)
    .then(reply, () => reply({ cached: false })))
})

async function offlinePage() {
  const cache = await caches.open(CACHE)
  const page = await cache.match('/', matchOptions)
  if (!page) return Response.error()
  return page.redirected ? new Response(page.body, page) : page
}

async function resource(path, request) {
  const cache = await caches.open(CACHE)
  const cached = await available(cache, path)
  if (cached) return cached
  try {
    const fresh = await fetch(request)
    if (!FILES[path]) return fresh
    const verified = await checked(path, fresh)
    if (verified) {
      await cache.put(path, verified.clone()).catch(() => undefined)
      return verified
    }
  } catch {}
  // 更新失败时，之前已经验证的独立页和插画仍可用。
  const old = await cache.match(path, matchOptions)
  if (usable(path, old)) {
    if (old.headers.has(VERSION)) return old
    // 首次升级时上版尚无版本标记。只恢复能识别的独立页面，不能误用站点首页。
    const marker = path === '/legacy/index.html' ? 'id="rhythmPanel"' : path === '/pelagia.html' ? '<title>浮光' : ''
    if (marker && (await old.clone().text()).includes(marker)) {
      return old.redirected ? new Response(old.body, old) : old
    }
  }
  return new Response('资源尚未就绪，请联网重试。', { status: 504, headers: { 'Content-Type': 'text/plain;charset=utf-8' } })
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Pages 会把静态 HTML 跳转到短地址。两种网址都要打开同一份独立页面。
  const path = url.pathname === '/legacy/' ? '/legacy/index.html'
    : url.pathname === '/pelagia' ? '/pelagia.html' : url.pathname
  if (path !== '/' && (FILES[path] || path.startsWith('/assets/'))) {
    event.respondWith(resource(path, request))
  } else if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response =>
      response.status >= 500 ? offlinePage() : response,
    ).catch(offlinePage))
  }
})
