import { expect, test, type Page } from '@playwright/test'

async function openEar(page: Page) {
  await page.goto('/ear')
  const frame = page.frameLocator('iframe')
  await expect(frame.locator('#chartSelect option')).toHaveCount(12)
  return frame
}

for (const [width,height] of [[320,700],[1366,768]]) {
  test(`节奏 ${width}px 同屏操作、谱面跟随、切歌停止`, async ({ page }) => {
    await page.setViewportSize({width,height})
    const frame = await openEar(page)
    await frame.locator('#tabRhythm').click()
    for (const id of ['vrvRhythm','rhythmCanvas','btnRhythmHit','btnRhythmStart']) {
      await expect(frame.locator('#'+id)).toBeInViewport({ratio:1})
    }
    await expect(frame.locator('#vrvRhythmScore .current')).toHaveCount(1)
    await expect.poll(() => frame.locator('#vrvRhythm').evaluate(wrap => {
      const rect = (selector:string) => wrap.querySelector(selector)!.getBoundingClientRect()
      const ring = rect('#vrvRhythmRing')
      const head = rect('.current .notehead')
      return Math.abs(ring.x+ring.width/2-head.x-head.width/2)
    })).toBeLessThan(2)
    await frame.locator('#btnRhythmDemo').click()
    await expect(frame.locator('#btnRhythmDemo')).toHaveText('停止示范')
    if (width < 900) await frame.locator('#chartSelect').selectOption('waltz')
    else await frame.locator('[data-id=waltz]').click()
    await expect(frame.locator('#chartMeta')).toContainText('3/4')
    await expect(frame.locator('#pulseDots i')).toHaveCount(3)
    await expect(frame.locator('#btnRhythmDemo')).toHaveText('播放示范')
    await expect(frame.locator('#rhythmScore')).toHaveText('0')
    expect(await frame.locator('body').evaluate(el => el.scrollWidth-innerWidth)).toBe(0)
    expect(await page.evaluate(()=>localStorage.getItem('solfege_records_v1'))).toBeNull()
  })
}

test('视唱试听不申请麦克风，切页停止，触摸鼓面和轨道可试音',async ({page}) => {
  const frame = await openEar(page)
  const cursor = frame.locator('#vrvPracticeRing')
  const aligned = () => expect.poll(() => cursor.evaluate(ring => {
    const head = document.querySelector('#vrvPracticeScore .current .notehead')?.getBoundingClientRect()
    if (!head) return Infinity
    const box = ring.getBoundingClientRect()
    return Math.hypot(box.x + box.width / 2 - head.x - head.width / 2, box.y + box.height / 2 - head.y - head.height / 2)
  })).toBeLessThan(1)
  await aligned()
  await expect(frame.locator('#liveCard .meter')).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 844, height: 390 })
  await aligned()
  await page.setViewportSize({ width: 390, height: 844 })
  await aligned()
  const picker = frame.getByRole('button', { name: /选择练习曲目/ })
  await expect(picker).toHaveAttribute('aria-expanded', 'false')
  await expect(frame.locator('#btnRefAll')).toBeInViewport({ ratio: 1 })
  await picker.click()
  await expect(frame.locator('#melodySel')).toBeVisible()
  const category = frame.getByRole('button', { name: '音程', exact: true })
  await category.press('Enter')
  await expect(category).toBeFocused()
  await expect(category).toHaveAttribute('aria-pressed', 'true')
  const next = frame.locator('#melodySel .melChip').nth(1)
  const name = await next.innerText()
  await next.click()
  await expect(picker).toContainText(name)
  await expect(frame.locator('#melodySel')).toBeHidden()
  await expect(picker).toBeFocused()
  await frame.locator('#btnRefAll').click()
  await expect(frame.locator('#btnRefAll')).toHaveText('停止试听')
  await expect(frame.locator('#noteStrip .listening')).toHaveCount(1)
  await aligned()
  await frame.locator('#tabRhythm').click()
  await expect(frame.locator('#btnRefAll')).toHaveText('▶ 听整条')
  await frame.locator('#btnRhythmHit').tap()
  await expect(frame.locator('#rhythmJudge')).toHaveText('试音')
  await frame.locator('#btnRhythmReset').click()
  await frame.locator('#rhythmCanvas').tap()
  await expect(frame.locator('#rhythmJudge')).toHaveText('试音')
  await expect(frame.locator('#btnRhythmHit')).not.toHaveClass(/pressed/)
  await expect(frame.locator('#rhythmScore')).toHaveText('0')

  // Jump directly to the last note of a multi-system song, then back to the first.
  await frame.locator('#tabPractice').click()
  await picker.click()
  await frame.getByRole('button', { name: '旋律', exact: true }).click()
  await frame.locator('.melChip[data-id="song-mel-rain"]').click()
  for (const index of [-1, 0]) {
    const inView = await frame.locator('#vrvPracticeScore').evaluate(async (score, index) => {
      const notes = score.querySelectorAll('.note')
      const idx = index === -1 ? notes.length - 1 : index
      const engine = (window as Window & { SolfegeScoreEngine?: { highlight(mode: string, note: number): void } }).SolfegeScoreEngine
      engine!.highlight('practice', idx)
      await Promise.resolve()
      const inside = (item: Element, container: Element) => {
        const a = item.getBoundingClientRect(), b = container.getBoundingClientRect()
        return a.top >= b.top - 1 && a.bottom <= b.bottom + 1
      }
      const strip = document.getElementById('noteStrip')!
      return notes.length > 50 && inside(notes[idx].querySelector('.notehead')!, score.parentElement!)
        && inside(strip.children[idx], strip)
    }, index)
    expect(inView).toBe(true)
    await aligned()
  }
})

