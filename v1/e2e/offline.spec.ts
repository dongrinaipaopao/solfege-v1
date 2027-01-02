import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type BrowserContext, type Page, type Route } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { build, preview } from 'vite'
import { THEORY_LEVELS } from '../apps/web/src/theory/levels'
import { correctTriad, missTriad } from './triads'

// 默认的 5174 开发服务不注册 SW。仅本组使用生产包和独立的本机端口。
const test = base.extend<{}, { productionURL: string }>({
  productionURL: [async ({}, use) => {
    const config = { root: 'apps/web', logLevel: 'error' } as const
    await build(config)
    // 复现 Pages 的短地址跳转，确保缓存的 HTML 真能用于离线导航。
    const redirects = new Map([
      ['/index.html', '/'], ['/legacy/index.html', '/legacy/'], ['/pelagia.html', '/pelagia'],
    ])
    const server = await preview({
      ...config, preview: { host: '127.0.0.1', port: 0 },
      plugins: [{
        name: 'pages-html-redirects',
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url === '/previous-worker.js') {
              // 上一版只回传 cached，新页面的分包清单会被它拒绝。
              res.writeHead(200, { 'content-type': 'text/javascript' }).end(`
                self.addEventListener('install', e => e.waitUntil(self.skipWaiting()))
                self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
                self.addEventListener('message', e => e.ports[0]?.postMessage({ cached: false }))
              `)
              return
            }
            const target = redirects.get(req.url ?? '')
            if (target) {
              res.writeHead(308, { Location: target }).end()
              return
            }
            if (req.url === '/pelagia') req.url = '/pelagia.html'
            if (req.url === '/legacy/') req.url = '/legacy/index.html'
            next()
          })
        },
      }],
    })
    try {
      await use(server.resolvedUrls!.local[0])
    } finally {
      await server.close()
    }
  }, { scope: 'worker' }],
  baseURL: async ({ productionURL }, use) => {
    await use(productionURL)
  },
})

test.describe.configure({ timeout: 60_000 })

async function visitOffline(page: Page, context: BrowserContext) {
  // 只暂停 SW 对入口脚本的二次请求，首页本身仍能正常加载。
  let resume!: () => void
  const gate = new Promise<void>(resolve => { resume = resolve })
  const holdScript = async (route: Route) => {
    if (route.request().serviceWorker()) await gate
    await route.continue()
  }
  await context.route('**/assets/*.js', holdScript)
  await page.goto('/')
  const notice = page.getByRole('status').filter({ hasText: '正在准备离线' })
  await expect(notice).toBeVisible()
  // 先取 ready 的注册对象，waitForFunction 每轮同步读取当前状态。
  const registration = await page.evaluateHandle(() => navigator.serviceWorker.ready)
  await page.waitForFunction(
    reg => !!navigator.serviceWorker.controller && reg.active?.state === 'activated',
    registration,
    { timeout: 30_000 },
  )

  // 激活后脚本还没写完，提示应保留，练习入口仍可操作。
  await expect(notice).toBeVisible()
  // A zero z-index can leave a perfectly sized live region behind the page background.
  try {
    expect(await notice.evaluate(node => {
      const rect = node.getBoundingClientRect()
      const previous = node.style.pointerEvents
      node.style.pointerEvents = 'auto'
      const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      node.style.pointerEvents = previous
      return node.contains(top)
    })).toBe(true)
    await page.getByRole('link', { name: /今日一练/ }).click({ trial: true })
  } finally {
    resume()
  }
  await expect(page.getByRole('status')).toHaveCount(0)
  await context.unroute('**/assets/*.js', holdScript)

  // 模拟时间时 performance 缓冲区可能为空。还要核对未访问的所有分包。
  await expect.poll(() => page.evaluate(async () => {
    const chunks = document.querySelector<HTMLMetaElement>('meta[name="offline-chunks"]')!.content.split(' ')
    const assets = [...new Set(['/', ...chunks, ...performance.getEntriesByType('resource')
      .map(entry => entry.name)
      .filter(url => url.startsWith(location.origin + '/assets/'))])]
    const cached = await Promise.all(assets.map(url => caches.match(url, { ignoreVary: true })))
    return chunks.length > 0 && cached.every(Boolean)
  }), { timeout: 15_000 }).toBe(true)

  await context.setOffline(true)
  const response = await page.reload()
  expect(response?.fromServiceWorker()).toBe(true)
  // 重载后也会核对一遍。等这一轮完成再模拟资源损坏，避免初始补包抢在故障注入前修好文件。
  await expect(page.getByRole('button', { name: '离线练习包，可离线' })).toBeVisible({ timeout: 15_000 })
}

