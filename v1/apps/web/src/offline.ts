/** 开发服务器不注册 SW。生产首访提示一直保留到分包、插画与谱例都写完。 */
export function prepareOffline() {
  const sw = navigator.serviceWorker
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

  function failed() {
    if (dismissed) return
    notice.textContent = '离线尚未就绪，可联网继续练习'
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.textContent = '重试'
    retry.setAttribute('aria-label', '重试离线准备')
    retry.onclick = () => {
      showProgress()
      void prepare()
    }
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

  async function prepare() {
    const current = ++generation
    window.clearTimeout(timer)
    window.clearTimeout(prompt)
    port?.close()
    // 再次访问一般只是核对缓存。若还要补包，用户需要知道何时才能断网。
    if (!notice.isConnected) prompt = window.setTimeout(showProgress, 350)
    // 连接慢时接受迟到的成功回执。重试后忽略前一轮回执。
    timer = window.setTimeout(failed, 60_000)
    try {
      const registration = await sw.register('/sw.js')
      const updating = registration.installing ?? registration.waiting
      if (updating && updating.state !== 'activated' && updating.state !== 'redundant') {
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
      const { active } = await sw.ready
      if (current !== generation) return
      if (!active) throw new Error('Service Worker 未激活')
      const chunks = document.querySelector<HTMLMetaElement>('meta[name="offline-chunks"]')?.content
      if (!chunks) throw new Error('缺少离线分包清单')
      const urls = chunks.trim().split(/\s+/).map(path => new URL(path, location.origin).href)
      const { port1, port2 } = new MessageChannel()
      port = port1
      port1.onmessage = ({ data }) => {
        port1.close()
        if (current !== generation) return
        window.clearTimeout(timer)
        window.clearTimeout(prompt)
        if (data?.cached) notice.remove()
        else failed()
      }
      // 旧版 SW 不识别这条消息。新版接管后会重新核对，避免旧版抢先跳过静态文件检查。
      active.postMessage({ type: 'verify-offline', urls }, [port2])
    } catch {
      if (current !== generation) return
      window.clearTimeout(timer)
      window.clearTimeout(prompt)
      port?.close()
      failed()
    }
  }

  if (!sw.controller) showProgress()
  window.addEventListener('load', () => {
    // 打开旧版时可能先连上旧 SW。等新版接管后，用它再核对一次当前页面。
    const upgrading = Boolean(sw.controller)
    if (upgrading) sw.addEventListener('controllerchange', () => void prepare())
    void prepare()
  }, { once: true })
}
