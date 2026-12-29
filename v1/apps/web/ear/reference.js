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
      S.metroTimer = setInterval(() => playClick(0, false), 60000 / S.bpm)
    })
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
      previewTimer = setInterval(advance,16)
      advance()
    })
  }