test('离线重载首页后可进入知识点树并显示音程题谱例', async ({ page, context }) => {
  await visitOffline(page, context)
  await expect(page.getByRole('heading', { level: 1, name: /每天 10 分钟/ })).toBeVisible()
  await page.goto('/theory/room')
  await expect(page.locator('.room-banner')).toHaveAttribute('data-expression', 'smile')
  await page.goto('/theory/report')
  await expect(page.getByRole('heading', { name: '练得怎么样', exact: true })).toBeVisible()
  await page.goto('/theory')
  await expect(page.getByRole('heading', { name: '选一个知识点' })).toBeVisible()
  await page.getByRole('link', { name: /C-01 度数与音数/ }).click()
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  const score = page.getByRole('img', { name: '谱例' })
  await expect(score).toBeVisible()
  await expect.poll(() => score.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
})

test('离线首次进入浮光可直接演奏、播放乐章并返回首页', async ({ page, context }) => {
  await visitOffline(page, context)
  await page.getByRole('link', { name: /浮光/ }).tap()
  await expect(page.locator('.key:visible')).toHaveCount(9)
  await page.locator('.key').first().tap()
  await page.locator('#play').tap()
  await expect(page.locator('#play')).toHaveAccessibleName(/暂停/)
  await page.goBack()
  await expect(page.getByRole('link', { name: /今日一练/ })).toBeVisible()
})

test('离线首次进入 /ear 能加载视唱练耳和 Verovio 谱面', async ({ page, context }) => {
  await visitOffline(page, context)
  await page.goto('/ear')
  const frame = page.frameLocator('iframe[src="/legacy/index.html"]')
  const start = frame.locator('#btnStart')
  await expect(start).toBeVisible()
  await expect.poll(() => start.evaluate(() => {
    const legacy = window as Window & { SolfegeScoreEngine?: { ready(): boolean } }
    return legacy.SolfegeScoreEngine?.ready()
  }), { timeout: 15_000 }).toBe(true)
  await frame.locator('#tabRhythm').click()
  await frame.locator('#btnRhythmHit').tap()
  await expect(frame.locator('#rhythmJudge')).toHaveText('试音')
  await expect(frame.locator('#vrvRhythmScore .current')).toHaveCount(1)
})

test('只访问首页即断网，首次订正可看小汐来信，带来源刷新可改编并返回', async ({ page, context }) => {
  await visitOffline(page, context)
  await missTriad(page)
  await correctTriad(page)
  const image = page.locator('img[src="/studio/ferry-letter.webp"]')
  await image.evaluate((img: HTMLImageElement) => img.decode())
  await page.getByRole('link', { name: '去听两个结尾' }).click()
  await expect(page).toHaveURL(/ferry\?from=review$/)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  await page.getByRole('button', { name: '直接进入配乐台' }).click()
  await page.getByRole('button', { name: /三音/ }).click()
  await page.getByRole('button', { name: /降半音/ }).click()
  await expect(page.getByText(/正在播放 · 我的配乐/)).toBeVisible()
  await page.getByRole('link', { name: /回错题本/ }).click()
  await expect(page.getByText('还没有错题。')).toBeVisible()
  await expect(page.getByText('小汐来信')).toHaveCount(0)
})

test('入口只加载首页脚本，未打开的关卡、模拟卷和报告离线首次导航能聚焦标题', async ({ page, context }) => {
  await visitOffline(page, context)
  const { loaded, chunks } = await page.evaluate(() => ({
    loaded: performance.getEntriesByType('resource').map(r => r.name),
    chunks: document.querySelector<HTMLMetaElement>('meta[name="offline-chunks"]')!.content.split(' '),
  }))
  for (const name of ['TheoryMock', 'TheoryReport', 'TheoryRoutes', 'PracticePage']) {
    const path = chunks.find(path => path.includes('/' + name + '-') && path.endsWith('.js'))
    expect(path, name + ' 在离线清单中有独立分包').toBeDefined()
    expect(loaded.some(url => url.endsWith(path!)), name + ' 不阻塞首页').toBe(false)
  }
  for (const label of [/乐理模拟卷/, /查看学习报告/, /学习首页/, /C-01 度数与音数/]) {
    await page.getByRole('link', { name: label }).click()
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  }
})

test('首访缺失一张谱例会提示，可原地重试并离线打开该谱例', async ({ page, context }) => {
  const score = '**/theory/interval-third.svg'
  await context.route(score, route => route.abort())
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('离线尚未就绪', { timeout: 15_000 })
  await expect(page.getByRole('link', { name: /今日一练/ })).toBeVisible()
  await context.unroute(score)
  await page.getByRole('button', { name: '重试离线准备' }).click()
  await expect(page.getByRole('status')).toHaveCount(0)
  await context.setOffline(true)
  await page.goto('/theory/theory-interval-01')
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  await page.getByRole('img', { name: '谱例' }).evaluate((img: HTMLImageElement) => img.decode())
})

test('站点更新中断或分包意外返回 HTML，保留上一次完整的离线入口', async ({ page, context }) => {
  await visitOffline(page, context)
  await context.setOffline(false)
  await context.route('**/assets/unavailable-next.js', route =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html>站点回退页</html>' }))
  const receipt = await page.evaluate(async () => {
    const previous = await caches.open('solfege-v1')
    // 旧版曾直接缓存每个地址的 HTML，升级后离线走上一份完整的首页。
    await previous.put('/theory/review', new Response('过期入口', { headers: { 'Content-Type': 'text/html' } }))
    const chunks = document.querySelector<HTMLMetaElement>('meta[name="offline-chunks"]')!.content.split(' ')
    const missing = '/assets/unavailable-next.js'
    const urls = [...chunks, missing].map(path => new URL(path, location.origin).href)
    const { port1, port2 } = new MessageChannel()
    const ready = new Promise(resolve => { port1.onmessage = event => resolve(event.data.cached) })
    navigator.serviceWorker.controller!.postMessage({ type: 'cache-urls', urls }, [port2])
    return { cached: await ready, invalid: !!await previous.match(missing) }
  })
  expect(receipt).toEqual({ cached: false, invalid: false })
  await context.setOffline(true)
  await page.goto('/theory/review?from=report')
  await expect(page.getByRole('heading', { name: '答错的题在这里' })).toBeVisible()
})

test('断网隔天打开错题本，回顾插图、谱例和下一轮日期都可用', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 28, 10))
  await visitOffline(page, context)
  await missTriad(page)
  await correctTriad(page)
  await page.clock.setFixedTime(new Date(2026, 11, 29, 10))
  await page.goto('/')
  await page.getByRole('link', { name: /隔天回顾/ }).click()
  await page.locator('img[src="/studio/xiaoxi-revisit.webp"]').evaluate((img: HTMLImageElement) => img.decode())
  await page.getByRole('button', { name: /开始回顾/ }).click()
  await page.getByRole('img', { name: '谱例' }).evaluate((img: HTMLImageElement) => img.decode())
  await page.getByRole('button', { name: /大三和弦/ }).click()
  await page.getByRole('button', { name: '完成复习' }).click()
  await expect(page.getByText('12 月 31 日')).toBeVisible()
})

