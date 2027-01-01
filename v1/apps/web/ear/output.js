// 同一设备时限覆盖唤醒和第一个音频帧。权限面板由用户决定等多久。
// 部分设备会先报告 running，再开始走时。等候时仍可取消或换曲。
window.startEarClock = function (ctx, signal, ready, fail) {
  const limit = 4500
  let frame, timer, last = 0

  function watch() {
    if (signal.aborted) return
    if (ctx.state !== 'running' || ctx.currentTime <= last) return fail('interrupted')
    last = ctx.currentTime
    timer = setTimeout(watch, limit)
  }

  function check() {
    if (signal.aborted) return
    if (ctx.state === 'closed' || (last && ctx.state !== 'running')) return fail('interrupted')
    if (last || ctx.state !== 'running') return
    if (!(ctx.currentTime > 0)) {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; check() })
      return
    }
    clearTimeout(timer)
    last = ctx.currentTime
    timer = setTimeout(watch, limit)
    ready()
  }

  function refused() {
    if (!signal.aborted && !last) fail('unavailable')
  }

  signal.addEventListener('abort', () => {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    ctx.removeEventListener?.('statechange', check)
  }, { once: true })
  ctx.addEventListener?.('statechange', check)
  timer = setTimeout(() => fail('timeout'), limit)
  if (ctx.state !== 'running') {
    try { ctx.resume().then(check, refused) } catch { refused() }
  }
  check()
}

// One playback clock per activity. A closed clock can never start a later round.
window.createEarOutput = function (failed, options) {
  let current, request, pending = false

  function close() {
    const previous = current
    request?.abort()
    current = request = null
    pending = false
    if (previous && previous.state !== 'closed') {
      try { previous.close()?.catch(() => {}) } catch {}
    }
  }

  function stop() {
    const interrupted = !pending
    close()
    failed(interrupted)
  }

  // 首拍和后续定时任务都可能遇到设备切换或发声节点创建失败。
  function run(effect) {
    if (!current || pending) return
    if (document.hidden || current.state !== 'running') return stop()
    try { effect(current) } catch { stop() }
  }

  function play(start) {
    if (document.hidden || pending) return
    if (current) return run(start)
    pending = true
    request = new AbortController()
    try {
      current = new (window.AudioContext || window.webkitAudioContext)(options)
      window.startEarClock(current, request.signal, () => {
        pending = false
        run(start)
      }, stop)
    } catch { stop() }
  }

  return { play, run, close, get pending() { return pending } }
}
