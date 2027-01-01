// jsdom 不解码图片。只为这些业务用例读取发行目录的真实 SVG，模拟加载事件。
// 浏览器中的断图、迟到、重载与按键保护由 e2e/notation.spec.ts 单独覆盖。
import { readFileSync, readdirSync } from 'node:fs'
import { after } from 'node:test'
import '../../challenge/support/dom.mjs'
export { mount } from '../../challenge/support/react.mjs'

const scores = new URL('../../../apps/web/public/theory/', import.meta.url)
const widths = new Map()
for (const name of readdirSync(scores).filter(name => name.endsWith('.svg'))) {
  const xml = readFileSync(new URL(name, scores), 'utf8')
  const svg = new window.DOMParser().parseFromString(xml, 'image/svg+xml').documentElement
  const box = svg.getAttribute('viewBox')?.split(/\s+/).map(Number)
  if (svg.localName === 'svg' && box?.[2] > 0 && box[3] > 0) widths.set('/theory/' + name, box[2])
}

const seen = new WeakSet()
const observer = new MutationObserver(() => {
  for (const img of document.querySelectorAll('img[src^="/theory/"][aria-busy="true"]')) {
    if (seen.has(img)) continue
    seen.add(img)
    const width = widths.get(img.getAttribute('src')) ?? 0
    Object.defineProperty(img, 'naturalWidth', { value: width })
    img.dispatchEvent(new Event(width ? 'load' : 'error'))
  }
})
observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['src'] })
after(() => observer.disconnect())
