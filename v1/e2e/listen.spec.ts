import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const listen = '/theory/room/listen'
const triad = '/theory/theory-chord-01'
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const state = (page: Page) => page.evaluate(() => ({
  progress: localStorage.getItem('solfege.theory.v1'),
  level: sessionStorage.getItem('solfege.theory.level.draft.v1'),
  mock: sessionStorage.getItem('solfege.theory.mock.draft.v1'),
}))

async function audit(page: Page) {
  const overflow = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog, .listen-actions')]
    .filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.className))
  expect(overflow).toEqual([])
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
}

test('关卡示范能分听、连听和慢放，盲听完整播放前不泄题，关闭回到原处', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(triad)
  const trigger = button(page, '听示范')
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: '三和弦的构成' })
  await expect(dialog).toBeVisible()
  await expect(button(page, '停止')).toBeDisabled()
  await audit(page)
  await button(page, /^试听 B/).click()
  await expect(dialog.locator('.ebony[data-key=on]')).toHaveCount(1)
  await button(page, /慢放/).click()
  await expect(button(page, /慢放/)).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, '停止')).toBeDisabled()
  await button(page, '连听 A / B').click()
  await expect(button(page, /^试听 A/)).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, /^试听 B/)).toHaveAttribute('aria-pressed', 'true')
  await button(page, /^分步听/).click()
  await button(page, '盲听一题').click()
  const choose = button(page, /^选择 A/)
  await expect(choose).toBeDisabled()
  await button(page, '播放题目').click()
  await button(page, '停止').click()
  await expect(choose).toBeDisabled()
  await expect(dialog.locator('.listen-score, .listen-feedback, .listen-detail, [data-correct]')).toHaveCount(0)
  await audit(page)
  await button(page, '播放题目').click()
  await expect(choose).toBeEnabled({ timeout: 8000 })
  await choose.tap()
  await expect(dialog.locator('.listen-feedback')).toBeVisible()
  await expect(choose).toHaveCount(0)
  await audit(page)
  await button(page, '再试一题').click()
  await expect(choose).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect(button(page, /开始 5 题/)).toBeEnabled()
  expect(await state(page)).toEqual({ progress: null, level: null, mock: null })
})

test('琴房三轮按章练，答错能对照和回看概念卡，学习档案与两种草稿不变', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/theory/room')
  await page.getByRole('link', { name: /听辨小课/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('听辨小课')
  await page.evaluate(() => {
    sessionStorage.setItem('solfege.theory.level.draft.v1', '闯关草稿占位')
    sessionStorage.setItem('solfege.theory.mock.draft.v1', '模拟卷草稿占位')
    Math.random = () => 0.125
  })
  const before = await state(page)
  await button(page, '和弦').click()
  await expect(page.locator('.listen-playlist li small')).toHaveText([/^D-/, /^D-/, /^D-/])
  await audit(page)
  await button(page, /开始听辨/).click()
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.listen-meter p')).toContainText(`${i + 1} / 3`)
    const pick = button(page, i === 0 ? /^选择 B/ : /^选择 A/)
    await expect(pick).toBeDisabled()
    if (i === 0) {
      await audit(page)
      await button(page, '对照听 A / B').click()
      await button(page, /^试听 B/).click()
      await button(page, '回到盲听').click()
      await expect(pick).toBeDisabled()
    }
    await button(page, '播放题目').click()
    await expect(pick).toBeEnabled({ timeout: 8000 })
    await pick.click()
    await expect(page.locator('.listen-feedback')).toContainText(i === 0 ? '再听听' : '听对了')
    if (i === 0) await audit(page)
    await button(page, i === 2 ? '查看结果' : '下一轮').click()
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('本组听对 2 / 3')
  await page.getByText('看概念卡', { exact: false }).first().click()
  await expect(page.locator('details[open] b')).toBeVisible()
  await audit(page)
  await button(page, /重听/).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await button(page, '关闭声音示范').click()
  await button(page, '再来一组').click()
  expect(await state(page)).toEqual(before)
})

test('连点、切后台和关闭弹窗会停声，返回时不自动重播，不打开麦克风', async ({ page }) => {
  await page.addInitScript(() => {
    const engines: AudioContext[] = []
    Object.assign(window, { engines, recordingRequests: 0 })
    window.AudioContext = new Proxy(AudioContext, {
      construct(Target, args) {
        const ctx = new Target(...args)
        engines.push(ctx)
        return ctx
      },
    })
    navigator.mediaDevices.getUserMedia = async () => {
      ;(window as any).recordingRequests++
      throw new Error('不可请求录音')
    }
  })
  const states = () => page.evaluate(() => (window as any).engines.map((ctx: AudioContext) => ctx.state))
  await page.goto(triad)
  await button(page, '听示范').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await states()).toEqual([])
  await button(page, '连听 A / B').dblclick()
  await button(page, /^试听 B/).tap()
  await expect.poll(states).toEqual(['running'])
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(button(page, '停止')).toBeDisabled()
  await expect.poll(states).toEqual(['closed'])
  await button(page, '连听 A / B').click()
  await button(page, '关闭声音示范').click()
  await expect.poll(states).toEqual(['closed', 'closed'])
  expect(await page.evaluate(() => (window as any).recordingRequests)).toBe(0)
})

