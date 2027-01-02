import { chapterFor } from './chapters'
import { reviewPlan } from './review'
import type { TheoryProgress } from './room'
import type { TheoryLevel, TheoryQuestion } from './types'

export interface SheetItem {
  key: string
  chapter: string
  reference: string
  kind: 'wrong' | 'due' | 'mock'
  question: TheoryQuestion
}

export function worksheetItems(progress: TheoryProgress, now: Date, levels: readonly TheoryLevel[]) {
  const { due, mistakes } = reviewPlan(progress, now, levels)
  const origins = new Map<TheoryQuestion, { chapter: string; reference: string }>()
  for (const level of levels) {
    const chapter = chapterFor(level).id
    const name = level.id.startsWith('custom-') ? level.title : level.knowledgePoint.slice(0, 4)
    level.questions.forEach((question, i) => origins.set(question, { chapter, reference: `${name} · 第 ${i + 1} 题` }))
  }
  return [...due, ...mistakes].map((item): SheetItem => ({
    key: JSON.stringify([item.levelId, item.question.id]),
    ...origins.get(item.question)!,
    kind: 'dueOn' in item ? 'due' : 'wrong',
    question: item.question,
  }))
}

export function selectedForPaper(
  items: SheetItem[], chapter: string, kind: SheetItem['kind'] | '', excluded: ReadonlySet<string>,
) {
  return items.filter(item => (!chapter || item.chapter === chapter) &&
    (!kind || item.kind === kind) && !excluded.has(item.key))
}

/** 只复制屏幕上的纸面。文件里没有题库、页面控件、进度、外链或可执行脚本。 */
export function paperHTML(paper: HTMLElement, css: string, solutions: boolean) {
  const doc = document.implementation.createHTMLDocument('乐理练习单' + (solutions ? ' · 含答案' : ''))
  doc.documentElement.lang = 'zh-CN'
  const charset = doc.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  const policy = doc.createElement('meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
  const viewport = doc.createElement('meta')
  viewport.name = 'viewport'
  viewport.content = 'width=device-width, initial-scale=1'
  doc.head.prepend(charset, policy, viewport)
  const style = doc.createElement('style')
  style.textContent = css
  doc.head.append(style)
  const main = doc.createElement('main')
  const page = doc.importNode(paper, true)
  const title = page.querySelector('.paper-head h2')
  if (title) {
    const h1 = doc.createElement('h1')
    h1.textContent = title.textContent
    title.replaceWith(h1)
  }
  main.append(page)
  doc.body.append(main)
  return '<!doctype html>\n' + doc.documentElement.outerHTML
}