test('跟谱敲过滤连发、长按提前松手不得分、结算仅存一次', async ({page}) => {
  const frame = await openEar(page)
  await frame.locator('#tabRhythm').click()
  await frame.locator('#rhythmMode').selectOption('score')
  await frame.locator('#btnRhythmStart').click()
  // Dispatch real DOM input on animation frames to avoid host round-trip jitter.
  await frame.locator('#btnRhythmHit').evaluate(async pad => {
    const state = (window as any).SolfegeRhythmGame.debug.state
    const key = (type:string,code:string,repeat=false) =>
      pad.dispatchEvent(new KeyboardEvent(type,{bubbles:true,cancelable:true,code,repeat}))
    const at = (beat:number) => new Promise<void>(resolve => {
      const check = () => state.beat >= beat ? resolve() : requestAnimationFrame(check)
      check()
    })
    await at(0)
    key('keydown','Space')
    await at(1)
    key('keydown','Space',true)
    key('keyup','Space')
    if (state.score !== 100) throw new Error('空格连发重复计分')
    await at(1.5)
    key('keydown','KeyJ')
    key('keyup','KeyJ')
    await at(6)
    key('keydown','KeyF')
    if (!state.holding) throw new Error('未进入长按')
    key('keyup','KeyF')
  })
  await expect(frame.locator('#rhythmJudge')).toHaveText('长按中断')
  await expect(frame.locator('#rhythmCombo')).toHaveText('0')
  await expect(frame.locator('#rhythmResultScore')).toHaveText('200')
  await expect(frame.locator('#rhythmMiss')).toHaveText('6')
  await frame.locator('#retrySong').click()
  await frame.locator('#tabHistory').click()
  await expect(frame.locator('.histItem')).toHaveCount(1)
  expect(await page.evaluate(() => localStorage.getItem('rhythm_best_v2_score_warmup'))).toBe('200')
})

