import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const route = '/theory/room/ferry'
const progress = (page: Page) => page.evaluate(() => localStorage.getItem('solfege.theory.v1'))

test('配乐委托：先盲听再揭晓，改编和换题不影响琴房进度', async ({ page }) => {
  await page.goto('/theory/room')
  const entry = page.getByRole('link', { name: /配乐委托.*末班渡轮/ })
  await expect(entry).toBeVisible()
  const before = await progress(page)
  await entry.click()
  const pick = page.getByRole('button', { name: '选 A' })
  await expect(pick).toBeDisabled()
  await page.getByRole('button', { name: '试听 A' }).click()
  await page.getByRole('button', { name: '停止' }).click()
  await expect(pick).toBeDisabled()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '连听 A / B' }).click()
  await expect(pick).toBeEnabled({ timeout: 15000 })
  await expect(page.getByText(/C 小三和弦/)).toHaveCount(0)
  await pick.click()
  await expect(page.getByText(/只把三音/)).toBeVisible()
  await page.getByRole('button', { name: /动手改编/ }).click()
  await page.getByRole('button', { name: /三音/ }).click()
  await page.getByRole('button', { name: /降半音/ }).click()
  await expect(page.getByText(/现在是 C 小三和弦/)).toBeVisible()
  await page.getByRole('button', { name: /试一题/ }).click()
  await page.getByRole('button', { name: 'D', exact: true }).click()
  await expect(page.getByText(/D 是根音/)).toBeVisible()
  await page.getByRole('button', { name: 'F♯' }).click()
  await expect(page.getByText(/D · F · A/)).toBeVisible()
  await page.getByRole('button', { name: '听听 F♯ 变成 F' }).click()
  const demo = page.getByRole('dialog', { name: 'D 大三与 D 小三' })
  await expect(demo.getByRole('button', { name: /^分步听/ })).toHaveText('D4 · F♯4 · A4')
  await demo.getByRole('button', { name: /^试听 B/ }).click()
  await expect(demo.getByRole('button', { name: /^分步听/ })).toHaveText('D4 · F4 · A4')
  await demo.getByRole('button', { name: '关闭声音示范' }).click()
  await page.getByRole('button', { name: '回到我的配乐' }).click()
  await page.getByRole('button', { name: '同伴盲听' }).click()
  await expect(page.getByText(/E♭/)).toHaveCount(0)
  await expect(pick).toBeDisabled()
  await page.getByRole('button', { name: '返回配乐台' }).click()
  await page.getByRole('button', { name: '还原' }).click()
  await expect(page.getByRole('button', { name: '保存 WAV' })).toBeDisabled()
  await page.getByRole('link', { name: /我的琴房/ }).click()
  await expect(entry).toBeVisible()
  expect(await progress(page)).toBe(before)
})

test('两个改编都能导出 12 秒立体声，前九秒完全一致，末三秒不同', async ({ page }) => {
  await page.goto(route)
  await page.getByRole('button', { name: '直接进入配乐台' }).click()
  const save = async (tone: RegExp) => {
    await page.getByRole('button', { name: tone }).click()
    await page.getByRole('button', { name: /降半音/ }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: '保存 WAV' }).click()
    const bytes = await readFile(await (await download).path())
    expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
    expect(bytes.readUInt16LE(22)).toBe(2)
    expect(bytes.readUInt32LE(24)).toBe(32000)
    expect(bytes.length).toBe(44 + 32000 * 4 * 12)
    return bytes.subarray(44)
  }
  const a = await save(/三音/)
  const b = await save(/五音/)
  const end = 32000 * 4 * 9
  expect(a.subarray(0, end).some(sample => sample !== 0)).toBe(true)
  expect(a.subarray(0, end).equals(b.subarray(0, end))).toBe(true)
  expect(a.subarray(end).equals(b.subarray(end))).toBe(false)
})

test('配乐委托 320px 无横溢，无音频设备时能退出', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.addInitScript(() => Object.defineProperty(window, 'AudioContext', { value: undefined }))
  await page.goto(route)
  await page.getByRole('button', { name: '试听 B' }).click()
  await expect(page.getByRole('alert')).toContainText('声音没有启动')
  for (const mode of ['blind', 'edit']) {
    if (mode === 'edit') await page.getByRole('button', { name: '直接进入配乐台' }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
  }
  await page.getByRole('link', { name: /我的琴房/ }).click()
  await expect(page.getByRole('heading', { name: '我的琴房' })).toBeVisible()
})

test('配乐委托在第一次主动试听时才创建合成线程，停止后复用，离开时释放', async ({ page }) => {
  // Worker 的构造与 Playwright 收到 worker 事件不同步，直接统计构造次数。
  await page.addInitScript(() => {
    const log = window as Window & { soundWorkers: number }
    log.soundWorkers = 0
    window.Worker = new Proxy(window.Worker, {
      construct(target, args) {
        log.soundWorkers++
        return Reflect.construct(target, args)
      },
    })
  })
  const starts = () => page.evaluate(() => (window as Window & { soundWorkers: number }).soundWorkers)
  await page.goto(route)
  await expect(page.getByRole('button', { name: '试听 A' })).toBeVisible()
  expect(await starts()).toBe(0)
  await page.getByRole('button', { name: '试听 A' }).click()
  await expect.poll(starts).toBe(1)
  await page.getByRole('button', { name: '停止' }).click()
  await page.getByRole('button', { name: '试听 B' }).click()
  await expect(page.getByText(/正在播放 · B/)).toBeVisible()
  expect(await starts()).toBe(1)
  await page.getByRole('link', { name: /我的琴房/ }).click()
  await expect.poll(() => page.workers().length).toBe(0)
})
