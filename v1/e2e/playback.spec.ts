import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

// 真实 Web Audio 调度，输出接到无声节点。只干预设备就绪与中断时机。
async function monitor(page: Page, blocked = false) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(hold => {
    const Native = window.AudioContext
    const contexts: Output[] = []
    let starts = 0
    class Output extends Native {
      waiting = hold
      interrupted = false
      wake?: () => void
      constructor() {
        super()
        contexts.push(this)
        const silent = this.createGain()
        silent.gain.value = 0
        silent.connect(this.destination)
        Object.defineProperty(this, 'destination', { value: silent })
      }
      get state(): AudioContextState {
        if (super.state === 'closed') return 'closed'
        if (this.waiting) return 'suspended'
        if (this.interrupted) return 'interrupted' as AudioContextState
        return super.state
      }
      resume() {
        if (!this.waiting) return super.resume()
        return new Promise<void>(resolve => { this.wake = resolve })
      }
      createOscillator() {
        starts++
        return super.createOscillator()
      }
      createBufferSource() {
        starts++
        return super.createBufferSource()
      }
    }
    window.AudioContext = Output
    Object.assign(window, {
      playback: {
        inspect: () => ({ states: contexts.map(ctx => ctx.state), starts }),
        release() {
          hold = false
          for (const ctx of contexts) {
            ctx.waiting = false
            ctx.wake?.()
          }
        },
        interrupt() {
          const ctx = contexts.at(-1)!
          ctx.interrupted = true
          ctx.dispatchEvent(new Event('statechange'))
        },
      },
    })
  }, blocked)
  return {
    errors,
    read: () => page.evaluate(() => (window as any).playback.inspect()),
    states: () => page.evaluate(() => (window as any).playback.inspect().states),
    release: () => page.evaluate(() => (window as any).playback.release()),
    interrupt: () => page.evaluate(() => (window as any).playback.interrupt()),
    leave: () => page.evaluate(() => { window.dispatchEvent(new Event('pagehide')) }),
  }
}

async function openConcert(page: Page) {
  await page.goto('/theory/room')
  await button(page, '窗边合奏').first().click()
  await button(page, '开始演奏').click()
}

test('窗边合奏等声音就绪再排音，取消后迟到的唤醒和离页都不会出声', async ({ page }) => {
  const audio = await monitor(page, true)
  await openConcert(page)
  expect(await audio.read()).toEqual({ states: ['suspended'], starts: 0 })
  await button(page, '取消启动').click()
  await audio.release()
  await expect.poll(audio.read).toEqual({ states: ['closed'], starts: 0 })
  await button(page, '开始演奏').click()
  await expect(button(page, '暂停')).toBeVisible()
  await expect.poll(audio.states).toEqual(['closed', 'running'])
  await audio.leave()
  await expect.poll(audio.states).toEqual(['closed', 'closed'])
  await expect(button(page, '开始演奏')).toBeVisible()
  expect(audio.errors).toEqual([])
})

test('手动暂停保留进度，合奏被打断时松开琴键，重新点按才能重播', async ({ page }) => {
  const audio = await monitor(page)
  await openConcert(page)
  const progress = page.getByRole('progressbar', { name: '演奏进度' })
  const position = () => progress.evaluate(node => (node as HTMLProgressElement).value)
  await expect.poll(position).toBeGreaterThan(0.12)
  await button(page, '暂停').click()
  await expect.poll(audio.states).toEqual(['suspended'])
  const at = await position()
  await button(page, '继续演奏').click()
  await expect.poll(position).toBeGreaterThan(at)
  await page.keyboard.down('a')
  await expect(page.locator('.concert-keys [data-active="true"]')).toHaveCount(1)
  await audio.interrupt()
  await expect(page.getByRole('alert')).toContainText('中断')
  await expect.poll(audio.states).toEqual(['closed'])
  await expect(page.locator('.concert-keys [data-active="true"]')).toHaveCount(0)
  await page.keyboard.up('a')
  expect(await position()).toBe(0)
  await button(page, '开始演奏').click()
  await expect.poll(audio.states).toEqual(['closed', 'running'])
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect.poll(audio.states).toEqual(['closed', 'closed'])
  expect(audio.errors).toEqual([])
})

test('配乐设备无响应可重试，原请求迟到不能再排音，离页立即停声', async ({ page }) => {
  const audio = await monitor(page, true)
  await page.goto('/theory/room/ferry')
  await button(page, '试听 A').click()
  await expect(page.getByRole('alert')).toContainText('声音没有启动', { timeout: 7500 })
  await expect.poll(audio.read).toEqual({ states: ['closed'], starts: 0 })
  await audio.release()
  await button(page, '试听 B').click()
  await expect(page.getByText('正在播放 · B')).toBeVisible()
  expect(await audio.read()).toEqual({ states: ['closed', 'running'], starts: 1 })
  await audio.leave()
  await expect.poll(audio.states).toEqual(['closed', 'closed'])
  await expect(button(page, '选 A')).toBeDisabled()
  expect(audio.errors).toEqual([])
})

