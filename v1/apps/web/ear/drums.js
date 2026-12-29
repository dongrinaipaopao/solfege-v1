/*
 * 乐理闯关 · 视唱练耳节奏游戏：打击感音色（浏览器原生 JS，可整段内联）
 *
 * v1 的 iframe 内联调用：
 *   var kit = window.createRhythmKit(audioContext, roundGainNode)
 *   kit.hit(ctxTime, 'perfect' | 'good' | 'empty' | 'demo')
 *   kit.tick(ctxTime, 'countStrong' | 'count' | 'strong' | 'beat' | 'sub')
 *   kit.lead(ctxTime, midi, seconds)
 *
 * 约定：
 * - 只有传入的 output 是出口：所有 BufferSource / Oscillator 都直接或经自己的 Gain 连到它，
 *   不操作 ctx 状态，不注册全局事件，节拍调度由 rhythm.js 负责；
 *   time 一律是 ctx 时间轴上的绝对秒数（过去的时间按 ctx.currentTime 处理）。
 * - 建 kit 时就把鼓击与拍点预合成成短 AudioBuffer，触发时只 new 一个 BufferSource 并
 *   start(time)，没有合成开销、没有网络与外部采样，离线可用。
 * - 峰值：hit 约 0.5（空击刻意做轻，0.22；示范音 0.45）、tick < 0.25、lead < 0.2。
 * - 每个 buffer 首尾都有起音/收尾渐变；短音提前收尾也走增益斜坡，不产生爆音。
 * - 旋律音按 midi 懒合成并缓存（每个 ctx 一份），长音额外补一层很轻的正弦延音。
 */
