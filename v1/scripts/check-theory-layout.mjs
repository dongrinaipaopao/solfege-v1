#!/usr/bin/env node
/**
 * 全 40 关乐理布局巡检。
 *
 * 用法：cd v1 && node scripts/check-theory-layout.mjs [url] [chromium|webkit] [--all]
 * 默认检查 http://127.0.0.1:5173 的 320×700、390×844、1366×768 三个视口。
 * 默认快速模式只检查概念页和首题反馈；加 --all 会逐关检查 A/B 示范、点选答完 5 题并检查结算页。
 *
 * 只读巡检：使用独立浏览器上下文，不启动服务器，不改动本机既有学习存档，
 * 每关主动清掉等级草稿；完整模式产生的进度只留在临时上下文里，随上下文关闭丢弃。
 */
import { chromium, webkit } from 'playwright'

const DEFAULT_URL = 'http://127.0.0.1:5173'
const DRAFT_KEY = 'solfege.theory.level.draft.v1'
const EXPECTED_LEVELS = 40
const QUESTIONS_PER_LEVEL = 5
const VIEWPORTS = [
  { width: 320, height: 700 },
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]
const NAV_TIMEOUT = 15_000
const ACTION_TIMEOUT = 5_000
const TOLERANCE = 1

class LayoutCheckError extends Error {
  constructor(url, reason) {
    super(`${url}：${reason}`)
    this.name = 'LayoutCheckError'
    this.url = url
    this.reason = reason
  }
}

function errorText(error) {
  if (error instanceof Error) return error.message.split('\n')[0].trim()
  return String(error)
}

