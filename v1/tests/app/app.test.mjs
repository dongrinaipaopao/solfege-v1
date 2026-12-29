// 集成冒烟：把真实的 App 壳挂到 jsdom 上，从登录页走到闯关地图，再走完
// “选关 → 练习页拿到 attemptId”的交接。这里不模拟任何模块内部实现，专门抓
// 接线错误（路由、会话、数据 provider、包导出）。
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { act, createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './.build/apps/web/src/App.js'
import { mount, settle } from '../challenge/support/react.mjs'

async function waitFor(host, predicate, label) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (predicate(host)) return
    await settle()
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 5))
    })
  }
  throw new Error(`等待超时：${label}\n当前页面：${host.text.slice(0, 500)}`)
}

async function click(host, element) {
  assert.ok(element, '要点击的元素不存在')
  await act(async () => {
    element.click()
  })
  await settle()
}

test('登录 → 首页 → 闯关地图 → 练习交接', async t => {
  const host = await mount(
    createElement(MemoryRouter, { initialEntries: ['/challenge'] }, createElement(App)),
  )
  t.after(() => host.unmount())

  // 1. F2 契约变更：没有云端配置时，深链直达 /challenge 不再回登录页，
  //    而是自动进入本机演示身份（有云端 env 时行为不变，仍走 RequireRole）。
  await waitFor(host, h => h.queryAll('button[aria-label^="第 "]').length === 20, '闯关地图（自动演示身份）')
  assert.ok(!host.text.includes('未配置云端账号'), '深链不应再落到登录页')

  // 2. 演示身份持久化由 demoIdentity.test.mjs 单测覆盖（node 环境没有 localStorage）。

  // 3. 旧版闯关仍可用：空进度下第一关开放，共 20 关。
  await waitFor(host, h => h.queryAll('button[aria-label^="第 "]').length === 20, '闯关地图 20 关')
  const levelButtons = host.queryAll('button[aria-label^="第 "]')
  assert.equal(levelButtons.length, 20)
  assert.match(levelButtons[0].getAttribute('aria-label'), /^第 1 关/)

  // 4. 选第一关 → 练习页拿到同一个 attemptId 的交接选择。
  //    练习页现在直接嵌入视唱练耳模块（B 方案），不再是「模块尚未接入」的占位。
  await click(host, levelButtons[0])
  await waitFor(host, h => h.text.includes('唱—判—报'), '练习页')
  assert.ok(host.text.includes('第 1 章'), '练习页应显示所选关卡信息')
  assert.match(host.text, /[0-9a-f-]{36}/, '练习页应显示已生成的 attemptId')
  assert.equal(
    host.queryAll('iframe[src="/legacy/index.html"]').length, 1, '练习页应嵌入视唱练耳模块',
  )
})