test('只访首页便断网，错题本可首次打开练习单，默认文件只有习题与内嵌乐谱', async ({ page, context }) => {
  await visitOffline(page, context)
  await missTriad(page)
  await page.getByRole('link', { name: /错题已记录/ }).click()
  await page.getByRole('link', { name: /制作练习单/ }).click()
  await page.reload()
  const paper = page.locator('.work-paper')
  await expect(paper).toContainText('谱例中的三和弦是什么')
  const image = paper.locator('img')
  await expect(image).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/)
  expect(await image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
  const task = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载练习单' }).click()
  const file = await task
  expect(file.suggestedFilename()).not.toContain('答案')
  const html = await readFile(await file.path(), 'utf8')
  expect(html).toContain('谱例中的三和弦是什么')
  expect(html).not.toMatch(/<script|答案与解析|所以是 C 大三和弦|chord-major|theory-chord|小汐|练习点|作答记录/)
  await expect(page.getByRole('status').filter({ hasText: '正在准备离线' })).toHaveCount(0)
})

test('离线从未打开的节奏排练可直接进入，重载后读谱、对照试听并核对', async ({ page, context }) => {
  await visitOffline(page, context)
  await page.goto('/theory/room/rehearsal')
  await expect(page.getByRole('heading', { name: '补上第二拍' })).toBeVisible()
  await page.reload()
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  await page.getByRole('button', { name: /^均分两下/ }).click()
  const compare = page.getByRole('button', { name: '对照听' })
  await compare.click()
  await expect(page.locator('.rhythm-source')).toHaveText('我的排法')
  await expect(compare).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: '核对节奏' }).click()
  await expect(page.getByRole('button', { name: '下一小节' })).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('断网首次听鼓接力，可生成题卡、重新打开题码听题，保留原来的排练和存档', async ({ page, context }) => {
  await visitOffline(page, context)
  await page.goto('/theory/room/rehearsal')
  const before = await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])
  const tap = async (...labels: (string | RegExp)[]) => {
    for (const name of labels) await page.getByRole('button', { name, exact: typeof name === 'string' }).tap()
  }
  await tap('听鼓接力', /^先停再敲/, /^敲一下/, /^均分两下/, /^均分两下/, '分享题码')
  const code = await page.getByRole('textbox', { name: '本题题码' }).inputValue()
  await tap('生成题卡')
  await expect(page.getByRole('link', { name: '保存题卡' })).toBeVisible()
  await page.reload()
  await tap('听鼓接力', '输入题码')
  await page.getByRole('textbox', { name: '五位题码' }).fill(code)
  await tap('打开题目', '听题')
  await expect(page.getByRole('heading', { name: '拼回原来的鼓点' })).toBeVisible({ timeout: 7500 })
  await tap(/^先停再敲/, /^敲一下/, /^均分两下/, /^均分两下/, '核对鼓点')
  await expect(page.getByRole('status')).toContainText('一次排对')
  await tap('回到出题', '回到排练')
  await expect(page.getByRole('heading', { name: '补上第二拍' })).toBeVisible()
  expect(await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])).toEqual(before)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('断网首次打开琴键小课，按键、确认和分解试听都能使用', async ({ page, context }) => {
  await visitOffline(page, context)
  await page.goto('/theory/room')
  await page.getByRole('link', { name: /琴键小课/ }).click()
  await page.reload()
  await page.getByRole('button', { name: /选择 E4/ }).click()
  await page.getByRole('button', { name: '确认三音' }).click()
  const play = page.getByRole('button', { name: '分解听' })
  await play.click()
  await expect(play).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.piano-key[data-sounding]')).toHaveCount(1)
  await expect(play).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await page.locator('.keys-coach').evaluate((image: HTMLImageElement) => image.naturalWidth > 0)).toBe(true)
})