function normalizeBaseUrl(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error(`网址格式不对：${value}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`只支持 http 或 https 网址：${value}`)
  }
  url.search = ''
  url.hash = ''
  return url.toString().replace(/\/+$/, '')
}

function selectBrowser(name) {
  if (name === 'chromium') return chromium
  if (name === 'webkit') return webkit
  throw new Error(`浏览器只支持 chromium 或 webkit，收到：${name}`)
}

async function waitVisible(locator, message) {
  try {
    await locator.waitFor({ state: 'visible', timeout: ACTION_TIMEOUT })
  } catch {
    throw new Error(message)
  }
}

function watchErrors(page) {
  let entries = []
  page.on('console', message => {
    if (message.type() !== 'error') return
    const location = message.location()
    entries.push({
      kind: 'console.error',
      text: message.text().replace(/\s+/g, ' ').trim(),
      url: location.url || page.url(),
    })
  })
  page.on('pageerror', error => {
    entries.push({
      kind: 'pageerror',
      text: error.message.replace(/\s+/g, ' ').trim(),
      url: page.url(),
    })
  })
  return {
    reset() {
      entries = []
    },
    take() {
      const current = entries
      entries = []
      return current
    },
  }
}

function formatErrors(entries) {
  const shown = entries.slice(0, 3).map(entry => `${entry.kind}：${entry.text}（${entry.url}）`)
  if (entries.length > shown.length) shown.push(`另有 ${entries.length - shown.length} 条`)
  return shown.join('；')
}

async function clearDraft(page) {
  await page.evaluate(key => {
    try {
      sessionStorage.removeItem(key)
    } catch {
      // 尚未落到站点或隐私模式下可能不可用，忽略清理失败。
    }
  }, DRAFT_KEY).catch(() => {})
}

async function contentWidth(page) {
  return page.evaluate(() => document.documentElement.clientWidth)
}

async function assertBoxInViewport(page, locator, stage, label) {
  const box = await locator.boundingBox()
  if (!box || box.width <= 0 || box.height <= 0) {
    throw new Error(`${stage}${label}没有可点击区域`)
  }
  const viewportWidth = await contentWidth(page)
  if (box.x < -TOLERANCE || box.x + box.width > viewportWidth + TOLERANCE) {
    throw new Error(
      `${stage}${label}水平溢出（左 ${Math.round(box.x)}px，右 ${Math.round(box.x + box.width)}px，视口宽 ${viewportWidth}px）`,
    )
  }
}

async function assertElementFits(locator, stage, label) {
  const info = await locator.evaluate(node => {
    const rect = node.getBoundingClientRect()
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      height: rect.height,
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
      rootWidth: document.documentElement.clientWidth,
    }
  })
  if (info.width <= 0 || info.height <= 0) {
    throw new Error(`${stage}${label}没有可见尺寸`)
  }
  if (info.left < -TOLERANCE || info.right > info.rootWidth + TOLERANCE) {
    throw new Error(
      `${stage}${label}超出视口水平范围（左 ${Math.round(info.left)}px，右 ${Math.round(info.right)}px，视口宽 ${info.rootWidth}px）`,
    )
  }
  if (info.scrollWidth > info.clientWidth + TOLERANCE) {
    throw new Error(
      `${stage}${label}内容横向溢出（内容宽 ${info.scrollWidth}px，容器宽 ${info.clientWidth}px）`,
    )
  }
}

async function assertOptionContentFits(option, stage, label) {
  const info = await option.evaluate(node => {
    const rect = node.getBoundingClientRect()
    const text = node.querySelector('span')
    const textRect = text ? text.getBoundingClientRect() : null
    return {
      left: rect.left,
      right: rect.right,
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
      textLeft: textRect ? textRect.left : null,
      textRight: textRect ? textRect.right : null,
      textScrollWidth: text ? text.scrollWidth : 0,
      textClientWidth: text ? text.clientWidth : 0,
    }
  })
  if (info.scrollWidth > info.clientWidth + TOLERANCE) {
    throw new Error(
      `${stage}${label}内容横向溢出（内容宽 ${info.scrollWidth}px，容器宽 ${info.clientWidth}px）`,
    )
  }
  if (info.textLeft !== null) {
    const textOverflow = info.textClientWidth > 0 &&
      info.textScrollWidth > info.textClientWidth + TOLERANCE
    const textOutside = info.textLeft < info.left - TOLERANCE ||
      info.textRight > info.right + TOLERANCE
    if (textOverflow || textOutside) {
      throw new Error(
        `${stage}${label}文字横向溢出（左 ${Math.round(info.textLeft)}px，右 ${Math.round(info.textRight)}px，按钮宽 ${Math.round(info.right - info.left)}px）`,
      )
    }
  }
}

async function assertControlUsable(page, locator, stage, label) {
  await assertBoxInViewport(page, locator, stage, label)
  const overflow = await locator.evaluate(node => ({
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
  }))
  if (overflow.scrollWidth > overflow.clientWidth + TOLERANCE) {
    throw new Error(
      `${stage}${label}内容横向溢出（内容宽 ${overflow.scrollWidth}px，容器宽 ${overflow.clientWidth}px）`,
    )
  }
}

async function decodeFigures(page, stage) {
  // 闯关页在题图载入前禁用选项。失败提示会移除 img，按图框计数避免漏检。
  const figures = page.getByRole('main').locator('figure')
  const count = await figures.count()
  for (let index = 0; index < count; index += 1) {
    const figure = figures.nth(index)
    if (await figure.getByRole('alert').count()) throw new Error(`${stage}谱例不可用`)
    const image = figure.locator('img')
    await waitVisible(image, `${stage}第 ${index + 1} 张图没有显示`)
    const src = await image.getAttribute('src')
    let info
    try {
      info = await image.evaluate(async node => {
        await node.decode()
        if (!node.complete || node.naturalWidth === 0) {
          throw new Error('图片没有可用尺寸')
        }
        const rect = node.getBoundingClientRect()
        const figure = node.closest('figure')
        const figureRect = figure ? figure.getBoundingClientRect() : null
        return {
          width: rect.width,
          height: rect.height,
          left: rect.left,
          right: rect.right,
          figureLeft: figureRect ? figureRect.left : null,
          figureRight: figureRect ? figureRect.right : null,
          rootWidth: document.documentElement.clientWidth,
        }
      })
    } catch (error) {
      throw new Error(`${stage}题图 ${src ?? ''} 解码失败：${errorText(error)}`)
    }
    if (info.width <= 0 || info.height <= 0) {
      throw new Error(`${stage}题图 ${src ?? ''} 没有可用尺寸`)
    }
    if (info.left < -TOLERANCE || info.right > info.rootWidth + TOLERANCE) {
      throw new Error(
        `${stage}题图 ${src ?? ''} 超出视口水平范围（左 ${Math.round(info.left)}px，右 ${Math.round(info.right)}px，视口宽 ${info.rootWidth}px）`,
      )
    }
    if (info.figureLeft !== null && (
      info.left < info.figureLeft - TOLERANCE || info.right > info.figureRight + TOLERANCE
    )) {
      throw new Error(
        `${stage}题图 ${src ?? ''} 横向溢出图框（图左 ${Math.round(info.left)}px，图右 ${Math.round(info.right)}px，图框左 ${Math.round(info.figureLeft)}px，图框右 ${Math.round(info.figureRight)}px）`,
      )
    }
  }
}

async function assertNoHorizontalScroll(page, stage) {
  const metrics = await page.evaluate(async () => {
    await document.fonts.ready
    const root = document.documentElement
    return {
      clientWidth: root.clientWidth,
      scrollWidth: Math.max(root.scrollWidth, document.body.scrollWidth),
    }
  })
  if (metrics.scrollWidth > metrics.clientWidth) {
    throw new Error(`${stage}出现横向滚动（内容宽 ${metrics.scrollWidth}px，视口宽 ${metrics.clientWidth}px）`)
  }
}

async function assertHomeReady(page, monitor) {
  await waitVisible(
    page.getByRole('heading', { name: '选一个知识点', exact: true }),
    '首页没有显示关卡列表',
  )
  await assertNoHorizontalScroll(page, '首页')
  const issues = monitor.take()
  if (issues.length > 0) {
    throw new Error(`首页控制台或页面报错：${formatErrors(issues)}`)
  }
}

async function discoverLevelPaths(browser, homeUrl) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  try {
    const page = await context.newPage()
    const monitor = watchErrors(page)
    try {
      await page.goto(homeUrl, { waitUntil: 'load', timeout: NAV_TIMEOUT })
    } catch (error) {
      throw new Error(`首页打不开：${errorText(error)}`)
    }
    await assertHomeReady(page, monitor)
    const paths = await page.locator('a[href]').evaluateAll(anchors =>
      anchors
        .map(anchor => new URL(anchor.href).pathname)
        .filter(path => /^\/theory\/theory-[^/]+$/.test(path)),
    )
    const unique = [...new Set(paths)]
    if (unique.length !== EXPECTED_LEVELS) {
      throw new Error(
        `首页读到 ${unique.length} 个不重复的内置关卡链接，应为 ${EXPECTED_LEVELS} 个（原始 ${paths.length} 条）`,
      )
    }
    return unique
  } catch (error) {
    if (error instanceof LayoutCheckError) throw error
    throw new LayoutCheckError(homeUrl, errorText(error))
  } finally {
    await context.close()
  }
}

async function waitForQuestion(page, number, message) {
  await waitVisible(page.getByText(`第 ${number} / ${QUESTIONS_PER_LEVEL} 题`, { exact: true }), message)
}

async function verifyOptions(page, number, { trialOptions }) {
  const questionLabel = `第 ${number} 题`
  const main = page.getByRole('main')
  const options = main.getByRole('button', { name: /^[A-D]/ })
  await waitVisible(options.first(), `${questionLabel}没有显示选项`)
  const optionCount = await options.count()
  if (optionCount !== 4) {
    throw new Error(`${questionLabel}应有 4 个选项，实际为 ${optionCount} 个`)
  }
  for (let index = 0; index < 4; index += 1) {
    const option = options.nth(index)
    if (!(await option.isVisible())) {
      throw new Error(`${questionLabel}第 ${index + 1} 个选项不可见`)
    }
    if (!(await option.isEnabled())) {
      throw new Error(`${questionLabel}第 ${index + 1} 个选项不可用`)
    }
    await assertBoxInViewport(page, option, questionLabel, `第 ${index + 1} 个选项`)
    await assertOptionContentFits(option, questionLabel, `第 ${index + 1} 个选项`)
    if (trialOptions) {
      try {
        await option.click({ trial: true, timeout: ACTION_TIMEOUT })
      } catch (error) {
        throw new Error(`第 ${index + 1} 个选项无法操作：${errorText(error)}`)
      }
    }
  }
  return options
}

async function checkQuestionLayout(page, number, stage, { trialOptions }) {
  const main = page.getByRole('main')
  const heading = main.getByRole('heading', { level: 1 })
  await waitVisible(heading, `${stage}没有显示题目`)
  await assertElementFits(heading, stage, '题目')

  await decodeFigures(page, stage)
  const options = await verifyOptions(page, number, { trialOptions })
  await assertNoHorizontalScroll(page, number === 1 ? '答题页' : stage)
  return options
}

async function answerFirstOption(page, options, number, { feedbackStage, waitMessage }) {
  try {
    await options.first().click({ timeout: ACTION_TIMEOUT })
  } catch (error) {
    const prefix = number === 1 ? '' : `${feedbackStage}：`
    throw new Error(`${prefix}选择第 1 个选项失败：${errorText(error)}`)
  }
  const feedback = page.getByRole('main').getByRole('status').filter({ hasText: /答对了|答错了/ })
  await waitVisible(feedback, waitMessage)

  // TheoryPage 里连击护盾触发时只会在 wrong 反馈追加保连击提示并保留连击，
  // data-outcome 仍然按所选答案标记为 right / wrong；不能用连击文本推断对错。
  const outcome = await feedback.getAttribute('data-outcome')
  if (outcome !== 'right' && outcome !== 'wrong') {
    throw new Error(`${feedbackStage}缺少对错状态`)
  }
  const feedbackText = (await feedback.innerText()).trim()
  if (!/答对了|答错了/.test(feedbackText)) {
    throw new Error(`${feedbackStage}内容不完整`)
  }
  await assertElementFits(feedback, feedbackStage, '反馈区')
  await assertNoHorizontalScroll(page, feedbackStage)
}

async function clickNextButton(page, number, isLast, feedbackStage) {
  const nextName = isLast ? '看结果' : '下一题'
  const next = page.getByRole('main').getByRole('button', { name: nextName, exact: true })
  const waitMessage = number === 1 && !isLast
    ? '首题反馈后没有显示“下一题”按钮'
    : `${feedbackStage}后没有显示“${nextName}”按钮`
  await waitVisible(next, waitMessage)
  if (!(await next.isEnabled())) throw new Error(`“${nextName}”按钮不可用`)
  await assertControlUsable(page, next, feedbackStage, `“${nextName}”按钮`)
  try {
    await next.click({ timeout: ACTION_TIMEOUT })
  } catch (error) {
    throw new Error(`点击“${nextName}”失败：${errorText(error)}`)
  }
}

async function inspectFastQuestion(page, returnHome) {
  await waitForQuestion(page, 1, '开始后没有进入第 1 题')
  const options = await checkQuestionLayout(page, 1, '首题', { trialOptions: true })
  await answerFirstOption(page, options, 1, {
    feedbackStage: '首题反馈',
    waitMessage: '选择答案后没有显示首题反馈',
  })
  await clickNextButton(page, 1, false, '首题反馈')
  await waitForQuestion(page, 2, '点击“下一题”后没有进入第 2 题')

  if (returnHome) {
    const homeLink = page.getByRole('link', { name: '回首页', exact: true })
    await waitVisible(homeLink, '答题页没有显示“回首页”链接')
    if (!(await homeLink.isEnabled())) throw new Error('答题页“回首页”链接不可用')
    await assertControlUsable(page, homeLink, '答题页', '“回首页”链接')
    try {
      await homeLink.click({ timeout: ACTION_TIMEOUT })
    } catch (error) {
      throw new Error(`返回首页失败：${errorText(error)}`)
    }
    await waitVisible(
      page.getByRole('heading', { name: '选一个知识点', exact: true }),
      '返回首页后没有显示关卡列表',
    )
  }
}

async function inspectResult(page, { returnHome }) {
  const main = page.getByRole('main')
  const retry = main.getByRole('button', { name: '再练一次', exact: true })
  await waitVisible(retry, '结算页没有显示“再练一次”按钮')

  const heading = main.getByRole('heading', { level: 1 })
  await waitVisible(heading, '结算页没有显示标题')
  const headingText = (await heading.innerText()).trim()
  if (!/^(全对，漂亮|过了，还能更好|再来一次)$/.test(headingText)) {
    throw new Error(`结算页标题异常：${headingText}`)
  }
  for (const label of ['正确', '最高连击', '练习点', '历史最佳']) {
    await waitVisible(main.getByText(label, { exact: true }), `结算页缺少“${label}”`)
  }
  const alerts = main.getByRole('alert')
  if ((await alerts.count()) > 0) {
    throw new Error(`结算页出现警告：${(await alerts.first().innerText()).trim()}`)
  }
  await assertElementFits(heading, '结算页', '标题')
  await assertNoHorizontalScroll(page, '结算页')

  const home = main.getByRole('link', { name: '回首页', exact: true })
  await waitVisible(home, '结算页没有显示“回首页”链接')

  const groups = [
    { locator: main.getByRole('button'), label: '按钮' },
    { locator: main.getByRole('link'), label: '链接' },
  ]
  for (const group of groups) {
    const count = await group.locator.count()
    for (let index = 0; index < count; index += 1) {
      const item = group.locator.nth(index)
      const rawText = (await item.innerText()).replace(/\s+/g, ' ').trim()
      const text = rawText || `第 ${index + 1} 个${group.label}`
      if (!(await item.isVisible())) throw new Error(`结算页“${text}”不可见`)
      if (!(await item.isEnabled())) throw new Error(`结算页“${text}”不可用`)
      await assertControlUsable(page, item, '结算页', `“${text}”`)
      const isHome = group.label === '链接' && text === '回首页'
      if (!(returnHome && isHome)) {
        try {
          await item.click({ trial: true, timeout: ACTION_TIMEOUT })
        } catch (error) {
          throw new Error(`结算页“${text}”无法操作：${errorText(error)}`)
        }
      }
    }
  }

  if (returnHome) {
    try {
      await home.click({ timeout: ACTION_TIMEOUT })
    } catch (error) {
      throw new Error(`返回首页失败：${errorText(error)}`)
    }
    await waitVisible(
      page.getByRole('heading', { name: '选一个知识点', exact: true }),
      '返回首页后没有显示关卡列表',
    )
  }
}

async function inspectFullLevel(page, returnHome) {
  for (let number = 1; number <= QUESTIONS_PER_LEVEL; number += 1) {
    if (number === 1) {
      await waitForQuestion(page, 1, '开始后没有进入第 1 题')
    } else {
      await waitForQuestion(page, number, `点击“下一题”后没有进入第 ${number} 题`)
    }
    const stage = number === 1 ? '首题' : `第 ${number} 题`
    const feedbackStage = number === 1 ? '首题反馈' : `第 ${number} 题反馈`
    const options = await checkQuestionLayout(page, number, stage, { trialOptions: false })
    await answerFirstOption(page, options, number, {
      feedbackStage,
      waitMessage: number === 1
        ? '选择答案后没有显示首题反馈'
        : `第 ${number} 题选择答案后没有显示反馈`,
    })
    const isLast = number === QUESTIONS_PER_LEVEL
    await clickNextButton(page, number, isLast, feedbackStage)
  }
  await inspectResult(page, { returnHome })
}

async function inspectDemo(page) {
  const open = page.getByRole('button', { name: '听示范', exact: true })
  await assertElementFits(open, '概念页', '听示范')
  await open.click({ timeout: ACTION_TIMEOUT })
  const dialog = page.getByRole('dialog')
  await waitVisible(dialog, '听示范未显示')
  for (const letter of ['A', 'B']) {
    const button = dialog.getByRole('button', { name: new RegExp('^试听 ' + letter) })
    await button.click({ timeout: ACTION_TIMEOUT })
    await waitVisible(dialog.locator('.listen-score'), '未显示示范图解')
    await waitVisible(dialog.locator('.listen-options button[aria-pressed=true]').filter({ hasText: letter }), '未切换示范')
    await assertElementFits(dialog, '听示范', letter)
    const issue = await dialog.evaluate(node => {
      const frame = node.getBoundingClientRect()
      for (const part of node.querySelectorAll('button, .listen-console, .listen-beats, .listen-steps, .listen-detail')) {
        const box = part.getBoundingClientRect()
        if (part.scrollWidth > part.clientWidth + 1 || box.left < frame.left - 1 || box.right > frame.right + 1) {
          return '内容溢出 ' + part.textContent
        }
        if (part.tagName === 'BUTTON' && box.height < 44) return '按钮高度不足 ' + part.textContent
      }
      return node.querySelector('[role=alert]')?.textContent
    })
    if (issue) throw new Error('听示范 ' + letter + ' ' + issue)
  }
  await dialog.getByRole('button', { name: '关闭声音示范' }).click({ timeout: ACTION_TIMEOUT })
  await dialog.waitFor({ state: 'detached', timeout: ACTION_TIMEOUT })
}

async function inspectLevel(page, path, monitor, returnHome, full) {
  await clearDraft(page)
  monitor.reset()
  let failure = null
  try {
    const tile = page.locator(`a[href="${path}"]`).first()
    await waitVisible(tile, `首页找不到 ${path} 的关卡入口`)
    try {
      await Promise.all([
        page.waitForURL(url => url.pathname === path, { timeout: ACTION_TIMEOUT }),
        tile.click({ timeout: ACTION_TIMEOUT }),
      ])
    } catch (error) {
      throw new Error(`无法从首页打开关卡：${errorText(error)}`)
    }

    await waitVisible(page.getByRole('heading', { level: 1 }).first(), '概念页没有显示标题')
    await decodeFigures(page, '概念页')
    await assertNoHorizontalScroll(page, '概念页')
    if (full) await inspectDemo(page)

    const start = page.getByRole('main').getByRole('button', { name: /开始 5 题/ })
    await waitVisible(start, '概念页没有显示“开始 5 题”按钮')
    if (!(await start.isEnabled())) throw new Error('“开始 5 题”按钮不可用')
    try {
      await start.click({ timeout: ACTION_TIMEOUT })
    } catch (error) {
      throw new Error(`点击“开始 5 题”失败：${errorText(error)}`)
    }

    if (full) {
      await inspectFullLevel(page, returnHome)
    } else {
      await inspectFastQuestion(page, returnHome)
    }
  } catch (error) {
    failure = error
  } finally {
    await clearDraft(page)
  }

  const issues = monitor.take()
  if (failure) {
    const reason = errorText(failure)
    throw new Error(issues.length > 0 ? `${reason}；同时出现 ${formatErrors(issues)}` : reason)
  }
  if (issues.length > 0) throw new Error(`控制台或页面报错：${formatErrors(issues)}`)
}

async function inspectViewport(browser, viewport, paths, baseUrl, homeUrl, full) {
  const context = await browser.newContext({
    viewport,
    isMobile: viewport.width < 768,
    hasTouch: viewport.width < 768,
  })
  await context.addInitScript(key => {
    try {
      sessionStorage.removeItem(key)
    } catch {
      // 初始化早期不可用时忽略。
    }
  }, DRAFT_KEY)

  try {
    const page = await context.newPage()
    const monitor = watchErrors(page)
    try {
      await page.goto(homeUrl, { waitUntil: 'load', timeout: NAV_TIMEOUT })
      await assertHomeReady(page, monitor)
    } catch (error) {
      throw new LayoutCheckError(homeUrl, errorText(error))
    }

    for (const [index, path] of paths.entries()) {
      const url = new URL(path, `${baseUrl}/`).href
      try {
        await inspectLevel(page, path, monitor, index < paths.length - 1, full)
      } catch (error) {
        throw new LayoutCheckError(url, errorText(error))
      }
    }
  } finally {
    // 完整模式写入的进度/最佳星级都只属于这个临时上下文，关闭后不会影响本机存档。
    await context.close()
  }
}

async function main() {
  const rawArgs = process.argv.slice(2)
  const full = rawArgs.includes('--all')
  const positional = rawArgs.filter(arg => arg !== '--all')
  const rawUrl = positional[0] ?? DEFAULT_URL
  const browserName = positional[1] ?? 'chromium'
  const baseUrl = normalizeBaseUrl(rawUrl)
  const homeUrl = `${baseUrl}/`
  const browserType = selectBrowser(browserName)

  console.log(
    `· 用 ${browserName} 巡检 ${EXPECTED_LEVELS} 关，共 ${VIEWPORTS.length} 个视口` +
    `（${full ? '完整模式：A/B 示范 + 每关 5 题 + 结算' : '快速模式：概念 + 首题'}）…`,
  )
  let browser
  try {
    browser = await browserType.launch()
  } catch (error) {
    throw new Error(`启动 ${browserName} 失败：${errorText(error)}。请确认已安装 Playwright ${browserName} 浏览器`)
  }

  try {
    const paths = await discoverLevelPaths(browser, homeUrl)
    console.log(`✓ 首页读取到 ${paths.length} 个内置关卡链接`)

    for (const viewport of VIEWPORTS) {
      const label = `${viewport.width}×${viewport.height}`
      try {
        await inspectViewport(browser, viewport, paths, baseUrl, homeUrl, full)
        console.log(`✓ ${label}：${paths.length}/${EXPECTED_LEVELS} 关通过`)
      } catch (error) {
        const failure = error instanceof LayoutCheckError
          ? error : new LayoutCheckError(homeUrl, errorText(error))
        console.error(`✖ ${label} 布局巡检失败`)
        console.error(`  网址：${failure.url}`)
        console.error(`  原因：${failure.reason}`)
        process.exitCode = 1
        return
      }
    }
    console.log('\n✓ 布局巡检通过')
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  if (error instanceof LayoutCheckError) {
    console.error('✖ 布局巡检失败')
    console.error(`  网址：${error.url}`)
    console.error(`  原因：${error.reason}`)
  } else {
    console.error(`✖ 布局巡检失败：${errorText(error)}`)
  }
  process.exitCode = 1
})