;(function () {
  'use strict'

  var LEAD_SECONDS = 0.9
  var LEAD_PEAK = 0.14
  var LEAD_PAD_GAIN = 0.045
  var NOTE_LOW = 24
  var NOTE_HIGH = 96

  /* ---------- 基础工具 ---------- */

  function attackAt(t, seconds) {
    return t < seconds ? t / seconds : 1
  }

  function makeBuffer(ctx, seconds, render) {
    var rate = ctx.sampleRate
    var length = Math.max(1, Math.ceil(seconds * rate))
    var buffer = ctx.createBuffer(1, length, rate)
    var data = buffer.getChannelData(0)
    for (var i = 0; i < length; i += 1) {
      data[i] = render(i / rate)
    }
    return buffer
  }

  /** 把整段缩放到目标峰值：保证「约 0.5 / < 0.25 / < 0.2」是可验证的数值而不是感觉。 */
  function normalize(buffer, peak) {
    var data = buffer.getChannelData(0)
    var max = 0
    var i
    for (i = 0; i < data.length; i += 1) {
      var value = data[i] < 0 ? -data[i] : data[i]
      if (value > max) max = value
    }
    if (!(max > 0)) return buffer
    var scale = peak / max
    for (i = 0; i < data.length; i += 1) {
      data[i] *= scale
    }
    return buffer
  }

  /** 末尾线性收到 0，避免 buffer 结束处残留振幅造成「咔」声。 */
  function fadeTail(buffer, seconds) {
    var data = buffer.getChannelData(0)
    var frames = Math.min(data.length, Math.max(1, Math.round(seconds * buffer.sampleRate)))
    var start = data.length - frames
    for (var i = 0; i < frames; i += 1) {
      data[start + i] *= 1 - (i + 1) / frames
    }
    return buffer
  }

  function noise() {
    return Math.random() * 2 - 1
  }

  /* ---------- 鼓击：饱满、有弹性，低频紧凑 + 中频敲击 + 短瞬态 ---------- */

  function buildHit(ctx, kind) {
    var rate = ctx.sampleRate
    var seconds = kind === 'empty' ? 0.16 : kind === 'demo' ? 0.34 : 0.26
    var lowPhase = 0
    var buffer = makeBuffer(ctx, seconds, function (t) {
      var out
      if (kind === 'demo') {
        // 示范目标音：木琴/马林巴，音高清楚，好和「自己打的」区分开。
        out =
          Math.sin(2 * Math.PI * 740 * t) * Math.exp(-t / 0.14) +
          0.35 * Math.sin(2 * Math.PI * 1480 * t) * Math.exp(-t / 0.07) +
          0.12 * Math.sin(2 * Math.PI * 2220 * t) * Math.exp(-t / 0.04) +
          noise() * Math.exp(-t / 0.004) * 0.2
        return out * attackAt(t, 0.002)
      }
      if (kind === 'empty') {
        // 空击：只有一层很轻的「呼」和一点低频，提示没打中但不打击人。
        out =
          Math.sin(2 * Math.PI * 95 * t) * Math.exp(-t / 0.05) +
          noise() * Math.exp(-t / 0.014) * 0.5
        return out * attackAt(t, 0.001)
      }
      // 低频：130→52Hz 的快速下滑，衰减 85ms，紧凑不轰头。
      var sweep = 52 + 118 * Math.exp(-t / 0.024)
      lowPhase += (2 * Math.PI * sweep) / rate
      // 中频敲击：1.08kHz 与 1.62kHz 的短促木质敲击。
      var stick =
        Math.sin(2 * Math.PI * 1080 * t) * Math.exp(-t / 0.013) * 0.42 +
        Math.sin(2 * Math.PI * 1620 * t) * Math.exp(-t / 0.01) * 0.2
      // 瞬态：几毫秒白噪，给「打上去」的锐利边缘。
      var click = noise() * Math.exp(-t / 0.0035) * (kind === 'perfect' ? 0.7 : 0.55)
      out = Math.sin(lowPhase) * Math.exp(-t / 0.085) * 0.95 + click + stick
      if (kind === 'perfect') {
        // 完美：叠一点 2.3k/3.1k 的亮色，量很小，盖不住伴奏也不刺耳。
        out +=
          (0.5 * Math.sin(2 * Math.PI * 2350 * t) + 0.25 * Math.sin(2 * Math.PI * 3130 * t)) *
          Math.exp(-t / 0.05) *
          0.32
      }
      return out * attackAt(t, 0.0012)
    })
    var peak = kind === 'empty' ? 0.22 : kind === 'demo' ? 0.45 : 0.5
    return normalize(fadeTail(buffer, 0.012), peak)
  }

  /* ---------- 拍点：和鼓击分层，用音高与长度区分主次 ---------- */

  function buildTick(ctx, kind) {
    var seconds = kind === 'strong' ? 0.16 : kind === 'countStrong' ? 0.13 : 0.11
    var buffer = makeBuffer(ctx, seconds, function (t) {
      var out
      if (kind === 'countStrong') {
        // 预备线强拍：高音木鱼 + 一点低频托底，最醒目的提示。
        out =
          Math.sin(2 * Math.PI * 1900 * t) * Math.exp(-t / 0.024) +
          0.45 * Math.sin(2 * Math.PI * 2600 * t) * Math.exp(-t / 0.014) +
          0.22 * Math.sin(2 * Math.PI * 330 * t) * Math.exp(-t / 0.05) +
          noise() * Math.exp(-t / 0.0025) * 0.35
      } else if (kind === 'count') {
        // 预备线弱拍：同一族的高音，短一点、软一点。
        out =
          0.8 * Math.sin(2 * Math.PI * 1500 * t) * Math.exp(-t / 0.016) +
          0.3 * Math.sin(2 * Math.PI * 2100 * t) * Math.exp(-t / 0.009) +
          noise() * Math.exp(-t / 0.002) * 0.18
      } else if (kind === 'strong') {
        // 正拍重音：中音「托」，带一点 180Hz 的实体感。
        out =
          Math.sin(2 * Math.PI * 880 * t) * Math.exp(-t / 0.032) +
          0.4 * Math.sin(2 * Math.PI * 1320 * t) * Math.exp(-t / 0.018) +
          0.3 * Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t / 0.06) +
          noise() * Math.exp(-t / 0.003) * 0.2
      } else if (kind === 'sub') {
        // 细分：极短的高音轻响，只提示位置，不抢拍。
        out =
          0.7 * Math.sin(2 * Math.PI * 2400 * t) * Math.exp(-t / 0.007) +
          noise() * Math.exp(-t / 0.0012) * 0.08
      } else {
        // beat：普通拍，闷一点的中音「哒」。
        out =
          0.85 * Math.sin(2 * Math.PI * 700 * t) * Math.exp(-t / 0.018) +
          0.15 * Math.sin(2 * Math.PI * 1050 * t) * Math.exp(-t / 0.01) +
          noise() * Math.exp(-t / 0.0018) * 0.1
      }
      return out * attackAt(t, 0.0008)
    })
    var peaks = { countStrong: 0.22, count: 0.14, strong: 0.2, beat: 0.12, sub: 0.07 }
    return normalize(fadeTail(buffer, 0.01), peaks[kind] || 0.12)
  }

  /* ---------- 旋律：轻柔钢琴/木琴，用于带音高的曲目 ---------- */

  function frequencyOf(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12)
  }

  function buildLead(ctx, midi) {
    var rate = ctx.sampleRate
    var base = frequencyOf(midi)
    // [倍频, 振幅, 衰减秒]：泛音越高衰减越快，整体像敲击后自然衰减的键盘/木琴。
    var partials = [
      [1, 1, 0.45],
      [2, 0.42, 0.26],
      [3, 0.18, 0.16],
      [4, 0.08, 0.1]
    ]
    var buffer = makeBuffer(ctx, LEAD_SECONDS, function (t) {
      var out = 0
      for (var i = 0; i < partials.length; i += 1) {
        var hz = base * partials[i][0]
        if (hz > rate * 0.45) continue // 高音区跳过会越过奈奎斯特的泛音
        out += partials[i][1] * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / partials[i][2])
      }
      out += noise() * Math.exp(-t / 0.0025) * 0.08 // 极轻的槌头
      return out * attackAt(t, 0.004)
    })
    return normalize(fadeTail(buffer, 0.06), LEAD_PEAK)
  }

  /* ---------- 每个 AudioContext 一份预合成缓存 ---------- */

  var kits = new WeakMap()

  function kitFor(ctx) {
    var kit = kits.get(ctx)
    if (kit) return kit
    kit = { hits: {}, ticks: {}, notes: {} }
    try {
      kit.hits.perfect = buildHit(ctx, 'perfect')
      kit.hits.good = buildHit(ctx, 'good')
      kit.hits.empty = buildHit(ctx, 'empty')
      kit.hits.demo = buildHit(ctx, 'demo')
      kit.ticks.countStrong = buildTick(ctx, 'countStrong')
      kit.ticks.count = buildTick(ctx, 'count')
      kit.ticks.strong = buildTick(ctx, 'strong')
      kit.ticks.beat = buildTick(ctx, 'beat')
      kit.ticks.sub = buildTick(ctx, 'sub')
    } catch (error) {
      // 环境缺 AudioBuffer 等能力时保持静音：宁可不响，也别在闯关里抛错。
    }
    kits.set(ctx, kit)
    return kit
  }

  function noteBuffer(ctx, kit, midi) {
    var key = 'n' + midi
    if (kit.notes[key]) return kit.notes[key]
    var buffer = null
    try {
      buffer = buildLead(ctx, midi)
    } catch (error) {
      buffer = null
    }
    kit.notes[key] = buffer
    return buffer
  }

  /* ---------- 播放 ---------- */

  function safeTime(ctx, time) {
    var at = Number(time)
    if (!isFinite(at)) return ctx.currentTime
    // 迟到的时间交给浏览器「立刻播」，但增益包络必须从现在开始算。
    return at > ctx.currentTime ? at : ctx.currentTime
  }

  function startBuffer(ctx, output, buffer, time, rate) {
    var source = ctx.createBufferSource()
    source.buffer = buffer
    if (rate && rate !== 1) source.playbackRate.value = rate
    source.connect(output)
    source.start(safeTime(ctx, time))
  }

  function silence() {
    return { hit: function () {}, tick: function () {}, lead: function () {} }
  }

  function unsupported(ctx, output) {
    return !ctx || !output || typeof ctx.createBufferSource !== 'function'
  }

  /* ---------- 对外接口 ---------- */

  function createRhythmKit(ctx, output) {
    // 上下文还没建好（或环境不支持 WebAudio）时静默返回，主控不必额外判空。
    if (unsupported(ctx, output)) return silence()
    var kit = kitFor(ctx)

    function hit(time, kind) {
      var buffer = kit.hits[kind] || kit.hits.good
      if (!buffer) return
      // 每次微调播放速度，避免连续同一种击打听起来像机器（示范音保持原调）。
      var rate = kind === 'demo' ? 1 : 0.97 + Math.random() * 0.06
      startBuffer(ctx, output, buffer, time, rate)
    }

    function tick(time, kind) {
      var buffer = kit.ticks[kind] || kit.ticks.beat
      if (!buffer) return
      // 拍点是时间参照，不做随机化。
      startBuffer(ctx, output, buffer, time, 1)
    }

    function lead(time, midi, durationSeconds) {
      var note = Math.round(Number(midi))
      if (!isFinite(note)) note = 60
      if (note < NOTE_LOW) note = NOTE_LOW
      if (note > NOTE_HIGH) note = NOTE_HIGH
      var buffer = noteBuffer(ctx, kit, note)
      if (!buffer) return

      var seconds = Number(durationSeconds)
      if (!isFinite(seconds) || seconds <= 0) seconds = LEAD_SECONDS
      var start = safeTime(ctx, time)
      var end = start + seconds
      var tail = seconds < LEAD_SECONDS ? seconds : LEAD_SECONDS

      var source = ctx.createBufferSource()
      source.buffer = buffer
      var amp = ctx.createGain()
      amp.gain.setValueAtTime(1, start)
      source.connect(amp)
      amp.connect(output)
      if (tail < LEAD_SECONDS - 0.01) {
        // 音符还没自然衰减完就结束：提前 70ms 收尾，不硬切。
        var releaseStart = Math.max(start + 0.02, start + tail - 0.07)
        amp.gain.setValueAtTime(1, releaseStart)
        amp.gain.linearRampToValueAtTime(0.0001, start + tail)
        source.start(start)
        source.stop(start + tail + 0.01)
      } else {
        source.start(start)
      }

      if (seconds > LEAD_SECONDS * 0.7) {
        // 长音：垫一层很轻的同音正弦，补住击打声衰减后的空白，整体仍 < 0.2。
        var pad = ctx.createOscillator()
        var padAmp = ctx.createGain()
        pad.type = 'sine'
        pad.frequency.value = frequencyOf(note)
        pad.connect(padAmp)
        padAmp.connect(output)
        padAmp.gain.setValueAtTime(0.0001, start)
        padAmp.gain.linearRampToValueAtTime(LEAD_PAD_GAIN, start + 0.09)
        padAmp.gain.setValueAtTime(LEAD_PAD_GAIN, end - 0.16)
        padAmp.gain.linearRampToValueAtTime(0.0001, end)
        pad.start(start)
        pad.stop(end + 0.02)
      }
    }

    return { hit: hit, tick: tick, lead: lead }
  }

  var root = typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this
  root.createRhythmKit = createRhythmKit
})()
