import { expect, test, type Locator, type Page } from '@playwright/test'

/** 浏览器自己生成无声的输入流，只检查传输、权限与资源释放，绝不请求实体麦克风。 */
async function practice(page: Page, how: 'immediate' | 'pending' | 'fail' | 'denied' | 'blocked' = 'immediate') {
  await page.addInitScript(how => {
    const Audio = window.AudioContext
    const tracks: MediaStreamTrack[] = []
    const requests: Array<() => void> = []
    const destinations: MediaStreamAudioDestinationNode[] = []
    let controller: AudioContext | undefined
    let calls = 0
    const mock = {
      grant(index: number) { requests[index]() },
      end() { tracks.at(-1)!.dispatchEvent(new Event('ended')) },
      stats() {
        const s = (window as any).__solfegeDebug.state
        return {
          calls, tracks: tracks.map(t => t.readyState), open: s.running, counting: Boolean(s.countTimer),
          recording: s.recOn, source: Boolean(s.audio.source), tones: Boolean(s.toneCtx), context: Boolean(s.audio.ctx),
        }
      },
    }
    Object.assign(window, { inputMock: mock })
    Object.defineProperty(navigator, 'mediaDevices', { value: {
      getUserMedia() {
        const count = ++calls
        if (how === 'denied' && count === 1) return Promise.reject(new DOMException('test only', 'NotAllowedError'))
        return new Promise(resolve => {
          const grant = () => {
            const destination = (controller ??= new Audio()).createMediaStreamDestination()
            destinations.push(destination)
            tracks.push(...destination.stream.getTracks())
            resolve(destination.stream)
          }
          requests.push(grant)
          if (how !== 'pending') grant()
        })
      },
    } })
    if (how === 'fail') {
      window.AudioContext = new Proxy(Audio, { construct() { throw Error('音频设备初始化失败') } })
    }
    if (how === 'blocked') {
      window.AudioContext = class extends Audio {
        get state(): AudioContextState { return 'suspended' }
        resume(): Promise<void> { return new Promise(() => {}) }
      }
    }
  }, how)
  await page.goto('/ear')
  const f = page.frameLocator('iframe')
  await f.locator('.tabs.ready').waitFor()
  const start = f.locator('#btnStart')
  const status = f.locator('#status')
  const body = f.locator('body')
  const stats = () => body.evaluate(() => (window as any).inputMock.stats())
  const grant = (index: number) => body.evaluate((_, i) => (window as any).inputMock.grant(i), index)
  const hide = () => body.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const show = () => body.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  return { f, start, stats, grant, hide, show, body, status }
}

const released = { open: false, counting: false, recording: false, source: false, tones: false, context: false }

test('跟唱生成报告后主动释放输入和节拍器，仍可查看本轮报告', async ({ page }) => {
  const { f, start, stats, body } = await practice(page)
  await start.click()
  await expect(start).toHaveText('停止')
  await body.evaluate(() => {
    const s = (window as any).__solfegeDebug.state
    s.idx = s.melody.notes.length - 1
    s.noteStart = performance.now() - 12_000
  })
  await expect(f.locator('#result')).toBeVisible()
  await expect(start).toHaveText('开始')
  expect(await stats()).toEqual({ ...released, calls: 1, tracks: ['ended'] })
  await expect(f.locator('#status')).toContainText('练习完成')
})

test('授权等待中可以取消，旧请求迟到只释放自身，不关掉后来主动开启的输入', async ({ page }) => {
  const { start, stats, grant, hide, show } = await practice(page, 'pending')
  await start.click()
  await expect(start).toHaveText('取消请求')
  await start.click()
  await expect(start).toHaveText('开始')
  await start.click()
  await grant(1)
  await expect(start).toHaveText('停止')
  await grant(0)
  expect(await stats()).toMatchObject({ calls: 2, open: true, tracks: ['live', 'ended'] })
  await start.click()
  await start.click()
  await hide()
  await grant(2)
  await show()
  await expect(start).toHaveText('开始')
  expect(await stats()).toEqual({ ...released, calls: 3, tracks: ['ended', 'ended', 'ended'] })
})

test('切后台、输入中断和离开页面都会结束测音，不自动重启或生成成绩', async ({ page }) => {
  const { f, start, stats, body, hide, show, status } = await practice(page)
  await f.locator('#tabFree').click()
  await start.click()
  await expect(start).toHaveText('停止')
  await hide()
  await show()
  await expect(start).toHaveText('开始')
  expect(await stats()).toEqual({ ...released, calls: 1, tracks: ['ended'] })
  await start.click()
  await expect(start).toHaveText('停止')
  await body.evaluate(() => (window as any).inputMock.end())
  await expect(status).toContainText('中断')
  expect(await stats()).toEqual({ ...released, calls: 2, tracks: ['ended', 'ended'] })
  await start.click()
  await expect(start).toHaveText('停止')
  await body.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  expect(await stats()).toEqual({ ...released, calls: 3, tracks: ['ended', 'ended', 'ended'] })
  await expect(f.locator('#result')).toBeHidden()
})

