import { expect, test, type Page } from '@playwright/test'

async function openRoom(page: Page, tier = 0) {
  await page.goto('/theory/room')
  await expect(page.getByRole('heading', { name: '我的琴房' })).toBeVisible()
  if (!tier) return
  await page.evaluate(count => {
    const key = 'solfege.theory.v1'
    const save = JSON.parse(localStorage.getItem(key)!)
    save.studio.delivered = count
    save.upgrades = { piano: 1, metronome: 1 }
    save.points = 26
    localStorage.setItem(key, JSON.stringify(save))
  }, tier)
  await page.reload()
}

test('布置可预览所有房型和家具，锁定的预览不能保存或改变余额', async ({ page }) => {
  await openRoom(page)
  const before = await page.evaluate(() => localStorage.getItem('solfege.theory.v1'))
  await page.getByRole('button', { name: '试放钢琴' }).click()
  const desk = page.getByRole('dialog')
  await expect(desk.getByRole('img', { name: /已摆放钢琴/ })).toBeVisible()
  await expect(desk.getByRole('button', { name: /购买立式钢琴/ })).toBeDisabled()
  await desk.getByRole('button', { name: '房型', exact: true }).click()
  await desk.getByRole('button', { name: /海港音乐厅/ }).click()
  await expect(desk.getByRole('img', { name: /海港音乐厅/ })).toBeVisible()
  await expect(desk.getByRole('button', { name: /设为常用/ })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '试放钢琴' })).toBeFocused()
  expect(await page.evaluate(() => localStorage.getItem('solfege.theory.v1'))).toBe(before)
})

test('常用房型、收纳与重新摆放可以跨刷新保存，加成和余额不变', async ({ page }) => {
  await openRoom(page, 16)
  const homeRoom = page.getByRole('link', { name: /我的琴房/ })
  await page.getByRole('link', { name: '返回学习首页' }).click()
  await expect(homeRoom).toHaveCSS('background-image', /room-1\.webp/)
  await homeRoom.click()
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: '布置琴房' }).click()
  await dialog.getByRole('button', { name: /街角琴房/ }).click()
  await dialog.getByRole('button', { name: '设为常用' }).click()
  await page.reload()
  await expect(page.getByRole('img', { name: /街角琴房.*已摆放钢琴/ })).toBeVisible()
  await page.getByRole('link', { name: '返回学习首页' }).click()
  await expect(homeRoom).toHaveCSS('background-image', /room-0\.webp/)
  await homeRoom.click()
  await page.getByRole('button', { name: '收纳立式钢琴', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('img', { name: /已摆放钢琴/ })).toHaveCount(0)
  await expect(page.getByText(/每单.*\+2/).first()).toBeVisible()
  await page.getByRole('button', { name: '摆放立式钢琴', exact: true }).click()
  await expect(page.getByRole('img', { name: /已摆放钢琴/ })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('solfege.theory.v1')!).points)).toBe(26)
})

