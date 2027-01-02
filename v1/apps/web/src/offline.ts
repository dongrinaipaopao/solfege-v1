import { useSyncExternalStore } from 'react'

type FileGroup = 'app' | 'scores' | 'music' | 'art'
interface Receipt {
  protocol: number
  cached: boolean
  files?: Record<FileGroup, { ready: number; total: number }>
  repaired?: number
  reason?: 'edition'
}
interface Pack {
  phase: 'checking' | 'ready' | 'incomplete' | 'changed' | 'http' | 'unsupported'
  files?: Receipt['files']
  repaired?: number
  audit?: boolean
}

let pack: Pack | null = null
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function publish(state: Pack) {
  pack = state
  for (const notify of listeners) notify()
}

export function useOfflinePack() {
  return useSyncExternalStore(subscribe, () => pack)
}

let verify: (() => void) | undefined
export function checkOfflinePack() {
  if (pack?.phase !== 'checking') verify?.()
}

async function waitForInstall(registration: ServiceWorkerRegistration) {
  const updating = registration.installing ?? registration.waiting ?? registration.active
  if (!updating || updating.state === 'activated' || updating.state === 'redundant') return
  await new Promise<void>(resolve => {
    const changed = () => {
      if (updating.state !== 'activated' && updating.state !== 'redundant') return
      updating.removeEventListener('statechange', changed)
      resolve()
    }
    updating.addEventListener('statechange', changed)
    changed()
  })
}

/** 仅在生产页启用。页面确认与当前服务匹配后，才能告诉学习者可以断网。 */
export function prepareOffline() {
  if (!window.isSecureContext) return publish({ phase: 'http' })
  let sw: ServiceWorkerContainer
  try {
    sw = navigator.serviceWorker
    if (!sw) return publish({ phase: 'unsupported' })
  } catch { return publish({ phase: 'unsupported' }) }

  publish({ phase: 'checking' })
  const notice = document.createElement('p')
  notice.className = 'offline-notice'
  notice.setAttribute('role', 'status')
  let generation = 0
  let port: MessagePort | undefined
  let timer: number | undefined
  let prompt: number | undefined
  let dismissed = false

  function showProgress() {
    notice.textContent = '正在准备离线…请保持联网'
    if (!notice.isConnected && !dismissed) document.body.prepend(notice)
  }

  function finish(state: Pack) {
    window.clearTimeout(timer)
    window.clearTimeout(prompt)
    publish(state)
    if (state.phase !== 'incomplete' || dismissed) {
      notice.remove()
      return
    }
    notice.textContent = '离线尚未就绪，可联网继续练习'
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.textContent = '重试'
    retry.setAttribute('aria-label', '重试离线准备')
    retry.onclick = () => void prepare(false)
    const close = document.createElement('button')
    close.type = 'button'
    close.textContent = '×'
    close.setAttribute('aria-label', '关闭离线提示')
    close.onclick = () => {
      dismissed = true
      notice.remove()
    }
    notice.append(retry, close)
    if (!notice.isConnected) document.body.prepend(notice)
  }

  async function prepare(audit: boolean) {
    const current = ++generation
    window.clearTimeout(timer)
    window.clearTimeout(prompt)
    port?.close()
    publish({ phase: 'checking', audit })
    if (notice.isConnected) showProgress()
    else prompt = window.setTimeout(showProgress, 350)
    // 接受迟到的成功回执，重试和新服务接管后忽略前一轮回执。
    const failed = () => {
      if (current === generation) finish({ phase: 'incomplete' })
    }
    timer = window.setTimeout(failed, 60_000)
    try {
      const registration = await sw.register('/sw.js').catch(() => sw.getRegistration('/'))
      if (!registration) throw new Error('未能注册离线服务')
      await waitForInstall(registration)
      if (current !== generation) return
      const chunks = document.querySelector<HTMLMetaElement>('meta[name="offline-chunks"]')?.content
      if (!chunks) throw new Error('缺少离线分包清单')
      const urls = chunks.trim().split(/\s+/).map(path => new URL(path, location.origin).href)

      function ask(active: ServiceWorker, mayUpdate: boolean) {
        const { port1, port2 } = new MessageChannel()
        port = port1
        port1.onmessage = ({ data }: MessageEvent<Receipt>) => {
          port1.close()
          if (current !== generation) return
          if (data?.protocol !== 2 || data.reason === 'edition') {
            // 导航可能先拿到新页面，老服务仍按旧清单答复。只等一轮更新，避免反复重试。
            if (mayUpdate) void update(active).catch(failed)
            else finish({ phase: 'changed' })
            return
          }
          finish({
            phase: data.cached ? 'ready' : 'incomplete',
            files: data.files, repaired: audit ? data.repaired : undefined, audit,
          })
        }
        active.postMessage({ type: 'verify-offline', urls, audit }, [port2])
      }

      const update = async (previous: ServiceWorker) => {
        await registration.update().catch(() => undefined)
        await waitForInstall(registration)
        if (current !== generation) return
        const active = registration.active
        if (active && active !== previous) ask(active, false)
        else finish({ phase: 'changed' })
      }

      if (!registration.active) throw new Error('离线服务未激活')
      ask(registration.active, true)
    } catch { failed() }
  }

  verify = () => void prepare(true)
  if (!sw.controller) showProgress()
  window.addEventListener('load', () => {
    let controller = sw.controller
    sw.addEventListener('controllerchange', () => {
      const previous = controller
      controller = sw.controller
      // 初装的这次接管已由 prepare 等待，之后换版才需重新核对。
      if (previous !== null && previous !== controller) void prepare(Boolean(pack?.audit))
    })
    void prepare(false)
  }, { once: true })
}