test('断网首次打开听辨小课可以听完一题，关卡示范也可播放', async ({ page, context }) => {
  await visitOffline(page, context)
  await page.goto('/theory/room/listen')
  const image = page.locator('.listen-hero img')
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await page.getByRole('button', { name: /开始听辨/ }).tap()
  await page.getByRole('button', { name: '播放题目' }).tap()
  const answer = page.getByRole('button', { name: /^选择 A/ })
  await expect(answer).toBeEnabled({ timeout: 10000 })
  await answer.tap()
  await expect(page.locator('.listen-feedback')).toBeVisible()
  await page.goto('/theory/theory-chord-01')
  await page.getByRole('button', { name: '听示范' }).tap()
  await page.getByRole('button', { name: /^试听 B/ }).tap()
  await expect(page.getByRole('button', { name: '停止' })).toBeEnabled()
  await expect(page.locator('.listen-keys .ebony[data-key="on"]')).toHaveCount(1)
})

test('断网首次进入琴房，课后小票可生成完整纪念卡', async ({ page, context }) => {
  await visitOffline(page, context)
  await page.goto('/theory/room')
  await page.getByRole('button', { name: /查看课后小票/ }).tap()
  await page.getByRole('button', { name: '生成今日纪念卡' }).tap()
  const dimensions = await page.locator('.ledger-preview img').evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  })
  expect(dimensions).toEqual([1080, 1350])
})