test('连续视唱预备时停止会取消倒数和点击声，自由测音沿用独立操作', async ({ page }) => {
  const { f, start, status, stats } = await practice(page)
  await f.locator('#subCont').click()
  await start.click()
  await expect(start).toHaveText('停止并分析')
  expect(await stats()).toMatchObject({ tones: true, counting: true })
  await start.click()
  await expect(f.locator('#recStatus')).toHaveText('未开始')
  await expect(status).not.toContainText('拍后开始')
  expect(await stats()).toEqual({ ...released, calls: 1, tracks: ['ended'] })
  await f.locator('#tabFree').click()
  await start.click()
  await expect(start).toHaveText('停止')
  expect(await stats()).toMatchObject({ calls: 2, open: true, counting: false, tones: false, recording: false })
  await expect(status).toContainText('自由测音')
  await f.locator('#tabPractice').click()
  expect(await stats()).toEqual({ ...released, calls: 2, tracks: ['ended','ended'] })
})

test('输入硬件授权后启动失败或迟迟未就绪，均关闭所有输入轨并回到可操作状态', async ({ browser }) => {
  for (const reason of ['fail','blocked'] as const) {
    const page = await browser.newPage()
    try {
      const { start, stats, status } = await practice(page, reason)
      await start.click()
      await expect.poll(stats, { timeout: 8_000 }).toEqual({ ...released, calls: 1, tracks: ['ended'] })
      await expect(start).toHaveText('开始')
      await expect(status).toContainText('音频')
    } finally { await page.close() }
  }
})

test('拒绝权限后可自行重试，换曲目时结束旧曲的麦克风输入', async ({ page }) => {
  const { start, stats, f, status } = await practice(page, 'denied')
  await start.click()
  await expect(status).toContainText('麦克风')
  await expect(start).toHaveText('开始')
  expect(await stats()).toEqual({ ...released, calls: 1, tracks: [] })
  await start.click()
  await expect(start).toHaveText('停止')
  await f.getByRole('button', { name: /选择练习曲目/ }).click()
  await f.locator('#melodySel .melChip').nth(1).click()
  expect(await stats()).toEqual({ ...released, calls: 2, tracks: ['ended'] })
})

async function delayTone(body: Locator, instance: number) {
  await body.evaluate((_, instance) => {
    const Audio = window.AudioContext
    let instances = 0
    window.AudioContext = new Proxy(Audio, {
      construct(target, args) {
        const ctx = Reflect.construct(target, args)
        if (++instances === instance) {
          Object.defineProperty(ctx, 'state', { value: 'suspended', configurable: true })
          ctx.resume = () => new Promise<void>(resolve => {
            ;(window as any).allowTone = () => { Reflect.deleteProperty(ctx, 'state'); resolve() }
          })
        }
        return ctx
      },
    })
  }, instance)
  return () => body.evaluate(() => (window as any).allowTone())
}

test('连唱授权期间启动的标准音即使迟到，也不能占用预备拍', async ({ page }) => {
  const { f, start, body, grant, stats } = await practice(page, 'pending')
  await f.locator('#subCont').click()
  await start.click()
  const allowStandard = await delayTone(body, 1)
  await f.locator('#btnStdTone').click()
  await grant(0)
  await expect(start).toHaveText('停止并分析')
  await allowStandard()
  await expect.poll(stats, { timeout: 2000 }).toMatchObject({ open: true, counting: true, tones: true })
  await start.click()
  expect(await stats()).toMatchObject(released)
})

test('连唱等声音就绪再倒数，等待中停止或播放中断都关闭输入，未唱完不出分', async ({ page }) => {
  const { f, start, body, stats, status } = await practice(page)
  await f.locator('#subCont').click()
  // 输入使用浏览器无声音轨，第二个上下文（预备拍）先保持等待。
  const allowCountIn = await delayTone(body, 2)
  await start.click()
  await expect(status).toContainText('开启声音')
  expect(await stats()).toMatchObject({ open: true, counting: false, recording: false })
  await start.click()
  await allowCountIn()
  expect(await stats()).toEqual({ ...released, calls: 1, tracks: ['ended'] })
  await start.click()
  await expect.poll(stats).toMatchObject({ open: true, counting: true, tones: true })
  await f.locator('#btnRefAll2').click()
  await expect(status).toContainText('先停止')
  await expect(f.locator('#btnRefAll2')).toHaveText('▶ 听整条')
  await body.evaluate(() => (window as any).__solfegeDebug.state.toneCtx.suspend())
  await expect(status).toContainText('中断')
  await expect(start).toHaveText('开始')
  await expect(f.locator('#result')).toBeHidden()
  expect(await stats()).toEqual({ ...released, calls: 2, tracks: ['ended','ended'] })
})
