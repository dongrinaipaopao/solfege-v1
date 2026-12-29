/* 节奏游戏（音游式）：谱面下落 + 单键打击 + 角色打拍 + 进度条 */
(function (root) {
  'use strict';

  var R = root.SolfegeRhythm;
  var $ = function (id) { return document.getElementById(id); };

  var C = {
    canvas: null,
    ctx2d: null,
    ctx: null,
    noiseBuf: null,
    chart: R.CHARTS[0],
    notes: [],
    startAt: 0,
    running: false,
    raf: 0,
    t: -4000,
    beatSec: 0.6,
    combo: 0,
    maxCombo: 0,
    counts: { perfect: 0, good: 0, miss: 0 },
    score: 0,
    effects: [],
    hits: [],
    lastBeat: -99,
    active: false,
    result: null,
    demo: false,
    holding: null,
    holdUntil: 0,
    onResult: null,
    timers: [],
    countInSec: 2.4
  };

  var CHARA = { idle: 0, act: 0 };
  function charFrames() {
    return root.CharAssets || { idle: [], happy: [], shy: [] };
  }
  function setCharFrame(list, i) {
    var img = $('rhythmCharImg');
    if (img && list && list[i]) img.src = list[i];
  }
  function stopCharAnim() {
    if (CHARA.idle) { clearInterval(CHARA.idle); CHARA.idle = 0; }
    if (CHARA.act) { clearInterval(CHARA.act); CHARA.act = 0; }
  }
  function startCharIdle() {
    stopCharAnim();
    var A = charFrames();
    if (!A.idle || !A.idle.length) return;
    setCharFrame(A.idle, 0);
    if (A.idle.length <= 1) return;
    var i = 0;
    CHARA.idle = setInterval(function () {
      i = (i + 1) % A.idle.length;
      setCharFrame(A.idle, i);
    }, 300);
  }
  function playCharAnim(key) {
    var A = charFrames();
    if (!A[key] || !A[key].length) return;
    stopCharAnim();
    var i = 0;
    setCharFrame(A[key], 0);
    CHARA.act = setInterval(function () {
      i++;
      if (i >= A[key].length) {
        clearInterval(CHARA.act);
        CHARA.act = 0;
        startCharIdle();
        return;
      }
      setCharFrame(A[key], i);
    }, 120);
  }

  var APPROACH_MS = 1700;
  var TAIL_MS = 1200;
  var HIT_SOUND_MS = 60;

  /* ---------------- 音频合成 ---------------- */
  function ensureCtx() {
    if (!C.ctx || C.ctx.state === 'closed') {
      C.ctx = new (root.AudioContext || root.webkitAudioContext)();
    }
    if (C.ctx.state === 'suspended') C.ctx.resume();
    // 声音从 WebAudio 到扬声器有输出延迟：画面/判定按“听到的时刻”对齐
    var lat = C.ctx.outputLatency || C.ctx.baseLatency || 0;
    C.latencyMs = Math.max(0, Math.min(0.12, lat)) * 1000;
    if (!C.noiseBuf) {
      var len = Math.floor(C.ctx.sampleRate * 0.25);
      C.noiseBuf = C.ctx.createBuffer(1, len, C.ctx.sampleRate);
      var d = C.noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return C.ctx;
  }

  function nowMs() {
    if (!C.ctx || !C.startAt) return 0;
    return (C.ctx.currentTime - C.startAt) * 1000 - (C.latencyMs || 0);
  }

  function env(gain, t, peak, dur) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function kick(t) {
    var ctx = C.ctx;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.1);
    env(g, t, 0.5, 0.18);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.2);
  }

  function snare(t) {
    var ctx = C.ctx;
    var src = ctx.createBufferSource();
    src.buffer = C.noiseBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.8;
    var g = ctx.createGain();
    env(g, t, 0.25, 0.12);
    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.15);
  }

  function hat(t) {
    var ctx = C.ctx;
    var src = ctx.createBufferSource();
    src.buffer = C.noiseBuf;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    var g = ctx.createGain();
    env(g, t, 0.08, 0.04);
    src.connect(hp);
    hp.connect(g);
    g.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.06);
  }

  function hitSound(strength) {
    var ctx = C.ctx;
    if (!ctx) return;
    var t = ctx.currentTime;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = 1200 + (strength || 0) * 200;
    env(g, t, 0.16, HIT_SOUND_MS / 1000);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.08);
  }

  function leadTone(midi, at, dur) {
    if (!C.ctx) return;
    var t = at;
    var f = 440 * Math.pow(2, (midi - 69) / 12);
    var o1 = C.ctx.createOscillator();
    var o2 = C.ctx.createOscillator();
    var g = C.ctx.createGain();
    o1.type = 'triangle';
    o2.type = 'sine';
    o1.frequency.value = f;
    o2.frequency.value = f * 2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.2, dur * 0.9));
    o1.connect(g);
    o2.connect(g);
    g.connect(C.ctx.destination);
    o1.start(t); o2.start(t);
    o1.stop(t + Math.max(0.25, dur) + 0.05);
    o2.stop(t + Math.max(0.25, dur) + 0.05);
  }

  function countClick(t, strong) {
    var ctx = C.ctx;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = strong ? 1600 : 1000;
    env(g, t, strong ? 0.16 : 0.08, 0.05);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }

  function scheduleBacking() {
    var ctx = C.ctx;
    var beatSec = C.beatSec;
    var totalBeats = lastNoteEnd() + 4;
    var t0 = C.startAt;

    // 预备拍 4 下
    for (var i = 0; i < 4; i++) {
      countClick(t0 - (4 - i) * beatSec, i === 0);
    }
    var isMelody = !!C.chart.pitches;
    // 旋律谱：先排主旋律
    if (isMelody) {
      C.chart.pitches.forEach(function (m, i) {
        var when = C.chart.notes[i] * beatSec;
        var dur = (C.chart.durations ? C.chart.durations[i] : 1) * beatSec;
        if (t0 + when >= ctx.currentTime) leadTone(m, t0 + when, dur);
      });
    }
    // 伴奏：底鼓 + 军鼓 + 踩镲（旋律谱轻一点）
    for (var b = 0; b <= totalBeats; b += 0.5) {
      var tb = t0 + b * beatSec;
      if (tb < ctx.currentTime) continue;
      var whole = Math.round(b);
      if (Math.abs(b - whole) < 1e-6) {
        if (whole % 4 === 0) kick(tb);
        if (!isMelody && (whole % 4 === 2 || whole % 4 === 1)) snare(tb);
      } else if (!isMelody) {
        hat(tb);
      }
    }
  }

  /* ---------------- 谱面 ---------------- */
  function lastNoteEnd() {
    var beats = C.chart.notes;
    var durs = C.chart.durations || beats.map(function () { return 1; });
    var end = 0;
    for (var i = 0; i < beats.length; i++) end = Math.max(end, beats[i] + (durs[i] || 1));
    return end;
  }

  function durationMs() {
    return lastNoteEnd() * (60000 / C.chart.bpm);
  }

  function noteTimes() {
    var beatMs = 60000 / C.chart.bpm;
    return C.chart.notes.map(function (b) { return b * beatMs; });
  }

  /* ---------------- 渲染 ---------------- */
  function resizeCanvas() {
    var cv = $('rhythmCanvas');
    if (!cv) return;
    var dpr = root.devicePixelRatio || 1;
    var w = cv.clientWidth || 320;
    var h = cv.clientHeight || 220;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    C.canvas = cv;
    C.ctx2d = cv.getContext('2d');
    C.ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    C.w = w;
    C.h = h;
  }

  /** 上方五线谱：纸面风格 + 自动滚动 + 谱号/拍号/小节线/时值/播放指针 */
  function drawPattern() {
    var cv = $('rhythmPattern');
    if (!cv) return;
    var dpr = root.devicePixelRatio || 1;
    var w = cv.clientWidth || 320;
    var h = cv.clientHeight || 100;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 纸面底色
    ctx.fillStyle = '#fbf9f2';
    ctx.fillRect(0, 0, w, h);

    var chart = C.chart;
    var meter = chart.meter || [4, 4];
    var beatsPerBar = meter[0];
    var beatMs = 60000 / chart.bpm;
    var endBeat = lastNoteEnd();
    var totalBars = Math.ceil(endBeat / beatsPerBar);
    var displayBeats = totalBars * beatsPerBar;
    var showBeats = Math.min(displayBeats, beatsPerBar * 2);
    var beatNow = C.t / beatMs;
    var viewStart = 0;
    if (displayBeats > showBeats) {
      viewStart = Math.max(0, Math.min(displayBeats - showBeats, beatNow - showBeats * 0.35));
    }
    var left = 96, right = w - 18;
    var xOf = function (b) { return left + ((b - viewStart) / showBeats) * (right - left); };
    var NOTE_OFF = 7, BAR_OFF = -4;
    var nX = function (b) { return xOf(b) + NOTE_OFF; };
    var barX = function (b) { return xOf(b) + BAR_OFF; };
    var visible = function (b) { return b >= viewStart - 0.6 && b <= viewStart + showBeats + 0.6; };

    var gap = 8;
    var top = 36;
    var lines = [top, top + gap, top + 2 * gap, top + 3 * gap, top + 4 * gap];
    var yLine = lines[2];
    var stemEnd = yLine + 22;
    var stemXOff = -5.2;

    // 标题
    ctx.fillStyle = '#7a7568';
    ctx.font = '10px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('五线谱 · ' + meter[0] + '/' + meter[1] + ' · ♩=' + chart.bpm + ' · ' + chart.name, 8, 12);

    // 五线
    ctx.strokeStyle = '#b3ada0';
    ctx.lineWidth = 1;
    lines.forEach(function (y) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(w - 8, y);
      ctx.stroke();
    });

    // 高音谱号
    ctx.fillStyle = '#2b2b2b';
    ctx.font = '76px "Times New Roman", "Apple Symbols", serif';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('𝄞', 10, lines[4] + 7);

    // 拍号
    ctx.font = '700 15px "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(meter[0]), 64, lines[2] - 2);
    ctx.fillText(String(meter[1]), 64, lines[4] + 2);

    // 当前小节高亮
    if (C.t >= -4000) {
      var mIdx = Math.max(0, Math.floor(Math.max(0, beatNow) / beatsPerBar));
      var hx1 = Math.max(left - 4, barX(mIdx * beatsPerBar));
      var hx2 = Math.min(right + 4, barX((mIdx + 1) * beatsPerBar));
      if (hx2 > hx1) {
        ctx.fillStyle = 'rgba(255,205,80,0.28)';
        ctx.fillRect(hx1, lines[0] - 4, hx2 - hx1, lines[4] - lines[0] + 8);
      }
    }

    // 小节线 + 小节号（只画可见的）
    ctx.font = '9px -apple-system, "PingFang SC", sans-serif';
    for (var m = 1; m <= totalBars; m++) {
      var mb = m * beatsPerBar;
      if (!visible(mb)) continue;
      var bx = barX(mb);
      var isLast = m === totalBars;
      ctx.strokeStyle = '#2b2b2b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx, lines[0] - 2);
      ctx.lineTo(bx, lines[4] + 2);
      ctx.stroke();
      if (isLast) {
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx + 5, lines[0] - 2);
        ctx.lineTo(bx + 5, lines[4] + 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#8a8578';
      ctx.textAlign = 'left';
      var nb = (m - 1) * beatsPerBar;
      if (visible(nb)) ctx.fillText(String(m), barX(nb) + 6, lines[0] - 6);
    }

    // 音符
    var beats = chart.notes;
    var durs = chart.durations || beats.map(function () { return 1; });
    var notes = C.notes.length ? C.notes : beats.map(function (b, i) {
      return {
        beat: b, time: b * beatMs, judged: false, judge: null,
        pitch: chart.pitches ? chart.pitches[i] : null
      };
    });

    var beamed = {};
    for (var i = 0; i + 1 < beats.length; i++) {
      if (Math.abs(durs[i] - 0.5) < 1e-6 && Math.abs(durs[i + 1] - 0.5) < 1e-6 &&
          Math.floor(beats[i]) === Math.floor(beats[i + 1]) &&
          Math.abs(beats[i + 1] - beats[i] - 0.5) < 1e-6) {
        beamed[i] = true;
        beamed[i + 1] = true;
      }
    }

    function noteColor(n) {
      if (C.demo) {
        if (n.demoHit) return '#1f9d55';
        if (Math.abs(n.time - C.t) <= R.GOOD_MS) return '#d97706';
        if (n.time < C.t) return '#a8a294';
        return '#222222';
      }
      if (n.judged) return n.judge === 'miss' ? '#b9b3a3' : '#1f9d55';
      if (C.t >= 0 && Math.abs(n.time - C.t) <= R.GOOD_MS) return '#d97706';
      if (C.t >= 0 && n.time < C.t) return '#a8a294';
      return '#222222';
    }

    // 音高 → 五线谱位置（E4 为底线，全音阶每步半格）
    var isMelody = !!(chart.pitches && chart.pitches.length);
    var e4Step = R.diatonicIndex(64);
    var stepH = gap / 2;
    function yOfMidi(midi) { return lines[4] - (R.diatonicIndex(midi) - e4Step) * stepH; }
    function headY(n) { return (isMelody && n.pitch) ? yOfMidi(n.pitch) : yLine; }
    function isUp(n) { if (!isMelody) return false; return R.diatonicIndex(n.pitch) < R.diatonicIndex(71); }
    function stemXOf(n, x) { return x + (isUp(n) ? 5.2 : -5.2); }
    function tipY(n) { var y = headY(n); return y + (isUp(n) ? -22 : 22); }
    // 同一组八分音符用统一符干方向 + 统一梁高，梁保持水平
    var beamY = {};
    var forcedUp = {};
    for (var pb = 0; pb + 1 < beats.length; pb++) {
      if (beamed[pb] && Math.abs(durs[pb] - 0.5) < 1e-6 && Math.abs(durs[pb + 1] - 0.5) < 1e-6 &&
          Math.floor(beats[pb]) === Math.floor(beats[pb + 1])) {
        var avgStep = (R.diatonicIndex(notes[pb].pitch) + R.diatonicIndex(notes[pb + 1].pitch)) / 2;
        var upCommon = !isMelody ? false : avgStep < R.diatonicIndex(71);
        forcedUp[pb] = upCommon;
        forcedUp[pb + 1] = upCommon;
        var ty1 = headY(notes[pb]) + (upCommon ? -22 : 22);
        var ty2 = headY(notes[pb + 1]) + (upCommon ? -22 : 22);
        beamY[pb] = (ty1 + ty2) / 2;
        beamY[pb + 1] = beamY[pb];
      }
    }

    notes.forEach(function (n, idx) {
      if (!visible(n.beat)) return;
      var x = nX(n.beat);
      var dur = durs[idx] || 1;
      var color = noteColor(n);
      var open = dur >= 2;
      var whole = dur >= 4;
      var y = headY(n);
      var up = forcedUp[idx] != null ? forcedUp[idx] : isUp(n);
      var stemX = x + (up ? 5.2 : -5.2);
      var tip = beamY[idx] != null ? beamY[idx] : y + (up ? -22 : 22);

      // 加线（超出五线）
      if (isMelody) {
        ctx.strokeStyle = '#b3ada0';
        ctx.lineWidth = 1;
        if (y > lines[4] + 0.5) {
          for (var ly = lines[4] + gap; ly <= y + 0.2; ly += gap) {
            ctx.beginPath(); ctx.moveTo(x - 7, ly); ctx.lineTo(x + 7, ly); ctx.stroke();
          }
        } else if (y < lines[0] - 0.5) {
          for (var ly2 = lines[0] - gap; ly2 >= y - 0.2; ly2 -= gap) {
            ctx.beginPath(); ctx.moveTo(x - 7, ly2); ctx.lineTo(x + 7, ly2); ctx.stroke();
          }
        }
        // 临时升号
        if (R.isSharp(n.pitch)) {
          ctx.fillStyle = color;
          ctx.font = '12px "Times New Roman", serif';
          ctx.textAlign = 'center';
          ctx.fillText('♯', x - 13, y + 4);
        }
      }

      // 符头
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.8, 4.1, 0, 0, Math.PI * 2);
      if (open) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.9;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.restore();

      // 符干
      if (!whole) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(stemX, y + (up ? 1 : -1));
        ctx.lineTo(stemX, tip);
        ctx.stroke();
      }

      // 符尾（未被连梁的八分 / 十六分）
      if (!open && !whole && !beamed[idx]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.9;
        var fdir = up ? 1 : -1;   // 符尾向符头方向卷
        if (Math.abs(dur - 0.5) < 1e-6) {
          ctx.beginPath();
          ctx.moveTo(stemX, tip);
          ctx.quadraticCurveTo(stemX + 8, tip + fdir * 2, stemX + 6, tip + fdir * 11);
          ctx.stroke();
        } else if (Math.abs(dur - 0.25) < 1e-6) {
          for (var off = 0; off < 2; off++) {
            ctx.beginPath();
            ctx.moveTo(stemX, tip + fdir * off * 6);
            ctx.quadraticCurveTo(stemX + 8, tip + fdir * (2 + off * 6), stemX + 6, tip + fdir * (11 + off * 6));
            ctx.stroke();
          }
        }
      }

      // 附点
      if (Math.abs(dur - 1.5) < 1e-6 || Math.abs(dur - 3) < 1e-6 ||
          Math.abs(dur - 0.75) < 1e-6 || Math.abs(dur - 2.25) < 1e-6) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x + 10, y - 5, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 连梁（连接符干末端，音高不同时可斜）
    for (var b = 0; b + 1 < beats.length; b++) {
      if (beamed[b] && durs[b] === 0.5 && durs[b + 1] === 0.5 &&
          visible(beats[b]) && Math.floor(beats[b]) === Math.floor(beats[b + 1])) {
        var n1 = notes[b], n2 = notes[b + 1];
        var bx1 = stemXOf(n1, nX(beats[b]));
        var bx2 = stemXOf(n2, nX(beats[b + 1]));
        var byy = beamY[b] != null ? beamY[b] : (tipY(n1) + tipY(n2)) / 2;
        ctx.strokeStyle = noteColor(n1);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx1, byy);
        ctx.lineTo(bx2, byy);
        ctx.stroke();
      }
    }

    // 唱名提示（视唱用）
    if (isMelody && root.SolfegeData) {
      ctx.font = '8px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      notes.forEach(function (n, idx) {
        if (!visible(n.beat)) return;
        if (idx > 0 && Math.abs(nX(n.beat) - nX(beats[idx - 1])) < 15) return;
        ctx.fillStyle = '#a8a294';
        ctx.fillText(root.SolfegeData.solfege(n.pitch, 'fixed'), nX(n.beat), lines[4] + 17);
      });
    }

    // 播放指针
    var px = nX(Math.max(viewStart, Math.min(viewStart + showBeats, beatNow)));
    ctx.strokeStyle = '#e5484d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, lines[0] - 9);
    ctx.lineTo(px, lines[4] + 9);
    ctx.stroke();
    ctx.fillStyle = '#e5484d';
    ctx.beginPath();
    ctx.moveTo(px - 4, lines[0] - 9);
    ctx.lineTo(px + 4, lines[0] - 9);
    ctx.lineTo(px, lines[0] - 3);
    ctx.closePath();
    ctx.fill();
  }

  function draw() {
    if (!C.ctx2d) return;
    var ctx = C.ctx2d;
    var w = C.w, h = C.h;
    var hitY = h - 46;
    ctx.clearRect(0, 0, w, h);

    // 背景 & 节拍脉冲
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0b1019');
    grad.addColorStop(1, '#101a2c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    var beatMs = 60000 / C.chart.bpm;
    var beatFrac = C.t > 0 ? (C.t % beatMs) / beatMs : 0;
    var pulse = Math.max(0, 1 - beatFrac * 1.6);
    ctx.strokeStyle = 'rgba(88,166,255,' + (0.10 + pulse * 0.25) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, hitY - 8, 34 + pulse * 10, 0, Math.PI * 2);
    ctx.stroke();

    // 判定线
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(126,231,135,0.75)';
    ctx.beginPath();
    ctx.moveTo(20, hitY);
    ctx.lineTo(w - 20, hitY);
    ctx.stroke();
    ctx.fillStyle = 'rgba(126,231,135,0.10)';
    ctx.fillRect(20, hitY - 3, w - 40, 6);

    // 音符（旋律谱按音高横向排布）
    var pitches = C.chart.pitches;
    var pMin = pitches ? Math.min.apply(null, pitches) : 0;
    var pMax = pitches ? Math.max.apply(null, pitches) : 0;
    function laneX(pitch) {
      if (!pitches || pMax === pMin) return w / 2;
      return 40 + ((pitch - pMin) / (pMax - pMin)) * (w - 80);
    }
    ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
    C.notes.forEach(function (n) {
      var dt = n.time - C.t;
      if (dt > APPROACH_MS + 200) return;
      if (dt < -1600) return;
      var y = hitY - (dt / APPROACH_MS) * (hitY - 26);
      if (y < 16 && !n.holding) return;
      var durMs = (n.dur || 1) * (60000 / C.chart.bpm);
      var isHold = (n.dur || 1) >= 2;
      var cx = laneX(n.pitch);
      var size = 14;
      var alpha = n.judged ? 0.25 : 1;
      var color = n.judge === 'miss' ? '#8b98a9' : (n.holding ? '#7ee787' : '#58a6ff');
      if (n.judged && n.judge !== 'miss' && !n.holding) alpha = 0;

      if (isHold && (n.holding || !n.judged)) {
        // 长按条：从音符头延伸到结束位置
        var endDt = n.time + durMs - C.t;
        var y2 = hitY - (endDt / APPROACH_MS) * (hitY - 26);
        var top = Math.max(14, Math.min(y, y2));
        var bot = Math.min(hitY + 12, Math.max(y, y2));
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = color;
        roundRect(ctx, cx - 6, top, 12, Math.max(12, bot - top), 6);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      if (isHold && (n.holding || !n.judged)) {
        roundRect(ctx, cx - size - 2, y - size * 0.8, (size + 2) * 2, size * 1.6, 8);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(10,16,25,0.85)';
        ctx.textAlign = 'center';
        ctx.fillText('长按', cx, y + 4);
      } else {
        roundRect(ctx, cx - size, y - size * 0.7, size * 2, size * 1.4, 7);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (!n.judged) {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.textAlign = 'center';
          ctx.fillText('TAP', cx, y + 4);
        }
      }
    });

    // 判定特效
    C.effects.forEach(function (e) {
      var age = C.t - e.t0;
      var life = e.type === 'miss' ? 500 : 420;
      if (age < 0 || age > life) return;
      var p = age / life;
      ctx.globalAlpha = 1 - p;
      if (e.type === 'perfect' || e.type === 'good') {
        ctx.strokeStyle = e.type === 'perfect' ? '#ffd76a' : '#58a6ff';
        ctx.lineWidth = 3 * (1 - p) + 1;
        ctx.beginPath();
        ctx.arc(w / 2, hitY - 8, 18 + p * 46, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });

    // 示范水印
    if (C.demo) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#58a6ff';
      ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('示 范 播 放', w / 2, 24);
      ctx.globalAlpha = 1;
    }

    // 倒计时
    if (C.t < 0 && C.running) {
      var remain = Math.ceil(-C.t / beatMs);
      ctx.fillStyle = '#e6edf3';
      ctx.textAlign = 'center';
      ctx.font = '700 64px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(remain > 0 ? String(remain) : 'GO', w / 2, h / 2 + 10);
      ctx.font = '13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#8b98a9';
      ctx.fillText('准备…按空格 / 点下方按钮', w / 2, h / 2 + 40);
    }
    ctx.globalAlpha = 1;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------------- 角色 / 进度 ---------------- */
  function bounceCharacter() {
    var el = $('rhythmChar');
    if (!el) return;
    var stage = $('rhythmStage');
    if (stage) {
      stage.classList.add('beat');
      setTimeout(function () { stage.classList.remove('beat'); }, 140);
    }
    el.classList.remove('bounce');
    void el.offsetWidth;
    el.classList.add('bounce');
  }

  function hitCharacter(type) {
    var el = $('rhythmChar');
    if (!el) return;
    el.classList.remove('hit', 'miss');
    void el.offsetWidth;
    el.classList.add(type === 'miss' ? 'miss' : 'hit');
    setTimeout(function () { el.classList.remove('hit', 'miss'); }, 260);
  }

  function setJudgeText(text, type) {
    var el = $('rhythmJudge');
    if (!el) return;
    el.textContent = text;
    el.className = 'rhythmJudge ' + type;
    void el.offsetWidth;
    el.classList.add('pop');
    setTimeout(function () { el.classList.remove('pop'); }, 260);
  }

  function updateHud() {
    $('rhythmCombo').textContent = C.combo > 1 ? C.combo + ' COMBO' : '';
    $('rhythmCombo').classList.toggle('on', C.combo > 1);
    $('rhythmScore').textContent = C.score;
    var dur = durationMs();
    var pct = Math.max(0, Math.min(100, (C.t / dur) * 100));
    $('rhythmProgressFill').style.width = pct + '%';
  }

  /* ---------------- 判定 ---------------- */
  function nearestUnjudged(t) {
    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < C.notes.length; i++) {
      var n = C.notes[i];
      if (n.judged) continue;
      var d = Math.abs(n.time - t);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best ? { note: best, delta: best.time - t } : null;
  }

  function tap() {
    if (!C.running || !C.ctx || C.demo) return;
    var t = nowMs();
    if (t < -50) return;
    if (C.holding && t < C.holdUntil - 40) return;  // 长按中，不再响应新的拍
    var near = nearestUnjudged(t);
    if (!near || Math.abs(near.delta) > R.GOOD_MS) {
      // 空击：只给轻反馈，不打断连击
      hitSound(0);
      setJudgeText('空击', 'miss');
      return;
    }
    var j = R.judge(near.delta);
    near.note.judged = true;
    near.note.judge = j;
    if (j === 'perfect') { C.counts.perfect++; C.score += 100; C.combo++; }
    else if (j === 'good') { C.counts.good++; C.score += 50; C.combo++; }
    else { C.counts.miss++; C.combo = 0; }
    C.maxCombo = Math.max(C.maxCombo, C.combo);
    // 二分/全音符：进入长按
    var nDur = near.note.dur || 1;
    if (j !== 'miss' && nDur >= 2) {
      near.note.holding = true;
      C.holding = near.note;
      C.holdUntil = near.note.time + nDur * (60000 / C.chart.bpm);
      setStatus('长按中… 保持到音符结束');
    }
    C.effects.push({ t0: t, type: j });
    hitSound(j === 'perfect' ? 2 : 1);
    hitCharacter(j);
    setJudgeText(
      j === 'perfect' ? 'PERFECT +100' : j === 'good' ? 'GOOD +50' : 'MISS',
      j
    );
    var comboEl = $('rhythmCombo');
    comboEl.classList.remove('pop');
    void comboEl.offsetWidth;
    comboEl.classList.add('pop');
    var canVibrate = root.navigator && root.navigator.vibrate &&
      (!root.navigator.userActivation || root.navigator.userActivation.hasBeenActive);
    if (canVibrate) {
      try { root.navigator.vibrate(j === 'perfect' ? 18 : 10); } catch (e) { /* ignore */ }
    }
    updateHud();
  }

  function autoMiss() {
    for (var i = 0; i < C.notes.length; i++) {
      var n = C.notes[i];
      if (!n.judged && C.t > n.time + R.GOOD_MS) {
        n.judged = true;
        n.judge = 'miss';
        C.counts.miss++;
        C.combo = 0;
        C.effects.push({ t0: C.t, type: 'miss' });
        setJudgeText('MISS', 'miss');
        hitCharacter('miss');
        playCharAnim('shy');
      }
    }
    updateHud();
  }

  /* ---------------- 主循环 ---------------- */
  function loop() {
    if (!C.running) return;
    C.t = nowMs();
    if (window.SolfegeScoreEngine) {
      var idxNow = 0;
      for (var ni2 = 0; ni2 < C.notes.length; ni2++) {
        if (C.t >= C.notes[ni2].time) idxNow = ni2;
      }
      window.SolfegeScoreEngine.highlight('rhythm', idxNow);
    }
    var beat = Math.floor(C.t / (60000 / C.chart.bpm));
    if (beat !== C.lastBeat) { C.lastBeat = beat; bounceCharacter(); }
    if (C.holding) {
      var hn = C.holding;
      if (C.t >= C.holdUntil - 10) {
        hn.holding = false;
        C.holding = null;
        setStatus('跟着鼓点，按空格 / 点按钮；二分音符要按住');
      }
    }
    if (C.demo) {
      C.notes.forEach(function (n) { if (C.t >= n.time) n.demoHit = true; });
      draw();
      drawPattern();
      updateHud();
      if (C.t > C.lastTime + 900) { stopDemo(true); return; }
    } else {
      autoMiss();
      draw();
      drawPattern();
      updateHud();
      if (allJudged() && C.t > C.lastTime + TAIL_MS) {
        finish();
        return;
      }
    }
    C.raf = requestAnimationFrame(loop);
  }

  function allJudged() {
    for (var i = 0; i < C.notes.length; i++) if (!C.notes[i].judged) return false;
    return true;
  }

  function finish() {
    C.running = false;
    cancelAnimationFrame(C.raf);
    var summary = R.summarize(C.notes.length, C.counts);
    summary.maxCombo = C.maxCombo;
    summary.chart = C.chart.name;
    summary.chartId = C.chart.id;
    summary.bpm = C.chart.bpm;
    summary.mode = 'rhythm';
    summary.ts = Date.now();
    C.result = summary;
    showResult(summary);
    if (typeof C.onResult === 'function') C.onResult(summary);
    setStatus('节奏结束：' + summary.grade + ' · ' + summary.score + ' 分');
  }

  function showResult(s) {
    $('rhythmResult').hidden = false;
    $('rhythmGrade').textContent = s.grade;
    $('rhythmGrade').className = 'grade grade-' + s.grade;
    $('rhythmResultScore').textContent = s.score;
    $('rhythmPerfect').textContent = s.perfect;
    $('rhythmGood').textContent = s.good;
    $('rhythmMiss').textContent = s.miss;
    $('rhythmMaxCombo').textContent = s.maxCombo;
    $('rhythmAccuracy').textContent = s.accuracy + '%';
    $('rhythmResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function setStatus(text) {
    var el = $('rhythmStatus');
    if (el) el.textContent = text;
  }

  /* ---------------- 开始 / 停止 ---------------- */
  function reset() {
    C.running = false;
    C.demo = false;
    C.holding = null;
    C.holdUntil = 0;
    if ($('btnRhythmDemo')) $('btnRhythmDemo').textContent = '▶ 播放示范';
    if ($('rhythmCanvas')) $('rhythmCanvas').classList.remove('demoing');
    if ($('btnRhythmStart')) $('btnRhythmStart').textContent = '开始';
    cancelAnimationFrame(C.raf);
    if (C.timers && C.timers.length) {
      C.timers.forEach(function (id) { clearTimeout(id); });
      C.timers = [];
    }
    C.notes = [];
    C.effects = [];
    C.combo = 0;
    C.maxCombo = 0;
    C.counts = { perfect: 0, good: 0, miss: 0 };
    C.score = 0;
    C.t = -4000;
    C.lastBeat = -99;
    C.result = null;
    var cv = $('rhythmCanvas');
    if (cv) {
      var ctx = cv.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
    }
    $('rhythmResult').hidden = true;
    drawPattern();
    $('rhythmCombo').textContent = '';
    $('rhythmCombo').classList.remove('on');
    $('rhythmJudge').textContent = '';
    $('rhythmScore').textContent = '0';
    $('rhythmProgressFill').style.width = '0%';
    setStatus('选好谱面，点「开始」——空格 / 点按钮打拍子');
    updateBest();
  }

  function releaseHold() {
    if (!C.holding) return;
    var hn = C.holding, now = nowMs();
    var end = hn.time + (hn.dur || 1) * (60000 / C.chart.bpm);
    if (now < end - 90) {
      hn.holdBroken = true;
      hn.holding = false;
      C.holding = null;
      C.combo = 0;
      setStatus('长按断开，连击清零');
      setJudgeText('长按断开', 'miss');
    } else {
      hn.holding = false;
      C.holding = null;
    }
  }

  function start() {
    ensureCtx();
    reset();
    var beatSec = 60 / C.chart.bpm;
    C.beatSec = beatSec;
    C.countInSec = 4 * beatSec;
    var times = noteTimes();
    C.lastTime = durationMs();
    C.notes = times.map(function (ms, i) {
      return {
        beat: C.chart.notes[i], time: ms, judged: false, judge: null,
        pitch: C.chart.pitches ? C.chart.pitches[i] : null,
        dur: C.chart.durations ? C.chart.durations[i] : 1
      };
    });
    C.startAt = C.ctx.currentTime + 0.12 + C.countInSec;
    C.running = true;
    scheduleBacking();
    setStatus('跟着鼓点，按空格 / 点按钮；二分音符要按住不放');
    $('btnRhythmStart').textContent = '重新开始';
    resizeCanvas();
    loop();
  }

  function stop() {
    C.running = false;
    C.holding = null;
    cancelAnimationFrame(C.raf);
    C.notes.forEach(function (n) { n.judged = true; });
    setStatus('已停止');
  }

  function startDemo() {
    ensureCtx();
    reset();
    var beatSec = 60 / C.chart.bpm;
    C.beatSec = beatSec;
    C.countInSec = 4 * beatSec;
    var times = noteTimes();
    C.lastTime = durationMs();
    C.notes = times.map(function (ms, i) {
      return {
        beat: C.chart.notes[i], time: ms, judged: false, judge: null, demoHit: false,
        pitch: C.chart.pitches ? C.chart.pitches[i] : null,
        dur: C.chart.durations ? C.chart.durations[i] : 1
      };
    });
    C.startAt = C.ctx.currentTime + 0.12 + C.countInSec;
    C.demo = true;
    C.running = true;
    scheduleBacking();
    $('btnRhythmDemo').textContent = '■ 停止示范';
    $('rhythmCanvas').classList.add('demoing');
    setStatus('示范中：看谱面、听鼓点，跟着弹一遍');
    resizeCanvas();
    loop();
  }

  function stopDemo(finished) {
    C.running = false;
    C.demo = false;
    cancelAnimationFrame(C.raf);
    $('btnRhythmDemo').textContent = '▶ 播放示范';
    $('rhythmCanvas').classList.remove('demoing');
    setStatus(finished ? '示范结束，点「开始」跟着打一遍吧' : '已停止示范');
    drawPattern();
  }

  /* ---------------- 最佳成绩 ---------------- */
  function bestKey(id) { return 'rhythm_best_v1_' + id; }
  function getBest(id) {
    try { return Number(localStorage.getItem(bestKey(id)) || 0); } catch (e) { return 0; }
  }
  function saveBest(s) {
    try {
      if (s.score > getBest(s.chartId)) localStorage.setItem(bestKey(s.chartId), String(s.score));
    } catch (e) { /* ignore */ }
  }
  function updateBest() {
    var b = getBest(C.chart.id);
    var el = $('rhythmBest');
    if (el) el.textContent = b ? '最佳 ' + b + ' 分' : '还没挑战过';
  }

  /* ---------------- 谱面选择 ---------------- */
  function renderCharts() {
    var wrap = $('rhythmCharts');
    if (!wrap) return;
    wrap.innerHTML = '';
    R.CHARTS.forEach(function (c) {
      var b = document.createElement('span');
      b.className = 'melChip' + (c.id === C.chart.id ? ' on' : '');
      b.setAttribute('data-id', c.id);
      b.textContent = c.name + ' · ' + c.bpm;
      b.title = c.level;
      b.onclick = function () {
        if (C.running) { if (C.demo) stopDemo(false); else stop(); }
        C.chart = c;
        renderCharts();
        syncSibeliusBtn();
        reset();
      };
      wrap.appendChild(b);
    });
    syncSibeliusBtn();
  }

  function syncSibeliusBtn() {
    var b = $('btnSibeliusRhythm');
    if (b) b.hidden = true;
    var id = C.chart && C.chart.id;
    var key = id ? 'chart:' + id : '';
    var has = !!(id && window.ScoreXML && window.ScoreXML[key]);
    var box = $('vrvRhythm'), cv = $('rhythmPattern');
    if (box) box.hidden = !has;
    if (cv) cv.hidden = true;  // 全部谱面都用 Verovio
    if (has && window.SolfegeScoreEngine) {
      window.SolfegeScoreEngine.render(key, 'rhythm');
      window.SolfegeScoreEngine.highlight('rhythm', 0);
    }
  }

  /* ---------------- 事件绑定 ---------------- */
  function bind() {
    $('btnRhythmStart').onclick = function () { start(); };
    $('btnRhythmDemo').onclick = function () {
      if (C.demo) stopDemo(false);
      else startDemo();
    };
    $('btnRhythmReset').onclick = function () { reset(); };
    var hitBtn = $('btnRhythmHit');
    var press = function (e) {
      e.preventDefault();
      tap();
      hitBtn.classList.add('press');
      setTimeout(function () { hitBtn.classList.remove('press'); }, 90);
    };
    hitBtn.addEventListener('pointerdown', press);
    hitBtn.addEventListener('pointerup', releaseHold);
    hitBtn.addEventListener('pointercancel', releaseHold);
    hitBtn.addEventListener('pointerleave', function (e) {
      if (e.buttons) releaseHold();
    });
    root.addEventListener('keyup', function (e) {
      if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'KeyF') releaseHold();
    });
    root.addEventListener('keydown', function (e) {
      if (!C.active) return;
      if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'KeyF') {
        e.preventDefault();
        if (!C.running) { start(); return; }
        tap();
        hitBtn.classList.add('press');
        setTimeout(function () { hitBtn.classList.remove('press'); }, 90);
      }
    });
    root.addEventListener('resize', function () { if (C.active) { resizeCanvas(); draw(); drawPattern(); } });
  }

  /* ---------------- 对外接口 ---------------- */
  function attach(opts) {
    C.onResult = opts && opts.onResult;
    startCharIdle();
    renderCharts();
    bind();
    reset();
  }

  function activate() {
    C.active = true;
    startCharIdle();
    syncSibeliusBtn();
    resizeCanvas();
    reset();
    draw();
    drawPattern();
  }

  function deactivate() {
    stop();
    stopCharAnim();
    C.active = false;
  }

  // 记录最佳成绩
  var origFinish = finish;
  finish = function () {
    origFinish();
    saveBest(C.result);
    updateBest();
  };

  root.SolfegeRhythmGame = {
    attach: attach,
    activate: activate,
    deactivate: deactivate,
    debug: {
      start: start,
      tap: tap,
      state: C,
      // 自动完美演奏（给无头测试用）
      autoPerfect: function () {
        var now = C.ctx.currentTime;
        C.notes.forEach(function (n) {
          var delay = Math.max(0, (C.startAt + (n.time + (C.latencyMs || 0)) / 1000) - now) * 1000;
          C.timers.push(setTimeout(function () { tap(); }, delay));
        });
      },
      autoMissAll: function () { /* 不按，靠 autoMiss 结束 */ },
      fallbackCanvas: function () {
        var box = $('vrvRhythm'), cv = $('rhythmPattern');
        if (box) box.hidden = true;
        if (cv) cv.hidden = false;
        drawPattern();
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
