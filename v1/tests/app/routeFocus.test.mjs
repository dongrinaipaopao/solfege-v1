import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { RouteFocus } from './.build/apps/web/src/RouteFocus.js'
import { mount } from '../challenge/support/react.mjs'

function Page({ title }) {
  return createElement('main', null, createElement('h1', null, title))
}

test('路由焦点：进入页面后焦点落在本页 h1', async t => {
  const host = await mount(
    createElement(
      MemoryRouter,
      { initialEntries: ['/a'] },
      createElement(
        'div',
        null,
        createElement(RouteFocus),
        createElement(
          Routes,
          null,
          createElement(Route, { path: '/a', element: createElement(Page, { title: '第一页' }) }),
          createElement(Route, { path: '/b', element: createElement(Page, { title: '第二页' }) }),
        ),
      ),
    ),
  )
  t.after(() => host.unmount())

  await new Promise(r => setTimeout(r, 40))
  assert.equal(document.activeElement?.tagName, 'H1', '焦点应在 h1 上')
  assert.equal(document.activeElement?.textContent, '第一页')
})

test('路由焦点：h1 保留 tabindex=-1（不进 Tab 序列，但可编程聚焦）', async t => {
  const host = await mount(
    createElement(
      MemoryRouter,
      { initialEntries: ['/a'] },
      createElement(
        'div',
        null,
        createElement(RouteFocus),
        createElement(
          Routes,
          null,
          createElement(Route, { path: '/a', element: createElement(Page, { title: '第一页' }) }),
        ),
      ),
    ),
  )
  t.after(() => host.unmount())

  await new Promise(r => setTimeout(r, 40))
  const h1 = document.querySelector('h1')
  // 移除 tabindex 会把焦点掉回 body，所以必须保留 -1
  assert.equal(h1?.getAttribute('tabindex'), '-1')
  assert.equal(document.activeElement, h1, '焦点仍应停在 h1 上（没被移除 tabindex 打掉）')
})
