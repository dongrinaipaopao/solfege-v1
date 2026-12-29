// Real DOM for component tests: React effects, click handlers and timing are
// exercised by mounting components, not by rendering static markup.
import { JSDOM } from 'jsdom'

export const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/challenge',
})

function define(name, value) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}

define('window', dom.window)
// jsdom 没有布局，真实的翻题与路由滚动由浏览器端到端测试覆盖。
dom.window.scrollTo = () => {}
define('document', dom.window.document)
define('navigator', dom.window.navigator)
define('Node', dom.window.Node)
define('Element', dom.window.Element)
define('HTMLElement', dom.window.HTMLElement)
define('HTMLIFrameElement', dom.window.HTMLIFrameElement)
define('Event', dom.window.Event)
define('MouseEvent', dom.window.MouseEvent)
define('KeyboardEvent', dom.window.KeyboardEvent)
define('CustomEvent', dom.window.CustomEvent)
define('getComputedStyle', dom.window.getComputedStyle.bind(dom.window))
define('MutationObserver', dom.window.MutationObserver)
define('requestAnimationFrame', callback => setTimeout(() => callback(Date.now()), 0))
define('cancelAnimationFrame', id => clearTimeout(id))
// React 19 only honours `act` when this flag is set.
define('IS_REACT_ACT_ENVIRONMENT', true)
// 模拟卷断点续答等场景用 sessionStorage，和浏览器语义一致：同一标签页内保留。
define('sessionStorage', dom.window.sessionStorage)

export function clearDocument() {
  dom.window.document.body.innerHTML = ''
}
