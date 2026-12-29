// Mounting helpers for real React DOM tests.
//
// Import this after `./dom.mjs`: the globals must exist before React DOM is
// imported, and `act` must run inside the jsdom world.
import './dom.mjs'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

/** Lets pending microtasks, resolved promises and same-tick timers settle. */
export async function settle() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

/** Mounts an element into a fresh container and returns a small test host. */
export async function mount(element) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  let current = element

  await act(async () => {
    root.render(current)
  })
  await settle()

  const host = {
    container,
    get html() {
      return container.innerHTML
    },
    get text() {
      return container.textContent ?? ''
    },
    query(selector) {
      return container.querySelector(selector)
    },
    queryAll(selector) {
      return Array.from(container.querySelectorAll(selector))
    },
    button(label) {
      const buttons = Array.from(container.querySelectorAll('button'))
      const match = buttons.find(node => (node.textContent ?? '').includes(label))
      if (!match) {
        throw new Error(`未找到按钮「${label}」。现有：${buttons.map(b => b.textContent).join(' / ')}`)
      }
      return match
    },
    async click(label) {
      const target = typeof label === 'string' ? host.button(label) : label
      await act(async () => {
        target.click()
      })
      await settle()
    },
    link(label) {
      const links = Array.from(container.querySelectorAll('a'))
      const match = links.find(node => (node.textContent ?? '').includes(label))
      if (!match) {
        throw new Error(`未找到链接「${label}」。现有：${links.map(a => a.textContent).join(' / ')}`)
      }
      return match
    },
    async clickLink(label) {
      const target = typeof label === 'string' ? host.link(label) : label
      await act(async () => {
        target.click()
      })
      await settle()
    },
    async rerender(next) {
      current = next
      await act(async () => {
        root.render(current)
      })
      await settle()
    },
    /** Resolves a deferred save gate and flushes the resulting state updates. */
    async release(deferred, value) {
      await act(async () => {
        deferred.resolve(value)
      })
      await settle()
    },
    async fail(deferred, error) {
      await act(async () => {
        deferred.reject(error)
      })
      await settle()
    },
    async unmount() {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }

  return host
}