test('模拟手机经普通 HTTP 打开电脑端软件包，重复恢复同一份备份不多发练习点', async ({ page, productionURL }) => {
  // 仅转换当前测试页的来源。资源全部来自本机生产预览服务器。
  const origin = 'http://studio.test'
  await page.route(origin + '/**', async route => {
    const { pathname, search } = new URL(route.request().url())
    const response = await page.request.get(new URL(pathname + search, productionURL).href)
    await route.fulfill({ response })
  })
  await page.goto(origin + '/theory/report')
  expect(await page.evaluate(() => [isSecureContext, typeof crypto.subtle])).toEqual([false, 'undefined'])
  await page.getByRole('button', { name: '离线练习包' }).click()
  const pack = page.getByRole('dialog', { name: '离线练习包' })
  await expect(pack).toContainText('两台设备连入同一网络')
  await expect(pack.getByRole('button', { name: '重新检查' })).toHaveCount(0)
  await pack.getByRole('button', { name: '关闭离线练习包' }).click()
  const file = {
    name: 'backup.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      kind: 'solfege.theory.backup', version: 1, exportedAt: new Date().toISOString(),
      progress: { points: 24, bestStars: {}, upgrades: {}, attempts: [], members: [] },
      customLevels: [], mock: null,
    })),
  }
  for (const expected of [24, 12]) {
    const copy = page.waitForEvent('download')
    await page.getByLabel('导入学习记录（JSON）').setInputFiles(file)
    await expect(page.getByRole('row', { name: /练习点/ }).getByRole('cell').last()).toHaveText(String(expected))
    await page.getByRole('button', { name: '下载副本并合并' }).tap()
    expect((await copy).suggestedFilename()).toContain('导入前学习记录')
    const region = page.getByRole('region', { name: '学习记录备份' })
    await expect(region.getByRole('status')).toHaveText('学习记录已合并。')
    const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('solfege.theory.v1')!))
    expect(progress.points).toBe(expected)
    expect(progress.importedBalances).toHaveLength(1)
    if (expected === 24) {
      await page.evaluate(() => {
        const key = 'solfege.theory.v1'
        const progress = JSON.parse(localStorage.getItem(key)!)
        progress.points = 12
        localStorage.setItem(key, JSON.stringify(progress))
      })
      await page.reload()
    }
  }
})

