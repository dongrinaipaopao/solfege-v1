  // 试听不申请麦克风。只有播放时钟已经走动，才让谱面、倒数和声音一起开始。
  let previewTimer, previewing = false
  const toneOutput = window.createEarOutput(interrupted => {
    const reason = interrupted ? '声音已中断，请重新开始。' : '声音未开启，请检查播放设备后重试。'
    const needsSound = S.running && (S.metroTimer || S.metronome || (S.mode === 'practice' && S.sub === 'continuous'))
    stopReference(true)
    if (needsSound) interruptInput(reason)
    else setStatus(reason, 'warn')
  })

  function withTone(ready) {
    toneOutput.play(ctx => {
      S.toneCtx = ctx
      ready(ctx)
    })
    if (toneOutput.pending) setStatus('正在开启声音…')
  }

  function startMetronome() {
    stopMetronome()
    if (S.countTimer) return
    withTone(() => {
      if (!S.metronome || !S.running) return
      playClick(0, true)
      S.metroTimer = setInterval(() => toneOutput.run(() => playClick(0, false)), 60000 / S.bpm)
    })
  }

  // 倒数以实际播放的四拍为准。系统计时器只负责唤醒检查，不直接开启录音。
  function beginContinuous(ctx) {
    S.rec = []
    S.recOn = false
    S.recStartT = 0
    setRecStatus('预备…')
    const beat = 60 / S.bpm
    const end = ctx.currentTime + 4 * beat
    for (let i = 0; i < 4; i++) playClick(i * beat, i === 0)
    $('btnStart').textContent = '停止并分析'
    setStatus('预备… 4 拍后开始')
    function check() {
      if (!S.running || S.toneCtx !== ctx) return
      const left = end - ctx.currentTime
      if (left > 0) {
        S.countTimer = setTimeout(() => toneOutput.run(check), Math.max(12, left * 1000))
        return
      }
      S.countTimer = 0
      S.recStartT = performance.now()
      S.recOn = true
      if (S.metronome) startMetronome()
      if (!S.running) return
      setRecStatus('录音中 0.0 秒 · 唱完点停止')
      setStatus('连唱中：唱完整条后点「停止并分析」')
    }
    check()
  }

  function stopReference(all = false) {
    if (!previewing && !all) return
    clearInterval(previewTimer)
    previewTimer = null
    toneOutput.close()
    S.toneCtx = null
    if (!previewing) return
    previewing = false
    setStatus('试听已结束，可以重新试听或开始练习。')
    for (const id of ['btnRefAll', 'btnRefAll2']) $(id).textContent = '▶ 听整条'
    highlightVrv('practice', S.idx)
  }

  function refAll() {
    if (previewing) return stopReference()
    if (inputRequest || S.running) {
      setStatus('请先停止当前练习，再听整条。', 'warn')
      return
    }
    stopReference(true)
    previewing = true
    for (const id of ['btnRefAll','btnRefAll2']) $(id).textContent = '停止试听'
    withTone(ctx => {
      const step = 60 / S.bpm
      const beats = beatsOf(S.melody)
      const notes = S.melody.notes
      let index = 0, next = ctx.currentTime
      function advance() {
        if (ctx.currentTime < next) return
        if (index >= notes.length) return stopReference()
        const duration = (beats[index] || 1) * step
        playTone(notes[index] + 12*S.refOctave,0,Math.max(.15,duration*.9))
        highlightVrv('practice',index)
        next += duration
        index++
      }
      setStatus('正在试听整条。')
      previewTimer = setInterval(() => toneOutput.run(advance),16)
      advance()
    })
  }
