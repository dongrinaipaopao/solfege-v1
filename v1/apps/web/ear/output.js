// One playback clock per activity. A closed clock can never start a later round.
window.createEarOutput = function (failed, options) {
  let current, pending, timer

  function close() {
    const previous = current
    current = pending = null
    clearTimeout(timer)
    if (!previous) return
    previous.removeEventListener?.('statechange', changed)
    if (previous.state !== 'closed') {
      try { previous.close()?.catch(() => {}) } catch {}
    }
  }

  function stop() {
    const interrupted = !pending
    close()
    failed(interrupted)
  }

  function changed() {
    if (!current) return
    if (current.state === 'running') {
      if (!pending) return
      clearTimeout(timer)
      const start = pending
      pending = null
      if (document.hidden) { stop(); return }
      start(current)
    } else if (!pending || current.state === 'closed') stop()
  }

  function play(start) {
    if (document.hidden || pending) return
    if (current?.state === 'running') { start(current); return }
    close()
    pending = start
    try {
      const ctx = current = new (window.AudioContext || window.webkitAudioContext)(options)
      ctx.addEventListener?.('statechange', changed)
      if (ctx.state !== 'running') {
        const fail = () => { if (current === ctx && pending) stop() }
        timer = setTimeout(fail, 4500)
        ctx.resume().then(() => { if (current === ctx) changed() }, fail)
        return
      }
    } catch { stop(); return }
    changed()
  }

  return { play, close, get pending() { return Boolean(pending) } }
}