/** 与应用使用相同的通道。只在所有分包和独立页面都验证后，才能收到成功回执。 */
async function prepareAgain(page: Page, omitFirst = false) {
  return page.evaluate(async omit => {
    const paths = document.querySelector<HTMLMetaElement>('meta[name="offline-chunks"]')!.content.split(' ')
    const urls = paths.slice(omit ? 1 : 0).map(path => new URL(path, location.origin).href)
    const { port1, port2 } = new MessageChannel()
    const ready = new Promise<boolean>(resolve => { port1.onmessage = event => resolve(event.data.cached) })
    navigator.serviceWorker.controller!.postMessage({ type: 'cache-urls', urls }, [port2])
    return ready
  }, omitFirst)
}

test('视唱页和浮光被错误回退到首页时不报就绪，补齐后断网可进入两个独立页', async ({ page, context }) => {
  const wrong = async (route: Route) => {
    await route.fulfill({ status: 200, contentType: 'text/html',
      body: '<html><body><div id="root"></div>首页</body></html>' })
  }
  const pattern = /\/(legacy\/(?:index\.html)?|pelagia(?:\.html)?)$/
  await context.route(pattern, wrong)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/theory/import')
  const notice = page.locator('.offline-notice')
  await expect(notice).toContainText('离线尚未就绪', { timeout: 15_000 })
  const link = page.getByRole('link', { name: '去知识点列表' })
  await expect(link).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const footer = await link.boundingBox()
  expect(footer!.y + footer!.height).toBeLessThanOrEqual((await notice.boundingBox())!.y)
  expect(await prepareAgain(page)).toBe(false)
  expect(await page.evaluate(async () => Boolean(await caches.match('/', { ignoreVary: true })))).toBe(false)
  await context.unroute(pattern, wrong)
  await notice.getByRole('button', { name: '重试离线准备' }).click()
  await expect(notice).toHaveCount(0)
  await context.setOffline(true)
  await page.goto('/legacy/index.html')
  await expect(page.locator('.tabs.ready')).toBeVisible()
  await page.goto('/pelagia.html')
  await expect(page).toHaveTitle(/浮光/)
})

test('已有缓存也验证内容，残缺脚本、错图和不完整的清单不能冒充离线成功', async ({ page, context }) => {
  await visitOffline(page, context)
  await context.setOffline(false)
  expect(await prepareAgain(page, true)).toBe(false)
  const chunk = await page.evaluate(async () => {
    const cache = await caches.open('solfege-v1')
    const paths = document.querySelector<HTMLMetaElement>('meta[name="offline-chunks"]')!.content.split(' ')
    const url = paths.find(path => /KeysRoom-.*\.js$/.test(path))!
    await cache.put(url, new Response('void 0', { headers: { 'Content-Type': 'text/javascript' } }))
    await cache.put('/theory/chord-minor.svg', new Response('<html>首页</html>', { headers: { 'Content-Type': 'text/html' } }))
    return url
  })
  const bad = (route: Route) => route.fulfill({ contentType: 'text/javascript', body: 'void 0' })
  await context.route('**' + chunk, bad)
  expect(await prepareAgain(page)).toBe(false)
  await context.unroute('**' + chunk, bad)
  expect(await prepareAgain(page)).toBe(true)
  await context.setOffline(true)
  await page.goto('/theory/room/keys')
  await expect(page.getByRole('button', { name: '确认三音' })).toBeVisible()
  const score = await page.evaluate(async () => {
    const response = await fetch('/theory/chord-minor.svg')
    return (await response.text()).includes('<svg')
  })
  expect(score).toBe(true)
})

