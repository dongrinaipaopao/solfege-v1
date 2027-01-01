import { expect, test, type Page } from '@playwright/test'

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

test('输入时钟停在零点时可以取消，超时清理全部音轨，重试后走动才测音', async ({ page }) => {
  const { body, start, status, stats } = await practice(page)
  await body.evaluate(() => {
    const Audio = window.AudioContext
    let now = 0
    window.AudioContext = class extends Audio {
      get currentTime() { return now }
      get state(): AudioContextState { return super.state === 'closed' ? 'closed' : 'running' }
    }
    Object.assign(window, { tickInput() { now += .04 } })
  })
  await start.click()
  await expect(status).toContainText('启动音频')
  expect(await stats()).toMatchObject({ open: false, tracks: ['live'], context: true, recording: false })
  await start.click()
  expect(await stats()).toEqual({ ...released, calls: 1, tracks: ['ended'] })
  await start.click()
  await expect(status).toContainText('超时', { timeout: 7500 })
  expect(await stats()).toEqual({ ...released, calls: 2, tracks: ['ended', 'ended'] })
  await start.click()
  await expect(status).toContainText('启动音频')
  await body.evaluate(() => (window as any).tickInput())
  await expect(start).toHaveText('停止')
  expect(await stats()).toMatchObject({ open: true, calls: 3, tracks: ['ended', 'ended', 'live'] })
  await expect(status).toContainText('中断', { timeout: 7500 })
  expect(await stats()).toEqual({ ...released, calls: 3, tracks: ['ended', 'ended', 'ended'] })
  expect(await page.evaluate(() => localStorage.getItem('solfege_records_v1'))).toBeNull()
})

test('预备拍时钟不再走动，四拍没有放完就不进入连唱录音', async ({ page }) => {
  const { body, f, start, stats, status } = await practice(page)
  await f.locator('#subCont').click()
  await body.evaluate(() => {
    const w = window as any
    let count = 0
    w.sawRecording = false
    const rec = document.getElementById('recStatus')!
    new MutationObserver(() => {
      if (rec.textContent?.includes('录音中')) w.sawRecording = true
    }).observe(rec, { childList: true, subtree: true, characterData: true })
    // 无声预备拍。停在首个音频帧，设备仍自报运行。
    class Silent extends EventTarget {
      state = 'running'
      currentTime = .02
      createOscillator() { return { frequency: {}, connect() {}, start() {}, stop() {} } }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} } }
      close() { this.state = 'closed'; return Promise.resolve() }
    }
    w.AudioContext = new Proxy(window.AudioContext, {
      construct: (target, args) => ++count % 2 === 0 ? new Silent() : Reflect.construct(target, args),
    })
  })
  await start.click()
  await expect.poll(stats).toMatchObject({ counting: true, recording: false })
  await expect(status).toContainText('中断', { timeout: 7500 })
  expect(await body.evaluate(() => (window as any).sawRecording)).toBe(false)
  expect(await stats()).toEqual({ ...released, calls: 1, tracks: ['ended'] })
  await expect(f.locator('#recStatus')).toHaveText('未开始')
  await expect(f.locator('#result')).toBeHidden()
  await start.click()
  await expect.poll(stats).toMatchObject({ counting: true, recording: false })
  await body.evaluate(() => { (window as any).__solfegeDebug.state.toneCtx.currentTime += 4 })
  await expect.poll(stats, { timeout: 6500 }).toMatchObject({ counting: false, recording: true })
  await f.locator('#tabFree').click()
  expect(await stats()).toEqual({ ...released, calls: 2, tracks: ['ended', 'ended'] })
  await expect(f.locator('#result')).toBeHidden()
})

test('测音中途读帧失败释放音轨，可在原页重新测音', async ({ page }) => {
  const { body, f, start, stats, status } = await practice(page)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await f.locator('#tabFree').click()
  await start.click()
  await expect(start).toHaveText('停止')
  await body.evaluate(() => {
    const { analyser } = (window as any).__solfegeDebug.state.audio
    analyser.getFloatTimeDomainData = () => { throw Error('模拟设备读帧失败') }
  })
  await expect(start).toHaveText('开始')
  await expect(status).toContainText('音频输入')
  expect(await stats()).toEqual({ ...released, calls: 1, tracks: ['ended'] })
  await start.click()
  await expect(start).toHaveText('停止')
  await start.click()
  expect(await stats()).toEqual({ ...released, calls: 2, tracks: ['ended', 'ended'] })
  expect(errors).toEqual([])
})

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
  await expect(status).toContainText('4 拍后开始')
  expect(await stats()).toMatchObject({ tones: true, counting: true, recording: false })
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

test('连唱等声音就绪再倒数，等待中停止或播放中断都关闭输入，未唱完不出分', async ({ page }) => {
  const { f, start, body, stats, status } = await practice(page)
  await f.locator('#subCont').click()
  await body.evaluate(() => {
    const Audio = window.AudioContext
    let instances = 0
    // 输入使用浏览器无声音轨，第二个上下文（预备拍）先保持等待。
    window.AudioContext = new Proxy(Audio, {
      construct(target, args) {
        const ctx = Reflect.construct(target, args)
        if (++instances === 2) {
          Object.defineProperty(ctx, 'state', { value: 'suspended', configurable: true })
          ctx.resume = () => new Promise(resolve => { (window as any).allowTone = resolve })
        }
        return ctx
      },
    })
  })
  await start.click()
  await expect(status).toContainText('开启声音')
  await expect(start).toHaveText('取消预备')
  expect(await stats()).toMatchObject({ open: true, counting: false, recording: false })
  await start.click()
  await body.evaluate(() => (window as any).allowTone())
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
