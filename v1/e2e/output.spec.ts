import { expect, test, type Page } from '@playwright/test'

/** 只接管输出时钟。无连接的节点让用例可重放阻塞、迟到和系统中断。 */
async function audioPage(page: Page, mode: 'suspended' | 'running' | 'unsupported' | 'frozen' = 'suspended') {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/ear')
  const frame = page.frameLocator('iframe')
  const body = frame.locator('body')
  await frame.locator('.tabs.ready').waitFor()
  await body.evaluate((_, mode) => {
    const w = window as any
    const contexts: Output[] = []
    let played = 0, requests = 0, failNext = false
    const hit = () => {
      if (failNext) {
        failNext = false
        throw Error('模拟发声节点故障')
      }
      played++
    }
    class Output extends EventTarget {
      state: string = mode === 'frozen' ? 'running' : mode
      currentTime = mode === 'frozen' ? 0 : .02
      resolve?: () => void
      reject?: () => void
      constructor() {
        super()
        if (mode === 'unsupported') throw Error('No output')
        contexts.push(this)
      }
      resume() {
        return new Promise<void>((resolve, reject) => { this.resolve = resolve; this.reject = reject })
      }
      change(state: string) {
        this.state = state
        this.dispatchEvent(new Event('statechange'))
      }
      close() { this.change('closed'); return Promise.resolve() }
      createGain() {
        return { connect() {}, disconnect() {}, gain: { setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} } }
      }
      createOscillator() { return { frequency: {}, connect() {}, start: hit, stop() {} } }
    }
    w.AudioContext = Output
    w.createRhythmKit = () => ({ tick: hit, hit, lead: hit })
    Object.defineProperty(navigator, 'mediaDevices', { value: {
      getUserMedia() { requests++; return Promise.reject(Error('Unexpected input')) },
    } })
    w.outputs = {
      step(i: number) { contexts[i].currentTime += .55 },
      breakNode() { failNext = true },
      resolve(i: number) {
        const c = contexts[i]
        if (c.state !== 'closed') c.change('running')
        c.resolve?.()
      },
      reject(i: number) { contexts[i].reject?.() },
      interrupt() { contexts.at(-1)?.change('interrupted') },
      read() {
        const s = w.SolfegeRhythmGame.debug.state
        return { played, requests, states: contexts.map(c => c.state), running: s.running, demo: s.demo,
          tones: Boolean(w.__solfegeDebug.state.toneCtx), result: s.result, misses: s.counts?.miss ?? 0 }
      },
    }
  }, mode)
  const button = (id: string) => frame.locator('#' + id)
  const read = () => body.evaluate(() => (window as any).outputs.read())
  const act = (action: 'resolve' | 'reject' | 'interrupt' | 'step' | 'breakNode', i = 0) =>
    body.evaluate((_, { action, i }) => (window as any).outputs[action](i), { action, i })
  const leave = () => body.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  return { button, read, act, errors, leave }
}

test('声音未就绪时节奏不计拍，换曲后的旧请求迟到不影响新一轮', async ({ page }) => {
  const { button, read, act, errors } = await audioPage(page)
  await button('tabRhythm').click()
  await button('btnRhythmDemo').click()
  expect(await read()).toMatchObject({ played: 0, requests: 0, running: false, demo: false, misses: 0 })
  await button('btnRhythmHit').tap()
  expect(await read()).toMatchObject({ played: 0, states: ['suspended'] })
  await button('chartSelect').selectOption('waltz')
  await button('btnRhythmStart').click()
  expect(await read()).toMatchObject({ states: ['closed', 'suspended'] })
  await act('resolve', 1)
  await act('reject', 0)
  await expect(button('btnRhythmStart')).toHaveText('重新开始')
  expect(await read()).toMatchObject({ running: true, played: 1, demo: false })
  await act('interrupt')
  await expect(button('rhythmJudge')).toContainText('中断')
  expect(await read()).toMatchObject({ running: false, states: ['closed','closed'], result: null, misses: 0 })
  expect(await page.evaluate(() => localStorage.getItem('solfege_records_v1'))).toBeNull()
  expect(errors).toEqual([])
})

test('重置、切到别的练习和离开时取消声音启动，迟到的播放许可不出声', async ({ page }) => {
  const { button, read, act, leave, errors } = await audioPage(page)
  await button('tabRhythm').click()
  await button('btnRhythmStart').click()
  await button('btnRhythmReset').click()
  await act('resolve', 0)
  await button('btnRhythmDemo').click()
  await button('tabPractice').click()
  await act('resolve', 1)
  await button('btnRefAll').click()
  await leave()
  await act('resolve', 2)
  expect(await read()).toMatchObject({ played: 0, requests: 0, states: ['closed','closed','closed'], running: false, tones: false })
  await expect(button('btnRefAll')).toHaveText('▶ 听整条')
  expect(errors).toEqual([])
})