test('打拍子每拍一下，跟谱敲按 MusicXML 起音，12 首时值与 BPM 一致', async ({page}) => {
  const frame = await openEar(page)
  const checks = await frame.locator('#tabRhythm').evaluate(() => {
    const { SolfegeRhythm, ScoreXML, rhythmTiming } = window as any
    return SolfegeRhythm.CHARTS.map((chart:any) => {
      const xml = new DOMParser().parseFromString(ScoreXML['chart:'+chart.id],'application/xml')
      const divisions = Number(xml.querySelector('divisions')!.textContent)
      const onsets:number[] = []
      const longNotes:number[][] = []
      let beat = 0
      for (const note of xml.querySelectorAll('note')) {
        const duration = Number(note.querySelector('duration')!.textContent)/divisions
        if (!note.querySelector('rest')) {
          onsets.push(beat)
          if (duration > 1) longNotes.push([beat,duration])
        }
        beat += duration
      }
      const pulse = rhythmTiming.plan(chart,'pulse')
      const score = rhythmTiming.plan(chart,'score')
      const ranges = (notes:any[]) => notes.map(n => [n.beat,n.duration])
      // Both modes display the same score, only one asks for holds.
      return { id:chart.id, total:beat, onsets, bpm:Number(xml.querySelector('sound')!.getAttribute('tempo')),
        longNotes, pulseLines:ranges(pulse.spans), scoreLines:ranges(score.spans),
        pulseHolds:ranges(pulse.notes.filter((n:any)=>n.hold)), scoreHolds:ranges(score.notes.filter((n:any)=>n.hold)),
        meter:Number(xml.querySelector('beats')!.textContent), bar:chart.meter[0],
        step:pulse.interval, steady:pulse.notes.map((n:any)=>n.beat), written:score.notes.map((n:any)=>n.beat) }
    })
  })
  expect(checks).toHaveLength(12)
  for (const check of checks) {
    expect(check.bar,check.id).toBe(check.meter)
    expect(check.step,check.id).toBeCloseTo(60/check.bpm,8)
    expect(check.total % check.meter,check.id).toBe(0)
    expect(check.steady,check.id).toEqual(Array.from({length:check.total},(_,i)=>i))
    expect(check.written,check.id).toEqual(check.onsets)
    expect(check.pulseLines,check.id).toEqual(check.longNotes)
    expect(check.scoreLines,check.id).toEqual(check.longNotes)
    expect(check.pulseHolds,check.id).toEqual([])
    expect(check.scoreHolds,check.id).toEqual(check.longNotes)
  }
  const melodies = await frame.locator('#tabRhythm').evaluate(() => {
    const { SolfegeData, ScoreXML } = window as any
    const full = ['song-mel-breeze','song-mel-rain','song-mel-starry','song-mel-twinkle'].map(id => {
      const m = SolfegeData.MELODIES.find((x:any) => x.id === id)
      return { id, beats:SolfegeData.beatsOf(m).join(','), written:m.durations.join(',') }
    })
    const rhythm = ['rhythm-eighth','rhythm-dotted','rhythm-sync'].map(id => {
      const m = SolfegeData.MELODIES.find((x:any) => x.id === id)
      const xml = new DOMParser().parseFromString(ScoreXML['melody:'+id],'application/xml')
      const div = Number(xml.querySelector('divisions')!.textContent)
      const onsets = Array.from(xml.querySelectorAll('note'))
        .filter(n => !n.querySelector('rest'))
        .map(n => Number(n.querySelector('duration')!.textContent)/div)
      return { id, beats:SolfegeData.beatsOf(m).join(','), onsets:onsets.join(',') }
    })
    return { full, rhythm }
  })
  for (const m of melodies.full) expect(m.beats,m.id).toBe(m.written)
  for (const m of melodies.rhythm) expect(m.onsets,m.id).toBe(m.beats)
})

test('谱下延长线标出二分和附点，按满一拍半再接八分音符', async ({page}) => {
  const frame = await openEar(page)
  await frame.locator('#tabRhythm').click()
  const bars = frame.locator('#scoreLengths .scoreLength')
  await expect(bars).toHaveText(['2 拍'])
  await frame.locator('#chartSelect').selectOption('dotted')
  await expect(bars).toHaveText(Array(4).fill('1.5 拍'))
  await expect(bars.first()).toHaveClass(/dotted/)
  await expect(bars.first()).toBeInViewport({ ratio: 1 })
  await frame.locator('#rhythmMode').selectOption('score')
  // 80 BPM: a beat is 750 ms. The dotted quarter ends at 1125 ms.
  const result = await frame.locator('#btnRhythmHit').evaluate(async pad => {
    const w = window as any
    let clock = .02 // 设备时钟已启动，拍点仍由预备拍给出。
    let countIn = 0
    w.AudioContext = class {
      state = 'running'
      get currentTime() { return clock }
      createGain() { return {connect(){}, disconnect(){}, gain:{setTargetAtTime(){}}} }
    }
    w.createRhythmKit = () => ({tick(t:number,kind:string){ if (kind==='countStrong') countIn=t },hit(){},lead(){}})
    const key = (type:string,ms:number) => {
      clock = countIn + 3 + ms/1000
      const event = new KeyboardEvent(type,{bubbles:true,code:'KeyF'})
      Object.defineProperty(event,'timeStamp',{value:0})
      pad.dispatchEvent(event)
    }
    const state = w.SolfegeRhythmGame.debug.state
    document.getElementById('btnRhythmStart')!.click()
    key('keydown',0)
    clock = countIn + 3 + .5625
    await new Promise(requestAnimationFrame)
    const progress = document.querySelector<HTMLElement>('.scoreLength')!.style.getPropertyValue('--elapsed')
    const interim = [state.score, state.holding?.duration, Number(progress)]
    key('keyup',1125)
    key('keydown',1125)
    key('keyup',1150)
    key('keydown',1500)
    key('keyup',2250)
    return {interim, score:state.score, broken:state.broken, ...state.counts}
  })
  expect(result.interim).toEqual([0,1.5,.5])
  expect(result).toMatchObject({score:200,perfect:2,miss:1,extra:0,broken:1})
})