test('交付的第一封信能重读，其他人的信仍保密，跨日还在', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 20, 23, 58) })
  await openRoom(page)
  const name = await page.evaluate(() => {
    const key = 'solfege.theory.v1'
    const save = JSON.parse(localStorage.getItem(key)!)
    const order = save.studio.orders[0]
    save.attempts = [5, 3].map((correct, i) => ({
      levelId: save.studio.orders[i].levelId, finishedAt: new Date().toISOString(),
      correct, total: 5, points: correct * 3, stars: correct - 2, maxCombo: correct, answers: [],
    }))
    localStorage.setItem(key, JSON.stringify(save))
    return order.student
  })
  const data = () => page.evaluate(() => localStorage.getItem('solfege.theory.v1'))
  const before = await data()
  await page.goto('/')
  const entrance = page.getByRole('link', { name: /我的琴房/ })
  await expect(entrance).toContainText('1 单可交付')
  expect(await data()).toBe(before)
  await entrance.click()
  await page.getByRole('button', { name: '交付给' + name }).click()
  await page.getByRole('button', { name: '读' + name + '的来信' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('第 1 封')
  const letter = await dialog.getByRole('blockquote').innerText()
  expect(letter.length).toBeGreaterThan(15)
  await expect(dialog.getByRole('blockquote')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.clock.fastForward(5000)
  await expect(page.locator('.room-banner')).toHaveAttribute('data-expression', 'puzzled')
  await expect(page.locator('.room-banner')).toContainText('80%')
  await page.getByRole('link', { name: '返回学习首页' }).click()
  await expect(entrance).toContainText('1 位待上课')
  const paid = await data()
  await page.clock.fastForward(3 * 60 * 1000)
  await expect(entrance).not.toContainText('待上课')
  expect(await data()).toBe(paid)
  await entrance.click()
  await page.reload()
  await page.getByRole('button', { name: /学员来信/ }).click()
  await expect(dialog).toContainText(letter)
  await page.keyboard.press('Escape')
  // 跨日后再交付一单，没有手记礼物时应直接提示新来信。
  await page.evaluate(() => {
    const key = 'solfege.theory.v1'
    const save = JSON.parse(localStorage.getItem(key)!)
    save.attempts.push({ levelId: save.studio.orders[0].levelId, finishedAt: new Date().toISOString(),
      correct: 5, total: 5, points: 15, stars: 3, maxCombo: 5, answers: [] })
    localStorage.setItem(key, JSON.stringify(save))
  })
  await page.reload()
  await page.getByRole('button', { name: /交付给/ }).click()
  await expect(page.locator('.room-banner')).toHaveAttribute('data-expression', 'surprise')
  await expect(page.locator('.room-banner')).toContainText('留了封信')
})

test('窗边合奏由用户启动，支持键盘和暂停，退出停止音频', async ({ page }) => {
  await page.addInitScript(() => {
    const contexts: AudioContext[] = []
    Object.assign(window, { roomAudio: contexts })
    const WebAudio = window.AudioContext
    window.AudioContext = class extends WebAudio {
      constructor() {
        super()
        contexts.push(this)
      }
    }
  })
  await openRoom(page)
  const states = () => page.evaluate(() => (window as unknown as { roomAudio: AudioContext[] }).roomAudio.map(ctx => ctx.state))
  await page.getByRole('button', { name: '窗边合奏', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  expect(await states()).toEqual([])
  await dialog.getByRole('button', { name: '开始演奏' }).click()
  await expect.poll(states).toEqual(['running'])
  await page.keyboard.down('a')
  await expect(dialog.getByRole('button', { name: /低音区.*Do|Do.*A/ }).first()).toHaveAttribute('data-active', 'true')
  await page.keyboard.up('a')
  await dialog.getByRole('button', { name: '暂停' }).click()
  await expect.poll(states).toEqual(['suspended'])
  await page.keyboard.press('Escape')
  await expect.poll(states).toEqual(['closed'])
})

test('宽屏四人课表可翻页，焦点从弹窗回到对应按钮，手机显示全部', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await openRoom(page, 40)
  await page.evaluate(() => {
    const key = 'solfege.theory.v1'
    const save = JSON.parse(localStorage.getItem(key)!)
    save.studio.day = ''
    localStorage.setItem(key, JSON.stringify(save))
  })
  await page.reload()
  const list = page.getByRole('list', { name: '今日学员订单' })
  const people = list.getByRole('listitem')
  await expect(people).toHaveCount(4)
  await page.getByRole('button', { name: '下一组学员' }).click()
  await expect(people.last().getByRole('link', { name: /去备课/ })).toBeInViewport({ ratio: 0.98 })
  const plan = people.last().getByRole('button', { name: '排特别课' })
  await plan.click()
  await page.keyboard.press('Escape')
  await expect(plan).toBeFocused()
  await page.getByRole('button', { name: '上一组学员' }).click()
  await expect(people.first()).toBeInViewport({ ratio: 0.9 })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('button', { name: '下一组学员' })).toBeHidden()
  expect(await list.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1)
})

test('合奏在无音频能力的浏览器可退出，摸猫和聊天不改动经营进度', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'AudioContext', { value: undefined }))
  await openRoom(page)
  const before = await page.evaluate(() => localStorage.getItem('solfege.theory.v1'))
  await page.getByRole('button', { name: /摸摸小猫/ }).tap()
  await expect(page.locator('.room-banner')).toHaveAttribute('data-expression', 'happy')
  await expect(page.getByRole('button', { name: /和小汐聊天/ })).toContainText('休止符')
  const banner = page.getByRole('button', { name: /和小汐聊天/ })
  const base = banner.locator('img')
  const anchor = await base.boundingBox()
  for (const expression of ['smile', 'puzzled', 'surprise', 'happy', 'focus', 'smile']) {
    await banner.tap()
    await expect(banner).toHaveAttribute('data-expression', expression)
    expect(await base.boundingBox()).toEqual(anchor)
    if (expression === 'smile') await expect(banner.locator('.xiaoxi-face')).toHaveCount(0)
    else await expect(banner.locator('.xiaoxi-face')).toHaveCSS('background-image', new RegExp('xiaoxi-' + expression))
  }
  await page.getByRole('button', { name: '窗边合奏', exact: true }).tap()
  await page.getByRole('button', { name: '开始演奏' }).tap()
  await expect(page.getByRole('alert')).toContainText('无法播放')
  await page.getByRole('button', { name: '关闭' }).tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('solfege.theory.v1'))).toBe(before)
})

test('琴房弹窗 320px 可用且无严重无障碍问题', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  await page.setViewportSize({ width: 320, height: 700 })
  await openRoom(page)
  const desk = page.getByRole('dialog')
  for (const name of [/排特别课/, /布置琴房/, /琴房手记/, /学员来信/, /窗边合奏/, /店长指南/, /欣赏全景/]) {
    await page.getByRole('button', { name }).first().click()
    await expect(desk).toBeVisible()
    expect(await desk.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
    const results = await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa']).analyze()
    const serious = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
    expect.soft(serious.map(v => [v.id, v.nodes.map(n => n.target.join(' '))]), String(name)).toEqual([])
    await page.keyboard.press('Escape')
    await expect(desk).not.toBeVisible()
  }
})