test('配乐连听在 B 中断，只保留已听完的 A，重听 B 才可投票', async ({ page }) => {
  const audio = await monitor(page)
  await page.goto('/theory/room/ferry?from=room')
  await button(page, '连听 A / B').click()
  await expect(page.getByText('正在播放 · B')).toBeVisible({ timeout: 13000 })
  await audio.interrupt()
  await expect(page.getByRole('alert')).toContainText('中断')
  await expect.poll(audio.states).toEqual(['closed'])
  await expect(button(page, '选 A')).toBeDisabled()
  await button(page, '试听 B').click()
  await expect(button(page, '选 A')).toBeEnabled({ timeout: 7500 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect.poll(audio.states).toEqual(['closed', 'running'])
  expect(audio.errors).toEqual([])
})

test('三轮盲听被打断不会提前解锁选项，重播整题后可作答', async ({ page }) => {
  const audio = await monitor(page)
  await page.goto('/theory/room/listen')
  await button(page, '节奏').click()
  await page.getByRole('button', { name: /开始听辨/ }).click()
  await button(page, '播放题目').click()
  await expect.poll(audio.states).toEqual(['running'])
  // WebKit 首次唤醒时，设备先进入 running，首个音会稍后才排入。
  await expect.poll(async () => (await audio.read()).starts).toBeGreaterThan(0)
  await audio.interrupt()
  await expect(page.getByRole('alert')).toContainText('中断')
  await expect.poll(audio.states).toEqual(['closed'])
  const answer = page.getByRole('button', { name: /^选择 A/ })
  await expect(answer).toBeDisabled()
  await button(page, '播放题目').click()
  await expect(answer).toBeEnabled({ timeout: 7500 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(audio.errors).toEqual([])
})

test('合奏在排音途中失败也会释放已经启动的发声节点，可原地重试', async ({ page }) => {
  const audio = await monitor(page)
  await page.goto('/theory/room')
  await button(page, '窗边合奏').first().click()
  await page.evaluate(() => {
    let attempts = 0
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      const osc = create.call(this)
      if (++attempts === 3) osc.start = () => { throw new Error('无法安排第三个音') }
      return osc
    }
  })
  await button(page, '开始演奏').click()
  await expect(page.getByRole('alert')).toContainText('无法播放')
  await expect.poll(audio.states).toEqual(['closed'])
  await button(page, '开始演奏').click()
  await expect(button(page, '暂停')).toBeVisible()
  await expect.poll(audio.states).toEqual(['closed', 'running'])
  expect(audio.errors).toEqual([])
})

test('配乐合成线程不返回时改在页面内完成，只播放最后一次选择', async ({ page }) => {
  const audio = await monitor(page)
  await page.goto('/theory/room/ferry')
  await page.evaluate(() => {
    window.Worker = class extends Worker {
      postMessage() { /* 模拟宿主拦截消息却没有报错 */ }
    }
  })
  await button(page, '试听 A').click()
  await button(page, '试听 B').click()
  await expect(page.getByText('正在播放 · B')).toBeVisible({ timeout: 10500 })
  await expect.poll(() => page.workers().length).toBe(0)
  expect((await audio.read()).starts).toBe(1)
  await button(page, '停止').click()
  await expect(button(page, '选 A')).toBeDisabled()
  await button(page, '试听 A').click()
  await expect(page.getByText('正在播放 · A')).toBeVisible()
  expect((await audio.read()).starts).toBe(2)
  expect(audio.errors).toEqual([])
})

test('设备报告运行但音频时钟始终停在零时，合奏不排音，超时后可以再试', async ({ page }) => {
  const audio = await monitor(page)
  await page.goto('/theory/room')
  await page.evaluate(() => {
    let first = true
    window.AudioContext = class extends AudioContext {
      constructor() {
        super()
        if (first) Object.defineProperty(this, 'currentTime', { value: 0 })
        first = false
      }
    }
  })
  await button(page, '窗边合奏').first().click()
  await button(page, '开始演奏').click()
  await expect.poll(audio.states).toEqual(['running'])
  await expect(button(page, '取消启动')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('无法播放', { timeout: 7500 })
  await expect.poll(audio.read).toEqual({ states: ['closed'], starts: 0 })
  await button(page, '开始演奏').click()
  await expect(button(page, '暂停')).toBeVisible()
  await expect.poll(audio.states).toEqual(['closed', 'running'])
  expect(audio.errors).toEqual([])
})