test('100 BPM 独立时钟每 600 ms 敲一次满分，抢拍、拖拍和补敲不能刷分', async ({page}) => {
  const frame = await openEar(page)
  await frame.locator('#tabRhythm').click()
  await frame.locator('#rhythmMode').selectOption('pulse')
  const result = await frame.locator('#btnRhythmHit').evaluate(pad => {
    // Drive the audio clock directly, never read the game's current beat or target list.
    const w = window as any
    const ticks:number[] = []
    let clock = .02 // 设备时钟已启动，拍点仍由预备拍给出。
    w.AudioContext = class {
      state = 'running'
      get currentTime() { return clock }
      createGain() { return {connect(){}, disconnect(){}, gain:{setTargetAtTime(){}}} }
    }
    const hits:number[][] = []
    w.createRhythmKit = () => ({ tick(t:number){ ticks.push(t) }, hit(t:number){ hits.push([t,clock]) }, lead(){} })
    const state = w.SolfegeRhythmGame.debug.state
    function round(offsets:number[], extra=false) {
      document.getElementById('btnRhythmStart')!.click()
      const start = ticks.at(-1)! + 4*.6
      function strike(time:number) {
        clock = time
        for (const type of ['keydown','keyup']) {
          const event = new KeyboardEvent(type,{bubbles:true,code:'Space'})
          Object.defineProperty(event,'timeStamp',{value:0})
          pad.dispatchEvent(event)
        }
      }
      hits.length = 0
      offsets.forEach((delay,i) => {
        strike(start + i*.6 + delay/1000)
        if (extra && i===1) strike(start+.9)
      })
      // How far each feedback sound lands from its beat.
      const feedback = hits.map(([t]) => Math.round((t-start)*1000))
      return {score:state.score, ...state.counts, combo:state.combo, feedback}
    }
    return [
      round([0,0,0,0,0,0,0,0]),
      round([0,0,0,0,0,0,0,0],true),
      round([-35,35,-36,36,-70,70,-71,71]),
    ]
  })
  expect(result[0]).toMatchObject({score:800,perfect:8,good:0,miss:0,extra:0,combo:8})
  expect(result[1]).toMatchObject({score:750,perfect:8,good:0,miss:0,extra:1,combo:6})
  // Early hits sound on the beat; late ones sound when struck. The −71 ms tap is 多敲,
  // the +71 ms tap after the last beat is only 漏拍, never both.
  expect(result[2].feedback).toEqual([0,635,1200,1836,2400,3070,3529,4271])
  expect(result[2]).toMatchObject({score:350,perfect:2,good:4,miss:2,extra:1,combo:0})
})