test('已安装设备再次补包时仍显示准备状态，不遮挡当天练习', async ({ page, context }) => {
  await visitOffline(page, context)
  await context.setOffline(false)
  const chunk = await page.evaluate(async () => {
    const cache = await caches.open('solfege-v1')
    const path = document.querySelector<HTMLMetaElement>('meta[name="offline-chunks"]')!.content.split(' ')
      .find(url => /KeysRoom-.*\.js$/.test(url))!
    if (!await cache.delete(path, { ignoreVary: true })) throw Error('测试分包尚未写入')
    return path
  })
  let resume!: () => void
  const gate = new Promise<void>(resolve => { resume = resolve })
  await context.route('**' + chunk, async route => { await gate; await route.continue() })
  await page.reload()
  try {
    await expect(page.locator('.offline-notice')).toContainText('正在准备离线')
    await page.getByRole('link', { name: /今日一练/ }).click({ trial: true })
  } finally { resume() }
  await expect(page.locator('.offline-notice')).toHaveCount(0)
  await context.setOffline(true)
  await page.goto('/theory/room/keys')
  await expect(page.getByRole('button', { name: '确认三音' })).toBeVisible()
})

test('前一版没有校验标记，升级中断仍能进原视唱页，不影响旧入口或其他应用缓存', async ({ page, context }) => {
  await visitOffline(page, context)
  await expect(page.locator('.offline-notice')).toHaveCount(0)
  const previous = await page.evaluate(async () => {
    const cache = await caches.open('solfege-v1')
    const legacy = await cache.match('/legacy/index.html', { ignoreVary: true })
    const body = (await legacy!.text()).replace('<title>', '<title>保留旧版 ')
    await cache.put('/legacy/index.html', new Response(body, { headers: { 'Content-Type': 'text/html;charset=utf-8' } }))
    await (await caches.open('other-app')).put('/keep', new Response('untouched'))
    return (await cache.match('/', { ignoreVary: true }))!.text()
  })
  expect(await prepareAgain(page)).toBe(false)
  await page.goto('/legacy/')
  await expect(page).toHaveTitle(/保留旧版/)
  await expect(page.locator('.tabs.ready')).toBeVisible()
  expect(await page.evaluate(async () => (await caches.match('/', { ignoreVary: true }))!.text())).toBe(previous)
  await context.setOffline(false)
  await page.goto('/')
  expect(await prepareAgain(page)).toBe(true)
  expect(await page.evaluate(async () => (await caches.match('/keep'))!.text())).toBe('untouched')
  await context.setOffline(true)
  await page.goto('/legacy/')
  await expect(page).not.toHaveTitle(/保留旧版/)
  await expect(page.locator('.tabs.ready')).toBeVisible()
})

test('离线练习包重读有标记的正文，指出错谱并在报告中原地补齐', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  const button = page.getByRole('button', { name: '离线练习包，可离线' })
  await button.click()
  const dialog = page.getByRole('dialog', { name: '离线练习包' })
  await expect(dialog.getByRole('definition')).toHaveCount(4)
  await expect(dialog).toContainText('可以断网练习了')
  const scan = await new AxeBuilder({ page }).analyze()
  expect(scan.violations.map(item => item.id)).toEqual([])
  await context.setOffline(true)
  await page.evaluate(async () => {
    const cache = await caches.open('solfege-v1')
    const path = '/theory/interval-third.svg'
    const original = await cache.match(path, { ignoreVary: true })
    if (!original?.headers.has('X-Solfege-Revision')) throw Error('测试谱例未缓存')
    await cache.put(path, new Response('旧文件内容', { headers: original.headers }))
  })
  await dialog.getByRole('button', { name: '重新检查' }).click()
  await expect(dialog.locator('dl > div', { hasText: '乐理谱例' })).toContainText('还缺 1 份')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '离线练习包，待补齐' })).toBeFocused()
  await page.getByRole('button', { name: '关闭离线提示' }).click()
  await page.getByRole('link', { name: '查看学习报告' }).click()
  await page.getByRole('button', { name: '离线练习包' }).click()
  await context.setOffline(false)
  await dialog.getByRole('button', { name: '检查并补齐' }).click()
  await expect(dialog).toContainText('已补齐 1 份文件')
  await dialog.getByRole('button', { name: '关闭离线练习包' }).click()
  await context.setOffline(true)
  await page.goto('/theory/theory-interval-01')
  await page.getByRole('button', { name: /开始 5 题/ }).click()
  await page.getByRole('img', { name: '谱例' }).evaluate((img: HTMLImageElement) => img.decode())
})

