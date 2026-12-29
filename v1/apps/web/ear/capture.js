  // 在 v1 组装的视唱页面内，与原来的音高检测、报告共用 S。见 ADR-044。
  let inputRequest = null

  function closeContext(ctx) {
    if (!ctx || ctx.state === 'closed') return
    try { ctx.close().catch(() => {}) } catch {}
  }

  function stopTracks(stream) {
    for (const track of stream?.getTracks() ?? []) track.stop()
  }

  function stopAudio() {
    const request = inputRequest
    inputRequest = null
    request?.abort()
    S.running = S.demoMode = S.recOn = false
    S.testPitch = 0
    cancelAnimationFrame(S.raf)
    clearInterval(S.demoTimer)
    clearTimeout(S.countTimer)
    S.demoTimer = S.countTimer = 0
    stopMetronome()
    stopTracks(S.audio.stream)
    closeContext(S.audio.ctx)
    S.audio.stream = S.audio.ctx = S.audio.source = S.audio.analyser = S.audio.buf = null
    S.rec = []
    stopReference(true)
    $('btnStart').textContent = '开始'
    setIdleLive()
  }

  function interruptInput(reason) {
    if (!inputRequest && !S.running) return
    stopAudio()
    if (S.sub === 'continuous') setRecStatus('未开始')
    setStatus(reason, 'warn')
  }

  function inputProblem(error) {
    if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
      return '未获麦克风权限。仍可试听和打节奏。'
    }
    if (error?.name === 'NotFoundError') return '没有找到麦克风。接好设备后可重试。'
    if (error?.name === 'NotReadableError') return '暂时读不到麦克风。请检查设备是否被占用。'
    return '音频设备未能启动。请检查麦克风后再试。'
  }

  async function startAudio() {
    if (document.hidden || inputRequest || S.running) return
    stopReference(true)
    const request = new AbortController()
    inputRequest = request
    const { signal } = request
    const start = $('btnStart')
    start.textContent = '取消请求'
    setStatus('正在等待麦克风授权，可点「取消请求」退出。')
    try {
      if (location.protocol === 'file:') {
        await startDemoAudio()
      } else {
        if (!navigator.mediaDevices?.getUserMedia) {
          interruptInput('此页面无法使用麦克风。请用 HTTPS 或电脑本机地址打开，仍可试听和打节奏。')
          return
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        })
        // 浏览器可能在取消、换曲或再次开始之后才返回旧流。
        if (signal.aborted) { stopTracks(stream); return }
        S.audio.stream = stream
        const tracks = stream.getAudioTracks()
        if (!tracks.length || tracks.some(track => track.readyState === 'ended')) throw new Error('输入已结束')
        for (const track of tracks) {
          track.addEventListener('ended', () => interruptInput('麦克风连接中断，请重新开始。'), { signal })
        }
        const ctx = S.audio.ctx = new (window.AudioContext || window.webkitAudioContext)()
        S.audio.source = ctx.createMediaStreamSource(stream)
        S.audio.analyser = ctx.createAnalyser()
        S.audio.analyser.fftSize = 4096
        S.audio.analyser.smoothingTimeConstant = 0
        S.audio.source.connect(S.audio.analyser)
        S.audio.buf = new Float32Array(S.audio.analyser.fftSize)
        S.calib = { samples: [], done: false }
        if (ctx.state !== 'running') {
          setStatus('正在启动音频设备…')
          const timer = setTimeout(() => interruptInput('音频设备响应超时，请重新开始。'), 4500)
          signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
          try { await ctx.resume() }
          finally { clearTimeout(timer) }
          if (signal.aborted) return
          if (ctx.state !== 'running') throw new Error('无法启动音频')
        }
        ctx.addEventListener('statechange', () => {
          if (ctx.state !== 'running') interruptInput('音频输入中断，请重新开始。')
        }, { signal })
      }
      if (signal.aborted) return
      if (document.hidden) { interruptInput('页面已转到后台，请重新开始。'); return }
      // 输出只能等待一次启动。取消授权期间尚未响起的单音，避免丢掉预备拍或节拍器。
      if (S.mode === 'practice' && (S.sub === 'continuous' || S.metronome) && toneOutput.pending) {
        stopReference(true)
      }
      S.running = true
      start.textContent = '停止'
      if (S.mode === 'free') {
        setStatus('自由测音中。唱任意音，观察音高和偏差。')
      } else if (S.sub === 'continuous') {
        start.textContent = '停止并分析'
        withTone(beginContinuous)
      } else {
        resetSession()
        if (S.metronome) startMetronome()
      }
      if (S.demoMode) startDemoSinging()
      loop()
    } catch (error) {
      if (signal.aborted) return
      stopAudio()
      setStatus(inputProblem(error), 'err')
    }
  }

  function toggleInput() {
    if (!S.running) {
      if (inputRequest) interruptInput('已取消麦克风请求。')
      else void startAudio()
      return
    }
    try {
      if (S.mode === 'practice' && S.sub === 'continuous' && S.recOn) stopContinuous()
      else {
        setRecStatus('未开始')
        setStatus('已停止')
      }
    } finally { stopAudio() }
  }

  function bindPracticeAudio() {
    $('btnStart').onclick = toggleInput
    $('status').setAttribute('role', 'status')
    $('btnReset').onclick = () => {
      resetSession()
      drawTrace()
    }
    $('btnRef').onclick = () => {
      if (S.mode !== 'practice' || S.idx >= S.melody.notes.length) return
      withTone(() => {
        playTone(S.melody.notes[S.idx] + 12 * S.refOctave, 0, 0.9)
        if (!S.running) setStatus('已播放当前目标音。')
      })
    }
    $('btnStdTone').onclick = () => withTone(() => {
      playTone(69, 0, 1.1)
      setStatus('标准音 A4 = 440 Hz', 'ok')
      const button = $('btnStdTone')
      button.classList.add('flash')
      setTimeout(() => button.classList.remove('flash'), 500)
    })
    document.addEventListener('click', event => {
      if (event.target.closest('.tab,.subTab,#melodySel .melChip,#btnReset')) {
        interruptInput('练习已停止。')
        stopReference(true)
      } else if (event.target.closest('.melChip,#btnStart,#btnStdTone,#btnRef')) {
        stopReference()
      }
    }, true)
    function leave() {
      interruptInput('练习已停止，回到页面后可重新开始。')
      stopReference(true)
    }
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave() })
  }