test('默认跟谱敲按谱面起音和长音；打拍子只判每一拍但照原时值发声', async ({page}) => {
  const frame = await openEar(page)
  await frame.locator('#tabRhythm').click()
  await expect(frame.locator('#rhythmMode')).toHaveValue('score')
  const notes = await frame.locator('#btnRhythmHit').evaluate(() => {
    const state = (window as any).SolfegeRhythmGame.debug.state
    return state.notes.map((n:any) => [n.beat, n.duration, n.hold])
  })
  // 热身：八分音符各自起音，末尾二分音符按住两拍。
  expect(notes).toEqual([[0,1,false],[1,.5,false],[1.5,.5,false],[2,1,false],[3,1,false],[4,1,false],[5,1,false],[6,2,true]])
  await frame.locator('#rhythmMode').selectOption('pulse')
  const written = await frame.locator('#btnRhythmHit').evaluate(async () => {
    const w = window as any
    let clock = .02 // 设备时钟已启动，拍点仍由预备拍给出。
    let countIn = -1
    const leads:number[][] = []
    w.AudioContext = class {
      state = 'running'
      get currentTime() { return clock }
      createGain() { return {connect(){}, disconnect(){}, gain:{setTargetAtTime(){}}} }
    }
    w.createRhythmKit = () => ({
      tick(t:number,kind:string){ if (kind==='countStrong' && countIn<0) countIn=t },
      hit(){},
      lead(t:number,midi:number,seconds:number){ leads.push([t,midi,seconds]) },
    })
    document.getElementById('btnRhythmStart')!.click()
    // Step the audio clock and let the 40 ms scheduler run at each step.
    for (let i = 0; i < 80; i++) {
      clock += .1
      await new Promise(r => setTimeout(r,45))
    }
    const start = countIn + 4*.6
    return leads.map(([t,midi,seconds]) => [Math.round((t-start)/.6*100)/100, midi, Math.round(seconds/.6*100)/100])
  })
  // [beat, midi, beats]: two eighths on beat 2 and a half note at the end, exactly as written.
  expect(written).toEqual([[0,71,1],[1,71,.5],[1.5,71,.5],[2,71,1],[3,71,1],[4,71,1],[5,71,1],[6,71,2]])
})

test('长按中途再按一键不会提前收尾', async ({page}) => {
  const frame = await openEar(page)
  await frame.locator('#tabRhythm').click()
  await frame.locator('#rhythmMode').selectOption('score')
  const result = await frame.locator('#btnRhythmHit').evaluate(async pad => {
    const w = window as any
    let clock = .02 // 设备时钟已启动，拍点仍由预备拍给出。
    let countIn = 0
    w.AudioContext = class {
      state = 'running'
      get currentTime() { return clock }
      createGain() { return {connect(){}, disconnect(){}, gain:{setTargetAtTime(){}}} }
    }
    w.createRhythmKit = () => ({tick(t:number,kind:string){ if (kind==='countStrong') countIn=t },hit(){},lead(){}})
    const key = (type:string,code:string,beat:number) => {
      clock = countIn + 4*.6 + beat*.6
      const event = new KeyboardEvent(type,{bubbles:true,code})
      Object.defineProperty(event,'timeStamp',{value:0})
      pad.dispatchEvent(event)
    }
    const state = w.SolfegeRhythmGame.debug.state
    document.getElementById('btnRhythmStart')!.click()
    // Warmup ends with a half note on beat 6. Play beats 0..5 cleanly, then hold it.
    for (const beat of [0,1,1.5,2,3,4,5]) { key('keydown','Space',beat); key('keyup','Space',beat) }
    key('keydown','Space',6)
    key('keydown','KeyF',6.5)
    key('keyup','KeyF',6.6)
    const mid = !!state.holding
    key('keyup','Space',8)
    return {mid, broken:state.broken, ...state.counts}
  })
  expect(result.mid).toBe(true)
  expect(result).toMatchObject({broken:0,miss:0})
})

test('真实 Web Audio 离线渲染鼓声有起音、层次和衰减，且总线静音有效', async ({page}) => {
  const frame = await openEar(page)
  const peaks = await frame.locator('#tabRhythm').evaluate(async () => {
    const rate = 48000
    const ctx = new OfflineAudioContext(1,rate*2,rate)
    const bus = ctx.createGain()
    bus.connect(ctx.destination)
    const kit = (window as any).createRhythmKit(ctx,bus)
    kit.hit(0,'perfect')
    kit.hit(.5,'empty')
    kit.tick(1,'beat')
    bus.gain.setValueAtTime(0,1.45)
    kit.hit(1.5,'perfect')
    const audio = (await ctx.startRendering()).getChannelData(0)
    return [0,.4,.5,1,1.5].map(t=>Math.max(...audio.slice(t*rate,(t+.04)*rate).map(Math.abs)))
  })
  expect(peaks[0]).toBeGreaterThan(.3)
  expect(peaks[0]).toBeLessThan(.65)
  expect(peaks[1]).toBe(0)
  expect(peaks[2]).toBeGreaterThan(peaks[3])
  expect(peaks[2]).toBeLessThan(peaks[0])
  expect(peaks[3]).toBeGreaterThan(.05)
  expect(peaks[4]).toBe(0)
})
