// The host owns the chart catalogue, notation and practice history.
window.SolfegeRhythmGame = (() => {
  const R = window.SolfegeRhythm
  const $ = id => document.getElementById(id)
  const canvas = $('rhythmCanvas')
  const pad = $('btnRhythmHit')
  const lane = window.createBeatLane(canvas, pad)
  const panel = $('rhythmPanel')
  const chartSelect = $('chartSelect')
  const start = $('btnRhythmStart')
  const demo = $('btnRhythmDemo')
  const judge = $('rhythmJudge')
  const status = $('rhythmStatus')
  const keys = ['Space','KeyF','KeyJ']
  let ctx, bus, kit, onResult
  let frame, timer, stopTimer
  let active = false
  const down = new Set()
  const state = { chart:R.CHARTS[0], running:false, demo:false }

  const timing = window.rhythmTiming
  const mode = $('rhythmMode')
  const isPulse = () => mode.value === 'pulse'
  const LEAD_MIDI = 71
  const bestKey = () => 'rhythm_best_v2_' + mode.value + '_' + state.chart.id
  function instructions() {
    // 打拍子：谱上的音按原时值播放，手只敲每一拍；跟谱敲：手敲每个音头。
    if (!state.spans.length) return isPulse() ? '旋律照谱响，手只敲每一拍' : '跟着音符点按'
    return isPulse() ? '旋律照谱响，金线标时值，手只敲每一拍' : '金色按到线尾，蓝色点按'
  }

  function updateBest() {
    let best
    try { best = Number(localStorage.getItem(bestKey())) } catch {}
    $('rhythmBest').textContent = best ? '最佳 ' + best : '未挑战'
    return best || 0
  }

  function updateScores() {
    $('rhythmCombo').textContent = state.combo
    $('rhythmScore').textContent = state.score
    $('tapLabel').textContent = state.holding ? '保持长按' : state.demo ? '示范中' : '点击敲鼓'
  }

  function label(title, hint, kind = '') {
    judge.textContent = title
    judge.dataset.kind = kind
    status.textContent = hint
  }

  function feedback(title, hint, kind) {
    label(title,hint,kind)
    lane.strike(kind)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      judge.getAnimations().forEach(animation => animation.cancel())
      judge.animate([{ transform:'translateY(3px)' },{ transform:'translateY(-2px)' },{ transform:'none' }],{duration:160})
    }
  }

  const output = window.createEarOutput(interrupted => {
    if (!active || state.result) return
    reset()
    if (interrupted) label('声音中断','点开始练习再试一次')
    else label('音频未开启','请检查播放设备后重试')
  }, { latencyHint:'interactive' })

  function withKit(ready) {
    output.play(clock => {
      ctx = clock
      if (!bus) {
        bus = ctx.createGain()
        bus.connect(ctx.destination)
        kit = window.createRhythmKit(ctx,bus)
      }
      ready()
    })
    if (output.pending) label('开启声音','点重置可取消')
  }

  // Short lookahead avoids scheduling a whole song that cannot be stopped.
  function schedule() {
    const horizon = (ctx.currentTime + .2 - state.startAt) / state.interval
    const chart = state.chart
    // One click per quarter note in both 3/4 and 4/4. No clicks on subdivisions.
    while (state.nextTick <= horizon && state.nextTick < state.end) {
      const b = state.nextTick++
      const when = state.startAt + b * state.interval
      if (when < ctx.currentTime-.01) continue
      const strong = b % chart.meter[0] === 0
      if (b < 0) kit.tick(when,strong ? 'countStrong' : 'count')
      else kit.tick(when,strong ? 'strong' : 'beat')
    }
    // Always sound the written rhythm at its written lengths, so 打拍子 never
    // hides the score. Charts without pitches use one neutral note (B4).
    while (state.nextPitch < chart.notes.length && chart.notes[state.nextPitch] <= horizon) {
      const i = state.nextPitch++
      const when = state.startAt + chart.notes[i] * state.interval
      const midi = chart.pitches ? chart.pitches[i] : LEAD_MIDI
      if (when >= ctx.currentTime-.01) kit.lead(when,midi,chart.durations[i]*state.interval)
    }
    if (state.demo) {
      while (state.nextNote < state.notes.length && state.notes[state.nextNote].beat <= horizon) {
        const when = state.startAt + state.notes[state.nextNote++].beat * state.interval
        if (when >= ctx.currentTime-.01) kit.hit(when,'demo')
      }
    }
  }

  function silence() {
    if (output.pending) output.close()
    cancelAnimationFrame(frame)
    clearInterval(timer)
    clearTimeout(stopTimer)
    if (bus) {
      const previous = bus
      try {
        if (ctx.state !== 'closed') previous.gain.setTargetAtTime(0,ctx.currentTime,.003)
      } catch {}
      setTimeout(() => { try { previous.disconnect() } catch {} },24)
      kit = bus = null
    }
    down.clear()
    state.running = state.demo = false
    state.holding = null
    pad.classList.remove('pressed')
    lane.reset()
  }

  function draw() {
    lane.draw(state.chart,state.beat,state.notes,state.running,state.holding,state.spans)
    updateLengthProgress()
  }

  function reset() {
    silence()
    const chart = state.chart
    Object.assign(state, timing.plan(chart,mode.value), {
      beat:-.8, combo:0, maxCombo:0, score:0,
      counts:{perfect:0,good:0,miss:0,extra:0}, timing:[], broken:0,
      lastPulse:null, current:0, demoIndex:0, nextNote:0, nextPitch:0, result:null,
    })

    $('rhythmResult').hidden = true
    $('rhythmStage').hidden = pad.hidden = start.parentElement.hidden = false
    $('rhythmProgressFill').style.width = '0%'
    $('laneMode').textContent = '准备'
    $('pulseDots').replaceChildren(...Array.from({length:chart.meter[0]},(_,i)=>{
      const dot = document.createElement('i')
      dot.textContent = i+1
      return dot
    }))
    start.textContent = '开始练习'
    demo.textContent = '播放示范'
    label('对准圆环',instructions())
    if (!$('beatFallback').hidden) fallbackCanvas()
    updateBest()
    updateScores()
    if (active) {
      lane.resize()
      draw()
      markNote(0)
    }
  }

  function startRound(isDemo) {
    if (!active) return
    reset()
    withKit(() => countIn(isDemo))
  }

  function countIn(isDemo) {
    const beats = state.chart.meter[0]
    state.startAt = ctx.currentTime + .075 + beats*state.interval
    state.nextTick = -beats
    state.running = true
    state.demo = isDemo
    $('laneMode').textContent = '预备拍'
    label('准备',instructions())
    start.textContent = isDemo ? '开始练习' : '重新开始'
    demo.textContent = isDemo ? '停止示范' : '播放示范'
    updateScores()
    schedule()
    timer = setInterval(() => output.run(schedule),40)
    loop()
  }

  function currentBeat(stamp) {
    return (timing.audioTime(ctx,stamp) - state.startAt) / state.interval
  }

  function pulse() {
    const b = Math.floor(state.beat)
    if (state.lastPulse === b) return
    state.lastPulse = b
    const dots = $('pulseDots').children
    const inRange = b >= -dots.length && b < state.end
    for (let i=0;i<dots.length;i++) dots[i].classList.toggle('on', inRange && i === (b+dots.length)%dots.length)
    if (!inRange) return
    if (b < 0) {
      $('laneMode').textContent = '预备拍'
      label('预备 ' + (b+dots.length+1),state.demo ? '听示范，看圆环' : instructions())
    } else {
      $('laneMode').textContent = (state.demo ? '示范 ' : '') + '第 ' + (Math.floor(b/dots.length)+1) + ' 小节'
      if (b === 0 && !state.timing.length && !state.holding) label(state.demo ? '听示范' : '开始',instructions())
    }
  }

  function credit(kind,delta) {
    state.counts[kind]++
    state.timing.push(delta)
    state.combo++
    state.maxCombo = Math.max(state.maxCombo,state.combo)
    state.score = timing.points(state.counts)
    updateScores()
  }

  function endHold(beat) {
    const n = state.holding
    state.holding = null
    if (state.demo) return
    if (timing.offset(state,beat,n.beat+n.duration) < -timing.limit) {
      state.broken++
      state.counts.miss++
      state.combo = 0
      label('长按中断','提前松手，本音不得分','miss')
      updateScores()
    } else {
      credit(n.kind,n.delta)
      label('长按完成',n.kind === 'perfect' ? '+100' : '+50',n.kind)
    }
  }

  function expire(beat) {
    if (state.holding && beat >= state.holding.beat + state.holding.duration) endHold(beat)
    if (state.demo) return
    for (const n of state.notes) {
      if (timing.offset(state,beat,n.beat) <= timing.limit) break
      if (n.judged) continue
      n.judged = true
      n.missed = true
      state.counts.miss++
      state.combo = 0
      feedback('漏拍','跟准下一拍','miss')
      updateScores()
    }
  }

  function loop() {
    state.beat = currentBeat()
    pulse()
    const chart = state.chart
    while (state.current < chart.notes.length && chart.notes[state.current] <= state.beat) {
      markNote(state.current++)
    }
    expire(state.beat)
    if (state.demo) {
      while (state.demoIndex < state.notes.length && state.notes[state.demoIndex].beat <= state.beat) {
        const n = state.notes[state.demoIndex++]
        n.judged = true
        state.holding = n.hold ? n : null
        const unit = isPulse() ? '拍' : '个音'
        feedback(n.hold ? '长按 ' + n.duration + ' 拍' : '点按','第 ' + state.demoIndex + ' / ' + state.notes.length + ' ' + unit,'demo')
      }
    }

    $('rhythmProgressFill').style.width = Math.max(0, Math.min(100, state.beat/state.end*100))+'%'
    draw()
    if (state.beat >= state.end+.35) {
      if (state.demo) {
        reset()
        label('示范结束','点击开始练习，跟着打一次')
      } else finish()
    } else frame = requestAnimationFrame(loop)
  }

  // The target just before `next`, if it was already counted as 漏拍 and the
  // tap is closer to it than to `next`.
  function lateFor(beat,next) {
    const i = (next ? state.notes.indexOf(next) : state.notes.length) - 1
    const n = state.notes[i]
    if (!n?.missed || n.lateTapped) return null
    const late = timing.offset(state,beat,n.beat)
    const early = next ? -timing.offset(state,beat,next.beat) : Infinity
    return late < early ? n : null
  }

  function tap(source,stamp) {
    if (state.demo || state.result || output.pending) return
    if (!state.running) {
      if (source === 'Space') { begin(false); return }
      withKit(() => {
        kit.hit(ctx.currentTime,'good')
        feedback('试音','点开始练习后计分','good')
        draw()
        clearTimeout(stopTimer)
        stopTimer = setTimeout(() => { lane.reset(); draw() },250)
      })
      return
    }
    const beat = currentBeat(stamp)
    if (beat >= state.end) return
    expire(beat)
    // A tap never ends a hold; only release or the hold's end does (F6).
    // Only the next unplayed target can be hit. The windows never overlap,
    // even on the sixteenth notes of the fastest subdivision in the library.
    const n = state.notes.find(note => !note.judged)
    const delta = n ? timing.offset(state,beat,n.beat) : Infinity
    const kind = timing.judge(delta)
    if (kind === 'miss') {
      if (beat < 0) return
      // A late tap for a target that already counted as 漏拍 is not also 多敲 (F5).
      const late = lateFor(beat,n)
      if (late) {
        late.lateTapped = true
        kit.hit(ctx.currentTime,'empty')
        feedback('太晚','偏晚 ' + Math.round(timing.offset(state,beat,late.beat)) + ' ms，已算漏拍','miss')
        return
      }
      kit.hit(ctx.currentTime,'empty')
      state.counts.extra++
      state.combo = 0
      state.score = timing.points(state.counts)
      feedback('多敲 −' + timing.penalty,'每个圆点只敲一次','miss')
      updateScores()
      return
    }
    // Early taps sound on the target beat with the click; late taps sound now (F3).
    kit.hit(Math.max(ctx.currentTime,state.startAt+n.beat*state.interval),kind)
    n.judged = true
    if (n.hold) {
      state.holding = n
      state.holdSource = source
      n.kind = kind
      n.delta = delta
      feedback('长按 ' + n.duration + ' 拍','线尾进环再松手',kind)
      updateScores()
    } else {
      credit(kind,delta)
      const error = Math.round(Math.abs(delta))
      const hint = error <= 10 ? '正中拍点' : (delta < 0 ? '偏早 ' : '偏晚 ') + error + ' ms'
      feedback(kind === 'perfect' ? '精准 +100' : '命中 +50',hint,kind)
    }

    if (navigator.vibrate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      navigator.vibrate(kind === 'perfect' ? 14 : 8)
    }
  }

  function release(source,stamp) {
    down.delete(source)
    pad.classList.toggle('pressed',down.size > 0)
    if (state.demo || !state.holding || source !== state.holdSource) return
    endHold(currentBeat(stamp))
  }

  function press(source,stamp) {
    if (down.has(source) || state.demo || state.result || output.pending) return
    down.add(source)
    pad.classList.add('pressed')
    if (state.running) output.run(() => tap(source,stamp))
    else tap(source,stamp)
  }

  function finish() {
    silence()
    const summary = Object.assign(timing.result(state.counts),{
      chart:state.chart.name + (isPulse() ? ' · 打拍子' : ' · 跟谱敲'), chartId:state.chart.id, bpm:state.chart.bpm,
      maxCombo:state.maxCombo, mode:'rhythm', ts:Date.now()
    })
    state.result = summary
    if (summary.score > updateBest()) {
      try { localStorage.setItem(bestKey(),String(summary.score)) } catch {}
    }
    updateBest()
    $('rhythmGrade').className = 'grade grade-' + summary.grade
    $('rhythmGrade').textContent = summary.grade
    $('rhythmResultScore').textContent = summary.score
    for (const key of ['perfect','good','miss','extra','accuracy','maxCombo']) {
      $('rhythm'+key[0].toUpperCase()+key.slice(1)).textContent = summary[key] + (key==='accuracy'?'%':'')
    }
    const mean = state.timing.reduce((sum,value)=>sum+value,0)/Math.max(state.timing.length,1)
    $('rhythmAdvice').textContent = state.broken ? '有 ' + state.broken + ' 次长按提前松开。下次按到金色尾端过环。' :
      summary.extra ? '多敲 ' + summary.extra + ' 次，每次扣 ' + timing.penalty + ' 分。' + instructions() + '。' :
      !state.timing.length ? '先听示范，再试着让敲击和鼓点重合。' :
      Math.abs(mean)>25 ? '命中的音平均' + (mean<0?'偏早 ':'偏晚 ') + Math.round(Math.abs(mean)) + ' ms，下次稍微' + (mean<0?'晚':'早') + '一点。' :
      summary.miss ? '听一遍示范，留意漏掉的音。' : '每个音都跟上了，试试下一首。'
    $('rhythmResult').hidden = false
    pad.hidden = start.parentElement.hidden = $('rhythmStage').hidden = true
    $('retrySong').focus({preventScroll:true})
    onResult?.(summary)
  }

  // The SVG may render asynchronously. Center the cursor on the notehead,
  // ignoring the stem and any margin left by a short system.
  const score = $('vrvRhythmScore')
  const lengths = $('scoreLengths')
  let scoreNotes = []
  let lengthBars = []

  // Engraved note spacing is not linear in time. Align each guide to its
  // notehead and the following onset or barline, then divide it by beats.
  function layoutLengths() {
    lengthBars = []
    lengths.replaceChildren()
    if (!active || scoreNotes.length !== state.chart.notes.length || !state.spans.length) return
    const parent = score.getBoundingClientRect()
    const single = score.classList.contains('single')
    const bottom = single ? score.querySelector('.system').getBoundingClientRect().bottom : 0
    const center = note => {
      const box = (note.querySelector('.notehead') || note).getBoundingClientRect()
      return box.left + box.width/2
    }
    const fragment = document.createDocumentFragment()
    for (const span of state.spans) {
      const note = scoreNotes[span.index]
      const measure = note.closest('.measure')
      const staff = note.closest('.staff')
      if (!measure || !staff) continue
      const next = scoreNotes[span.index+1]
      const left = center(note)
      const right = next && measure.contains(next) ? center(next)
        : measure.querySelector('.barLine')?.getBoundingClientRect().left ?? staff.getBoundingClientRect().right
      const width = right-left-2
      if (width < 6) continue
      const top = Math.min((bottom || staff.getBoundingClientRect().bottom)-parent.top+3, parent.height-6)
      const bar = document.createElement('span')
      bar.className = 'scoreLength'
      bar.style.left = left-parent.left + 'px'
      bar.style.top = top + 'px'
      bar.style.width = width + 'px'
      bar.style.setProperty('--split',100/span.duration + '%')
      const text = span.duration + ' 拍'
      if (span.duration === 1.5) bar.classList.add('dotted')
      bar.textContent = text
      if (single && width >= 29 && parent.height-top >= 17) {
        bar.classList.add('caption')
      }
      fragment.append(bar)
      lengthBars.push({span,bar})
    }
    lengths.append(fragment)
    updateLengthProgress()
  }

  function updateLengthProgress() {
    for (const item of lengthBars) {
      const {span,bar} = item
      const progress = Math.max(0,Math.min(1,(state.beat-span.beat)/span.duration))
      if (progress === item.progress) continue
      item.progress = progress
      bar.style.setProperty('--elapsed',progress)
    }
  }

  function layoutScore() {
    const svg = score.querySelector('svg.definition-scale')
    if (!svg || !active) return
    scoreNotes = Array.from(score.querySelectorAll('g.note'))
    const single = score.querySelectorAll('g.system').length === 1
    score.classList.toggle('single',single)
    if (single) {
      const box = svg.getBBox()
      // Verovio includes a large blank text box above the tempo glyph.
      const staff = svg.querySelector('.staff').getBBox()
      const extra = state.spans.length ? 390 : 0
      if (box.width) svg.setAttribute('viewBox',[box.x-260,box.y+box.height-staff.height-440,box.width+520,staff.height+600+extra].join(' '))
    }
    layoutLengths()
    markNote(Math.max(0,state.current-1))
  }

  function markNote(index) {
    const note = scoreNotes[index]
    if (!note) return
    score.querySelector('.current')?.classList.remove('current')
    note.classList.add('current')
    const bounds = (note.querySelector('.notehead') || note).getBoundingClientRect()
    const wrap = $('vrvRhythm')
    const parent = wrap.getBoundingClientRect()
    const ring = $('vrvRhythmRing')
    const top = bounds.top + bounds.height/2 - parent.top
    ring.hidden = false
    ring.style.left = bounds.left + bounds.width/2 - parent.left + wrap.scrollLeft + 'px'
    ring.style.top = top + wrap.scrollTop + 'px'
    const below = state.chart.durations[index] > 1 ? 36 : 14
    if (top < 14 || top > parent.height-below) wrap.scrollTop += top-parent.height/2
  }

  function chooseChart(chart) {
    scoreNotes = []
    lengths.replaceChildren()
    lengthBars = []
    state.chart = chart
    chartSelect.value = chart.id
    for (const el of $('rhythmCharts').children) el.setAttribute('aria-pressed',String(el.dataset.id === chart.id))
    $('chartTitle').textContent = chart.name
    $('chartMeta').textContent = chart.bpm + ' BPM  ·  ' + chart.meter.join('/') + '  ·  ' + chart.level
    reset()
    $('vrvRhythm').hidden = false
    $('beatFallback').hidden = true
    $('vrvRhythm').scrollTop = 0
    if (window.ScoreXML?.['chart:'+chart.id]) window.SolfegeScoreEngine.render('chart:'+chart.id,'rhythm')
    else fallbackCanvas()
  }

  function fallbackCanvas() {
    $('vrvRhythm').hidden = true
    const fallback = $('beatFallback')
    fallback.hidden = false
    fallback.textContent = '敲击位置（拍）  ' + state.notes.map(note => note.beat+1).join(' · ')
  }

  function bindInputs() {
    for (const target of [pad,canvas]) {
      target.addEventListener('pointerdown',e => {
        if (e.button !== 0) return
        e.preventDefault()
        target.setPointerCapture(e.pointerId)
        press(e.pointerId,e.timeStamp)
      })
      for (const name of ['pointerup','pointercancel','lostpointercapture']) {
        target.addEventListener(name,e => release(e.pointerId,e.timeStamp))
      }
      target.addEventListener('contextmenu',e=>e.preventDefault())
    }
    pad.onclick = e => { if (e.detail === 0) { press('assist'); release('assist') } }
    window.addEventListener('keydown',e => {
      if (!active || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey ||
          !keys.includes(e.code) || e.target.closest('input,select,textarea,[contenteditable]')) return
      if (e.code === 'Space' && e.target.closest('button,[role=button]') && e.target !== pad) return
      e.preventDefault()
      if (e.repeat) return
      if (!state.running && !state.result && e.code === 'Space' && e.target !== pad) begin(false)
      else press(e.code,e.timeStamp)
    })
    window.addEventListener('keyup',e => { if (active && keys.includes(e.code)) release(e.code,e.timeStamp) })
    window.addEventListener('blur',() => { for (const source of down) release(source) })
    function leave() {
      if (!active) return
      if (state.running || output.pending) { reset(); label('练习已停止','回到页面后可重新开始') }
      else silence()
      output.close()
    }
    document.addEventListener('visibilitychange',() => { if (document.hidden) leave() })
    window.addEventListener('pagehide',leave)
    const resize = new ResizeObserver(() => {
      if (active && !state.result) { lane.resize(); draw() }
    })
    resize.observe(canvas)
    new ResizeObserver(() => {
      layoutLengths()
      if (active) markNote(Math.max(0,state.current-1))
    }).observe(score)
    new MutationObserver(layoutScore).observe(score,{ childList:true })
  }

  function begin(isDemo) {
    startRound(isDemo)
    pad.focus({preventScroll:true})
    if (start.getBoundingClientRect().bottom > innerHeight) panel.scrollIntoView({block:'end'})
  }

  function attach(opts) {
    onResult = opts.onResult
    $('chartTotal').textContent = R.CHARTS.length + ' 首'
    R.CHARTS.forEach((chart,index) => {
      const row = document.createElement('button')
      row.dataset.id = chart.id
      row.className = 'chart'
      row.innerHTML = '<i>' + String(index+1).padStart(2,'0') + '</i><span>' + chart.name +
        '<small>' + chart.level + ' · ' + chart.bpm + ' BPM</small></span>'
      row.onclick = () => chooseChart(chart)
      $('rhythmCharts').append(row)
      chartSelect.add(new Option(chart.name,chart.id))
    })
    mode.onchange = reset
    chartSelect.onchange = () => chooseChart(R.CHARTS[chartSelect.selectedIndex])
    start.onclick = $('retrySong').onclick = () => begin(false)
    demo.onclick = () => state.demo ? reset() : begin(true)
    $('btnRhythmReset').onclick = reset
    $('backToSong').onclick = () => { reset(); start.focus() }
    bindInputs()
  }

  function activate() {
    if (active) return
    active = true
    chooseChart(state.chart)
  }
  function deactivate() {
    if (!active) return
    active = false
    silence()
    output.close()
  }
  return { attach, activate, deactivate, debug:{state, fallbackCanvas} }
})()
