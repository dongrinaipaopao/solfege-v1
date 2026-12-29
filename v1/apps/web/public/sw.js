/* 生产构建把需离线使用的文件与内容摘要注入这里。入口最后更新。 */
const CACHE = 'solfege-v1'
const FILES = /* build-files */ {}
const CHUNKS = new Set(Object.keys(FILES).filter(path => /^\/assets\/[\w.-]+\.(js|css)$/.test(path)))
const STATIC = Object.keys(FILES).filter(path => !CHUNKS.has(path))
const VERSION = 'X-Solfege-Revision'
const matchOptions = { ignoreVary: true, ignoreSearch: true }

function usable(path, response) {
  if (response?.status !== 200) return false
  const html = response.headers.get('content-type')?.toLowerCase().includes('text/html')
  return path.endsWith('.html') ? html : !html
}

// 只在首次入库或从旧缓存迁移时读取正文。验证失败不能覆盖上一份可用文件。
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

async function available(cache, path) {
  const stored = await cache.match(path, matchOptions)
  if (!usable(path, stored)) return
  const version = stored.headers.get(VERSION)
  // 老标签页仍可能需要上次构建的带哈希分包。
  if (!FILES[path] || version === FILES[path]) return stored
  if (version) return
  const migrated = await checked(path, stored)
  if (migrated) await cache.put(path, migrated.clone())
  return migrated
}

async function fill(cache, path) {
  if (await available(cache, path)) return
  const response = await checked(path, await fetch(path, { cache: 'no-cache' }))
  if (!response) throw new Error('资源不可用 ' + path)
  await cache.put(path, response)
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

/** 先备齐所有分包，再切换断网入口。更新中断时仍能打开上次完整的版本。 */
async function prepare(urls) {
  const chunks = urls.map(url => new URL(url))
  if (!chunks.length || chunks.length !== CHUNKS.size || !chunks.every(url => url.origin === self.location.origin &&
    CHUNKS.has(url.pathname) && !url.search && !url.hash)) return false
  const paths = chunks.map(url => url.pathname)
  if (new Set(paths).size !== CHUNKS.size) return false
  const cache = await caches.open(CACHE)
  const matches = async page => {
    if (!page?.ok) return false
    const manifest = (await page.text()).match(/<meta\s+name=["']offline-chunks["']\s+content=["']([^"']+)["']/i)
    return manifest?.[1].trim().split(/\s+/).join(' ') === paths.join(' ')
  }
  const current = await matches(await cache.match('/', matchOptions))
  let page
  if (!current) {
    page = await fetch('/', { cache: 'no-cache' })
    if (!await matches(page.clone())) return false
  }
  const results = await Promise.allSettled([...STATIC, ...paths].map(path => fill(cache, path)))
  if (results.some(result => result.status === 'rejected')) return false
  if (page) await cache.put('/', page)
  return true
}

self.addEventListener('message', event => {
  const data = event.data
  // 老标签页仍可发 cache-urls。新页面不能让尚未换下的旧 SW 提前改写离线入口。
  if (!data || !['cache-urls', 'verify-offline'].includes(data.type) || !Array.isArray(data.urls)) return
  const reply = event.ports[0]
  event.waitUntil(prepare(data.urls)
    .then(cached => reply?.postMessage({ cached }))
    .catch(() => reply?.postMessage({ cached: false })))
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
  if (FILES[path] || path.startsWith('/assets/')) {
    event.respondWith(resource(path, request))
  } else if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response =>
      response.status >= 500 ? offlinePage() : response,
    ).catch(offlinePage))
  }
})