test('音频设备不可用时提示失败并保留图解，未听完不能盲猜', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: undefined })
  })
  await page.goto(listen)
  await button(page, '节奏').click()
  await button(page, /开始听辨/).click()
  await button(page, '播放题目').click()
  await expect(page.getByRole('alert')).toContainText('暂时无法播放')
  await expect(button(page, /^选择 A/)).toBeDisabled()
  await button(page, '对照听 A / B').click()
  await expect(page.locator('.listen-beats')).toBeVisible()
  await expect(page.locator('.listen-detail')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('link', { name: '返回琴房' }).click()
  await expect(page.getByRole('heading', { name: '我的琴房' })).toBeVisible()
})

test('实际渲染 80 段示范有声且不削波，D 大小三的频谱中三音相差半音', async ({ page }) => {
  await page.goto(listen)
  const levels = await page.evaluate(async () => {
    const modules = ['examples', 'timeline', 'voice'].map(name => '/src/listen/' + name + '.ts')
    const [{ PAIRS }, { clipsToPlan }, { schedule }] = await Promise.all(modules.map(url => import(url)))
    const rate = 24000
    const data = []
    for (const [key, pair] of Object.entries(PAIRS)) {
      for (const clip of (pair as any).clips) {
        const plan = clipsToPlan([clip])
        const ctx = new OfflineAudioContext(1, Math.ceil((plan.length + 0.05) * rate), rate)
        schedule(ctx, plan, 0.02)
        const pcm = (await ctx.startRendering()).getChannelData(0)
        let sum = 0, peak = 0
        for (const x of pcm) { sum += x * x; peak = Math.max(peak, Math.abs(x)) }
        function tone(hz: number) {
          let cos = 0, sin = 0
          for (let i = 0; i < rate; i++) {
            const angle = 2 * Math.PI * i * hz / rate
            cos += pcm[i] * Math.cos(angle)
            sin += pcm[i] * Math.sin(angle)
          }
          return Math.hypot(cos, sin)
        }
        data.push({ key, title: clip.title, peak, rms: Math.sqrt(sum / pcm.length),
          third: key === 'D-08' ? tone(369.994) / tone(349.228) : 0 })
      }
    }
    return data
  })
  expect(levels).toHaveLength(80)
  for (const clip of levels) {
    expect(clip.rms, clip.key + clip.title).toBeGreaterThan(0.001)
    expect(clip.peak, clip.key + clip.title).toBeLessThan(0.97)
  }
  const d = levels.filter(x => x.key === 'D-08')
  expect(d[0].third).toBeGreaterThan(10)
  expect(d[1].third).toBeLessThan(0.1)
})
