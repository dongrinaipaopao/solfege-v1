#!/usr/bin/env node
/** 在断网状态下比对校对稿与 npm test 刚编译的题库。不会给任何条目标记教师结论。 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

await import('../../tests/app/support/register.mjs')
const { parseCsv } = await import('../../tests/app/.build/apps/web/src/theory/import.js')
const { THEORY_LEVELS: levels } = await import('../../tests/app/.build/apps/web/src/theory/levels.js')
const { lessonPair } = await import('../../tests/app/.build/apps/web/src/listen/examples.js')
const url = pathToFileURL(resolve(process.argv[2] || resolve(import.meta.dirname, '../../../release/乐理闯关-内容复核.html'))).href
const note = '=A1,"谱例"要核对\n第二行'
const ids = levels.flatMap(l => ['audio', 'concept', ...l.questions.map(q => q.id)].map(id => l.id + '/' + id))

async function checkContent(page) {
  const views = await page.evaluate(async () => {
    const results = []
    const get = s => document.querySelector(s)
    const all = s => Array.from(document.querySelectorAll(s))
    const read = s => get(s)?.textContent ?? ''
    const next = () => new Promise(resolve => requestAnimationFrame(resolve))
    for (const chapter of Array.from(get('.picker select').options, o => o.value)) {
      const choose = (sel, value) => {
        sel.value = value
        sel.dispatchEvent(new Event('change', { bubbles: true }))
      }
      choose(get('.picker select'), chapter)
      await next()
      const select = get('.small-choose select')
      for (const option of Array.from(select.options)) {
        if (select.offsetWidth) choose(select, option.value)
        else all('.library nav button')[option.index].click()
        await next()
        for (const button of all('.parts button')) {
          button.click()
          await next()
          const img = get('.manuscript img')
          if (img) await img.decode()
          if (document.documentElement.scrollWidth > innerWidth) throw Error('横向溢出 ' + read('.line-id'))
          results.push({
            title: read('#entry-title'), location: read('.line-id'),
            prompt: read('.lead') || read('.listen-cue'),
            clips: all('.listen-options button span').map(b => b.textContent),
            options: all('.options li').map(li => li.childNodes[1]?.textContent),
            answer: all('.options li').findIndex(li => li.dataset.answer === 'true'),
            explanation: read('.options + h4 + p'), image: img?.src,
          })
        }
      }
    }
    return results
  })
  assert.equal(views.length, ids.length)
  let i = 0
  const scores = new Set()
  for (const level of levels) {
    const pair = lessonPair(level.id)
    const audio = views[i++]
    assert.equal(audio.title, level.title)
    assert.equal(audio.prompt, pair.cue)
    assert.deepEqual(audio.clips, pair.clips.map(c => c.title))
    for (const content of [level.concept, ...level.questions]) {
      const view = views[i++]
      assert.equal(view.title, level.title)
      assert.equal(view.prompt, content.definition ?? content.prompt, view.location)
      if (content.options) {
        assert.deepEqual(view.options, content.options, view.location)
        assert.equal(view.answer, content.answer, view.location)
        assert.equal(view.explanation, content.explanation, view.location)
      }
      if (content.image) {
        scores.add(content.image)
        const svg = await readFile(resolve(import.meta.dirname, '../../apps/web/public/theory', content.image))
        assert.equal(view.image === 'data:image/svg+xml;base64,' + svg.toString('base64'), true, view.location)
      } else assert.ok(!view.image)
    }
  }
  assert.equal(scores.size, 12)
  return scores.size
}

async function check(engine, width, height) {
  const browser = await engine.launch()
  try {
    const ctx = await browser.newContext({ offline: true, acceptDownloads: true, viewport: { width, height },
      hasTouch: width < 500, isMobile: width < 500, locale: 'zh-CN' })
    const page = await ctx.newPage()
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 100)) })
    page.on('request', r => { if (r.url() !== url && !/^(blob:|data:)/.test(r.url())) errors.push(r.url().slice(0, 80)) })
    await page.addInitScript(() => {
      window.storageTouches = []
      for (const key of ['localStorage', 'sessionStorage', 'indexedDB']) {
        Object.defineProperty(window, key, { get() {
          window.storageTouches.push(key)
          throw Error('禁止读写存档')
        } })
      }
    })
    const noStorage = async () => assert.deepEqual(await page.evaluate(() => window.storageTouches), [])
    const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
    const area = page.getByRole('textbox', { name: '批注' })
    const item = () => page.locator('.line-id').textContent()
    const download = async name => {
      const event = page.waitForEvent('download')
      await button(name).click()
      const file = await event
      return readFile(await file.path())
    }
    const open = data => page.locator('input[type=file]:not([multiple])').setInputFiles({
      name: '复核.json', mimeType: 'application/json',
      buffer: Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data)),
    })
    const axe = async () => {
      const a = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      assert.deepEqual(a.violations.map(v => [v.id, v.nodes.map(n => n.target)]), [])
    }
    await page.goto(url)
    await button('待核 ' + ids.length).waitFor()
    await axe()
    // 重点导航覆盖 12 张概念卡、9 道题。此处的结论只存在离线测试上下文，刷新后必须消失。
    const priorityIds = new Set(["theory-ledger-01/concept","theory-ornament-01/concept","theory-dotted-01/concept","theory-tuplet-01/concept","theory-anacrusis-01/concept","theory-natural-interval-01/concept","theory-secondary-chord-01/concept","theory-nonchord-tone-01/concept","theory-harmonic-minor-01/concept","theory-church-mode-01/concept","theory-pentatonic-modulation-01/concept","theory-tonal-analysis-01/concept","theory-ornament-01/q5","theory-tuplet-01/q3","theory-natural-interval-01/q5","theory-secondary-chord-01/q2","theory-nonchord-tone-01/q3","theory-harmonic-minor-01/q4","theory-church-mode-01/q1","theory-pentatonic-modulation-01/q3","theory-tonal-analysis-01/q5"])
    const visited = new Set()
    for (let n = 21; n > 0; n--) {
      await button(`重点待核 ${n} / 21`).click()
      await page.locator('.priority-badge').waitFor()
      const key = await page.locator('.line-id').getAttribute('data-item-key')
      assert.equal(priorityIds.has(key), true)
      assert.equal(visited.has(key), false)
      visited.add(key)
      await button('无异议').click()
    }
    assert.deepEqual(visited, priorityIds)
    assert.ok(await button('重点待核 0 / 21').isDisabled())
    await button('待核 259').waitFor()
    await page.reload()
    await button('重点待核 21 / 21').waitFor()
    await button('待核 280').waitFor()
    await button('慢放 0.75×').click()
    await button('连听 A / B').click()
    await page.waitForFunction(() => document.querySelector('.listen-panel [role=status]')?.textContent === '正在播放示范')
    await button('停止').click()
    assert.ok(await button('停止').isDisabled())
    await page.locator('.picker select').first().selectOption('D')
    assert.match(await item(), /D-01.*声音示范/)
    await button('建议修改').click()
    await area.fill(note)
    await button('下一关同类').click()
    assert.match(await item(), /D-02.*声音示范/)
    await button('需讨论 1').click()
    assert.equal(await area.inputValue(), note)
    await button('下一项').click()
    assert.match(await item(), /D-01.*概念卡/)
    await button('无异议').click()
    await button('下一项').click()
    assert.match(await item(), /D-01.*第 1 题/)
    await page.locator('.manuscript img').waitFor()
    await axe()
    await area.fill('仅写意见，尚未核实')
    await button('待核 ' + (ids.length - 2)).waitFor()
    if (width < 740) await button('回到目录与保存').click()
    const csv = await download('导出 CSV')
    assert.equal(csv.toString('hex', 0, 3), 'efbbbf')
    const [header, ...rows] = parseCsv(csv.toString())
    assert.equal(header.length, 9)
    assert.ok(rows.every(r => r.length === 9))
    assert.deepEqual(rows.map(r => r[4]), ids)
    assert.equal(new Set(ids).size, ids.length)
    const d = rows.filter(r => r[1] === 'D-01')
    assert.deepEqual(d[0].slice(-2), ['建议修改', "'" + note])
    assert.deepEqual(d[1].slice(-2), ['无异议', ''])
    assert.deepEqual(d[2].slice(-2), ['待核', '仅写意见，尚未核实'])
    assert.match(await page.locator('.memory').textContent(), /待保存/)
    // 模拟浏览器吞掉发起下载的 click：未保存保护不可因生成链接而消失。
    const guarded = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
    assert.equal(await guarded(), true)
    await page.evaluate(() => {
      window.savedAnchorClick = HTMLAnchorElement.prototype.click
      HTMLAnchorElement.prototype.click = function () {}
    })
    await button('保存 JSON').click()
    await button('确认下载完成').waitFor()
    assert.match(await page.locator('.memory').textContent(), /待确认下载/)
    assert.equal(await guarded(), true)
    await axe()
    await area.fill('下载后又编辑')
    await button('确认下载完成').waitFor({ state: 'hidden' })
    assert.equal(await guarded(), true)
    await area.fill('仅写意见，尚未核实')
    await page.evaluate(() => { HTMLAnchorElement.prototype.click = window.savedAnchorClick })
    const json = await download('保存 JSON')
    await button('确认下载完成').waitFor()
    assert.equal(await guarded(), true)
    await button('确认下载完成').click()
    assert.equal(await guarded(), false)
    const saved = JSON.parse(json.toString())
    assert.equal(saved.notes[d[0][4]].text, note)
    assert.equal(saved.current, d[2][4])
    assert.equal(saved.revision, d[0][0])
    await noStorage()
    await page.reload()
    await button('待核 ' + ids.length).waitFor()
    await area.fill('保留现场')
    for (const [bad, msg] of [
      [Buffer.from('{'), /有效的 JSON/],
      [{ ...saved, revision: 'older' }, /版本不同/],
      [{ ...saved, notes: { null: { status: '待核', text: '' } } }, /无法识别/],
      [{ ...saved, notes: { [saved.current]: { status: '存疑', text: '一'.repeat(801) } } }, /无法识别/],
      [Buffer.alloc(2097153), /超过 2 MB/],
    ]) {
      await open(bad)
      await page.locator('.feedback').filter({ hasText: msg }).waitFor()
      assert.equal(await area.inputValue(), '保留现场')
      assert.ok(await page.locator('.import-notes').isHidden())
    }
    await open(json)
    await button('取消').click()
    assert.equal(await area.inputValue(), '保留现场')
    await open(json)
    await button('确认载入').click()
    assert.equal(await area.inputValue(), '仅写意见，尚未核实')
    await button('需讨论 1').click()
    assert.equal(await area.inputValue(), note)
    assert.deepEqual(await download('导出 CSV'), csv)
    // 多人对照与个人载入互相隔离，不能用后一份覆盖前一份或自动覆盖编辑中的意见。
    await area.fill('只在本页，不参加汇总')
    await button('多人意见汇总').click()
    const compare = page.locator('.comparison')
    const add = (...items) => compare.locator('input[multiple]').setInputFiles(items.map((item, i) => ({
      name: '测试稿_' + i + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(item)),
    })))
    await add(saved, { ...saved, revision: 'other' })
    await compare.getByText(/本批未添加/).waitFor()
    assert.equal(await compare.locator('li').count(), 0)
    const second = { ...saved, notes: {
      [d[0][4]]: { status: '无异议', text: '请保留原样' },
      [d[2][4]]: { status: '存疑', text: '＠提示' },
    } }
    await add(saved, second)
    await compare.getByText(/已标记 3 \/ 280 项.*结论不同 1 项/).waitFor()
    await compare.locator('summary').first().click()
    await axe()
    assert.ok(await compare.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    const combined = (await download('下载对照表')).toString()
    assert.ok(!combined.includes('测试稿_') && !combined.includes('只在本页'))
    const joint = parseCsv(combined)
    assert.equal(joint.length, ids.length + 1)
    assert.ok(joint.every(r => r.length === 12))
    const match = joint.filter(r => r[1] === 'D-01')
    assert.deepEqual(match[0].slice(7), ['结论不同', '建议修改', "'" + note, '无异议', '请保留原样'])
    assert.deepEqual(match[2].slice(7), ['需讨论', '待核', '仅写意见，尚未核实', '存疑', "'＠提示"])
    await button('查看原项').click()
    assert.equal(await area.inputValue(), '只在本页，不参加汇总')
    await button(/多人意见汇总/).click()
    await button('移除稿件 1').click()
    assert.ok(await button('下载对照表').isDisabled())
    await button('关闭汇总').click()
    await area.fill(note)
    await download('保存 JSON')
    await button('确认下载完成').click()
    const scores = await checkContent(page)
    await noStorage()
    assert.deepEqual(errors, [])
    console.log('✓', engine.name(), width + 'px', ids.length, '项逐项对照、', scores, '张谱例、声音、三处 axe、CSV 与 JSON 往返、多人意见对照、拒绝坏文件、存储隔离')
  } finally { await browser.close() }
}

for (const args of [[chromium, 1366, 768], [webkit, 320, 700]]) await check(...args)
