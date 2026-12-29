import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { AppErrorBoundary } from './.build/apps/web/src/AppErrorBoundary.js'
import { mount } from '../challenge/support/react.mjs'

function Boom() {
  throw new Error('渲染炸了')
}

test('错误边界：子组件抛错时显示可读说明，不白屏', async t => {
  // React 会把边界内的错误也打到 console.error，这里静音以免污染测试输出。
  const originalError = console.error
  console.error = () => {}

  const host = await mount(
    createElement(AppErrorBoundary, null, createElement(Boom)),
  )
  t.after(() => {
    console.error = originalError
    return host.unmount()
  })

  assert.ok(host.text.includes('这个页面没能打开'), '应显示兜底标题')
  assert.ok(host.text.includes('不会因为这次出错丢失'), '应说明数据不丢')
  assert.ok(host.text.includes('渲染炸了'), '应显示具体错误信息')
  assert.ok(host.button('重新加载'), '应有重新加载按钮')
  assert.ok(host.button('回到首页'), '应有回首页按钮')
})

test('错误边界：正常子组件原样渲染', async t => {
  const host = await mount(
    createElement(AppErrorBoundary, null, createElement('p', null, '一切正常')),
  )
  t.after(() => host.unmount())
  assert.equal(host.text.trim(), '一切正常')
  assert.ok(!host.text.includes('这个页面没能打开'))
})