test('从上一版离线服务切换时不闪失败提示，不刷新正在练习的页面', async ({ page, context }) => {
  await page.route('**/before-update', route => route.fulfill({ contentType: 'text/html', body: '<title>旧版</title>' }))
  await page.goto('/before-update')
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/previous-worker.js')
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('/previous-worker.js'))
  await page.addInitScript(() => {
    sessionStorage.navigations = String(Number(sessionStorage.navigations ?? 0) + 1)
    new MutationObserver(() => {
      if (document.querySelector('.offline-notice button')) sessionStorage.flashedFailure = 'yes'
    }).observe(document, { childList: true, subtree: true })
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: '离线练习包，可离线' })).toBeVisible({ timeout: 15_000 })
  expect(await page.evaluate(() => [
    navigator.serviceWorker.controller?.scriptURL.endsWith('/sw.js'),
    sessionStorage.navigations, sessionStorage.getItem('flashedFailure'),
  ])).toEqual([true, '1', null])
  await context.setOffline(true)
  await page.goto('/theory/mock')
  await expect(page.getByRole('button', { name: '开始模拟考' })).toBeVisible()
})

test('离线入口即使仍带完整清单，正文缺少脚本也需要补齐', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '离线练习包，可离线' }).click()
  const dialog = page.getByRole('dialog', { name: '离线练习包' })
  await page.evaluate(async () => {
    const cache = await caches.open('solfege-v1')
    const entry = await cache.match('/', { ignoreVary: true })
    const html = (await entry!.text()).replace(/<script [^>]*><\/script>/g, '')
    if (html.includes('<script ') || !html.includes('offline-chunks')) throw Error('入口模拟失败')
    await cache.put('/', new Response(html, { headers: entry!.headers }))
  })
  await context.setOffline(true)
  await dialog.getByRole('button', { name: '重新检查' }).click()
  await expect(dialog.locator('dl > div', { hasText: '首页与练习功能' })).toContainText('还缺 1 份')
  await context.setOffline(false)
  await dialog.getByRole('button', { name: '检查并补齐' }).click()
  await expect(dialog).toContainText('已补齐 1 份文件')
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('link', { name: /开始今日一练/ })).toBeVisible()
})

test('只在首页联网，离线交卷后可练错题、换题、重载回看并下载带谱练习单', async ({ page, context }) => {
  await visitOffline(page, context)
  const draft = {
    paper: THEORY_LEVELS.map(l => ({ levelId: l.id, question: { id: l.questions[0].id } })),
    answers: THEORY_LEVELS.map(l => l.id === 'theory-chord-01' ? 1 : l.questions[0].answer),
    index: 0,
  }
  await page.evaluate(paper => sessionStorage.setItem('solfege.theory.mock.draft.v1', JSON.stringify(paper)), draft)
  await page.goto('/theory/mock')
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
  await button('交卷').click()
  await button('错题再练').click()
  await page.getByText('大三和弦', { exact: true }).click()
  await button('看本轮小结').click()
  await button('换题巩固').click()
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('谱例中的三和弦是什么？')
  await page.reload()
  await button(/回顾上次模考/).click()
  await page.getByText('查看解析', { exact: true }).click()
  await expect(page.getByText('你的答案：小三和弦')).toBeVisible()
  await button('制作练习单').click()
  const task = page.waitForEvent('download')
  await button('下载练习单').click()
  const file = await task
  const html = await readFile(await file.path(), 'utf8')
  expect(html).toContain('data:image/svg+xml;base64,')
  expect(html).not.toMatch(/<script|正确答案|答案与解析|你的答案|wrongMarks/)
  await button('返回模考成绩').click()
  await expect(page.getByText('得分 39/40')).toBeVisible()
})