test('试听被拒、恢复后又中断，都还原按钮并可以再次试听', async ({ page }) => {
  const { button, read, act, errors } = await audioPage(page)
  await button('btnRefAll').click()
  expect((await read()).played).toBe(0)
  await act('reject')
  await expect(button('status')).toContainText('声音')
  await expect(button('btnRefAll')).toHaveText('▶ 听整条')
  await button('btnRefAll').click()
  await act('resolve', 1)
  await expect(button('btnRefAll')).toHaveText('停止试听')
  expect((await read()).played).toBeGreaterThan(0)
  await act('interrupt')
  await expect(button('status')).toContainText('中断')
  await expect(button('btnRefAll')).toHaveText('▶ 听整条')
  expect(await read()).toMatchObject({ requests: 0, tones: false, states: ['closed','closed'] })
  expect(errors).toEqual([])
})

test('没有播放设备时标准音、目标音、整条和敲鼓均给出提示，不申请麦克风', async ({ page }) => {
  const { button, errors, read } = await audioPage(page, 'unsupported')
  for (const id of ['btnStdTone', 'btnRef', 'btnRefAll']) {
    await button(id).click()
    await expect(button('status')).toContainText('声音')
    expect(errors).toEqual([])
  }
  await button('tabRhythm').click()
  await button('btnRhythmHit').tap()
  await expect(button('rhythmJudge')).toHaveText('音频未开启')
  await button('btnRhythmStart').click()
  expect(await read()).toMatchObject({ requests: 0, running: false, result: null })
  expect(errors).toEqual([])
})

test('声音设备无响应会主动结束等待，重试成功后关页停止且不计分', async ({ page }) => {
  const { button, errors, read, leave, act } = await audioPage(page)
  await button('tabRhythm').click()
  await button('btnRhythmStart').click()
  await expect(button('rhythmJudge')).toHaveText('音频未开启', { timeout: 8000 })
  await button('btnRhythmStart').click()
  await act('resolve', 1)
  await expect(button('btnRhythmStart')).toHaveText('重新开始')
  await leave()
  await expect(button('btnRhythmStart')).toHaveText('开始练习')
  expect(await read()).toMatchObject({ running: false, result: null, states: ['closed','closed'] })
  expect(errors).toEqual([])
})

test('零点的时钟不能启动节奏或试听，离开后迟到的时钟不会出声', async ({ page }) => {
  const { button, errors, read, leave, act } = await audioPage(page, 'frozen')
  await button('btnRefAll').click()
  expect(await read()).toMatchObject({ played: 0, tones: false, requests: 0 })
  await button('btnRefAll').click()
  await act('step')
  await button('tabRhythm').click()
  await button('btnRhythmStart').click()
  await expect(button('rhythmJudge')).toHaveText('开启声音')
  expect(await read()).toMatchObject({ running: false, played: 0 })
  await act('step', 1)
  await expect(button('btnRhythmStart')).toHaveText('重新开始')
  expect(await read()).toMatchObject({ played: 1, running: true, misses: 0 })
  await leave()
  expect(await read()).toMatchObject({ states: ['closed', 'closed'], running: false, result: null })
  expect(errors).toEqual([])
})

test('发声节点在试听时、第一拍或后续节拍抛错，停止调度并能重新开始', async ({ page }) => {
  const { button, errors, read, act } = await audioPage(page, 'running')
  await act('breakNode')
  await button('btnRefAll').click()
  await expect(button('btnRefAll')).toHaveText('▶ 听整条')
  await expect(button('status')).toContainText('声音')
  await button('tabRhythm').click()
  await act('breakNode')
  await button('btnRhythmStart').click()
  expect(await read()).toMatchObject({ states: ['closed', 'closed'], running: false, result: null })
  await button('btnRhythmStart').click()
  expect(await read()).toMatchObject({ played: 1, running: true })
  await act('breakNode')
  await act('step', 2)
  await expect(button('rhythmJudge')).toContainText('中断')
  expect(await read()).toMatchObject({ states: ['closed','closed','closed'], running: false, result: null, misses: 0 })
  await button('btnRhythmStart').click()
  await expect(button('btnRhythmStart')).toHaveText('重新开始')
  expect(await read()).toMatchObject({ played: 2, requests: 0, running: true })
  expect(errors).toEqual([])
})

test('预备拍进行中时钟停住，退出当前节奏且不生成成绩', async ({ page }) => {
  const { button, read, errors } = await audioPage(page, 'running')
  await button('tabRhythm').click()
  await button('btnRhythmStart').click()
  await expect(button('btnRhythmStart')).toHaveText('重新开始')
  await expect(button('rhythmJudge')).toContainText('中断', { timeout: 7500 })
  expect(await read()).toMatchObject({ played: 1, states: ['closed'], running: false, result: null, misses: 0 })
  expect(await page.evaluate(() => localStorage.getItem('solfege_records_v1'))).toBeNull()
  expect(errors).toEqual([])
})
