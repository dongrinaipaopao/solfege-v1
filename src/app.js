/* 视唱练耳 AI 陪练 v0.4 · 跟唱 / 连唱分析 / 节奏 / 报告 */
(function () {
  'use strict';

  var DSP = window.PitchDSP;
  var DATA = window.SolfegeData;
  var ALIGN = window.SolfegeAlign;
  var Store = window.SolfegeStore;
  var $ = function (id) { return document.getElementById(id); };

  var TOL = 50;        // 跟唱音准容差（音分）
  var HOLD_MS = 600;   // 跟唱保持时长
  var WRONG_MS = 800;  // 跟唱错音判定
  var TIMEOUT_MS = 10000;

  var S = {
    audio: { ctx: null, stream: null, analyser: null, source: null, buf: null },
    running: false,
    raf: 0,
    mode: 'practice',   // practice | free | history
    sub: 'sing',        // sing | continuous
    melody: DATA.MELODIES[0],
    cat: '全部',
    idx: 0,
    results: [],
    holdStart: 0,
    wrong: { note: null, since: 0 },
    noteStart: 0,
    recent: [],
    trace: [],
    lastFreq: 0,
    solfegeMode: 'fixed',
    bpm: 80,
    tone: 'piano',
    refOctave: 0,
    metronome: false,
    metroTimer: 0,
    countTimer: 0,
    rec: [],
    recOn: false,
    toneCtx: null,
    minRms: 0.008,
    calib: { samples: [], done: false },
    judgeWin: [],
    recStartT: 0,
    traceCtx: null,
    histCtx: null,
    report: null,
    testPitch: 0,
    demoMode: false,
    demoTimer: 0
  };

  function fmt(n, d) { return Number(n).toFixed(d == null ? 0 : d); }
  function mean(arr) { return arr.length ? arr.reduce(function (a, b) { return a + b; }, 0) / arr.length : 0; }
  function absMean(arr) { return arr.length ? mean(arr.map(Math.abs)) : 0; }
  function sf(midi) { return DATA.solfege(midi, S.solfegeMode, S.melody.tonic || 0); }
  function isFlatKey() { return !!(S.melody && S.melody.id === 'scale-f'); }
  function noteName(midi) {
    if (!isFlatKey()) return DSP.midiToName(midi);
    var names = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
    var pc = ((Math.round(midi) % 12) + 12) % 12;
    return names[pc] + (Math.floor(midi / 12) - 1);
  }
  function noteSf(midi) {
    if (isFlatKey() && S.solfegeMode === 'fixed') {
      var arr = ['do','♭re','re','♭mi','mi','fa','♭sol','sol','♭la','la','♭si','si'];
      var pc = ((Math.round(midi) % 12) + 12) % 12;
      return arr[pc];
    }
    return sf(midi);
  }
  function num(midi) { return DATA.numbered(midi, S.melody.tonic || 0); }
  function beatsOf(m) { return DATA.beatsOf(m); }

  function setStatus(text, kind) {
    var el = $('status');
    el.textContent = text;
    el.className = 'status' + (kind ? ' ' + kind : '');
  }
  function setHold(pct) { $('holdFill').style.width = Math.max(0, Math.min(100, pct)) + '%'; }
  function setRecStatus(text) { $('recStatus').textContent = text; }
  function setIdleLive() {
    var n = $('noteName');
    n.classList.add('idle');
    n.textContent = '♪';
    $('noteFreq').textContent = '点击「开始」授权麦克风';
    $('centsValue').textContent = '';
    $('meterNeedle').style.left = '50%';
  }

  /* ---------------- 声音 ---------------- */
  function ensureToneCtx() {
    if (!S.toneCtx || S.toneCtx.state === 'closed') {
      S.toneCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (S.toneCtx.state === 'suspended') S.toneCtx.resume();
    return S.toneCtx;
  }

  function playTone(midi, when, dur) {
    var ctx = ensureToneCtx();
    var t = ctx.currentTime + (when || 0);
    dur = dur || 0.9;
    var f = DSP.midiToFreq(midi);
    if (S.tone === 'sine') {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.05);
      return;
    }
    var harms = [[1, 1], [2, 0.42], [3, 0.2], [4, 0.1], [5, 0.05]];
    harms.forEach(function (h, idx) {
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * h[0] * (1 + 0.0002 * idx);
      var gn = ctx.createGain();
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(0.16 * h[1] + 0.0002, t + 0.012);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.5);
      osc.connect(gn);
      gn.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur * 1.5 + 0.05);
    });
  }

  function playClick(when, strong) {
    var ctx = ensureToneCtx();
    var t = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = strong ? 1600 : 1100;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(strong ? 0.12 : 0.06, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }

  function startMetronome() {
    stopMetronome();
    var interval = 60000 / S.bpm;
    playClick(0, true);
    S.metroTimer = setInterval(function () { playClick(0, false); }, interval);
  }
  function stopMetronome() {
    if (S.metroTimer) { clearInterval(S.metroTimer); S.metroTimer = 0; }
  }

  /* ---------------- 麦克风 / 本地演示 ---------------- */
  function startDemoAudio() {
    // 直接双击本地 html 时浏览器禁用麦克风：用无声的假分析器 + 自动模拟音高，
    // 让评委仍能看到“唱—判—报”的完整流程；真实麦克风请用 localhost/在线版。
    try {
      S.demoMode = true;
      S.audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
      S.audio.analyser = {
        fftSize: 4096,
        smoothingTimeConstant: 0,
        getFloatTimeDomainData: function (buf) { for (var i = 0; i < buf.length; i++) buf[i] = 0; }
      };
      S.audio.buf = new Float32Array(4096);
      S.calib = { samples: [], done: true };
      S.minRms = 0;
      setStatus('本地演示模式：点「开始」自动模拟演唱；真实麦克风请用 localhost 或在线版', 'warn');
      return Promise.resolve(true);
    } catch (e) {
      setStatus('本地演示模式启动失败：' + (e && e.message ? e.message : e), 'err');
      return Promise.reject(e);
    }
  }

  function startDemoSinging() {
    if (S.sub !== 'practice') {
      setStatus('本地演示模式请选「跟唱」；连唱需要真实麦克风', 'warn');
      return;
    }
    var tick = function () {
      if (!S.running) {
        if (S.demoTimer) { clearInterval(S.demoTimer); S.demoTimer = 0; }
        S.testPitch = 0;
        return;
      }
      var m = S.melody.notes[S.idx];
      S.testPitch = m == null ? 0 : 440 * Math.pow(2, (m - 69) / 12);
    };
    tick();
    S.demoTimer = setInterval(tick, 250);
  }

  function startAudio() {
    if (location.protocol === 'file:') return startDemoAudio();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('当前浏览器不支持麦克风，请用 Chrome / Edge 打开', 'err');
      return Promise.reject(new Error('no getUserMedia'));
    }
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    }).then(function (stream) {
      S.audio.stream = stream;
      S.audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
      S.audio.source = S.audio.ctx.createMediaStreamSource(stream);
      S.audio.analyser = S.audio.ctx.createAnalyser();
      S.audio.analyser.fftSize = 4096;
      S.audio.analyser.smoothingTimeConstant = 0;
      S.audio.source.connect(S.audio.analyser);
      S.audio.buf = new Float32Array(S.audio.analyser.fftSize);
      S.calib = { samples: [], done: false };
      if (S.audio.ctx.state === 'suspended') S.audio.ctx.resume();
      return true;
    });
  }

  function stopAudio() {
    S.running = false;
    S.recOn = false;
    if (S.demoTimer) { clearInterval(S.demoTimer); S.demoTimer = 0; }
    S.demoMode = false;
    S.testPitch = 0;
    cancelAnimationFrame(S.raf);
    stopMetronome();
    if (S.countTimer) { clearTimeout(S.countTimer); S.countTimer = 0; }
    if (S.audio.stream) {
      S.audio.stream.getTracks().forEach(function (t) { t.stop(); });
      S.audio.stream = null;
    }
    if (S.audio.ctx) {
      S.audio.ctx.close();
      S.audio.ctx = null;
    }
    S.audio.analyser = null;
    S.audio.buf = null;
  }

  /* ---------------- 主循环 ---------------- */
  function loop() {
    if (!S.running) return;
    S.audio.analyser.getFloatTimeDomainData(S.audio.buf);
    var r = DSP.detectPitch(S.audio.buf, S.audio.ctx.sampleRate, { minRms: S.minRms });
    // 环境噪声校准：开头 ~0.3 秒取中值，自动抬高门限，减少嘈杂环境误判
    if (!S.calib.done) {
      S.calib.samples.push(r.rms);
      if (S.calib.samples.length >= 12) {
        var sorted = S.calib.samples.slice().sort(function (a, b) { return a - b; });
        S.minRms = Math.max(0.008, Math.min(0.045, sorted[Math.floor(sorted.length / 2)] * 2.5));
        S.calib.done = true;
      }
    }
    S.recent.push(r.freq > 0 ? r.freq : 0);
    if (S.recent.length > 9) S.recent.shift();
    var freq = S.testPitch || DSP.median(S.recent);
    var clarity = S.testPitch ? 1 : r.clarity;
    S.lastFreq = freq;
    var now = performance.now();

    if (S.recOn) {
      S.rec.push({ t: now, freq: freq });
      if (S.rec.length > 12000) S.rec.shift();
      var sec = (now - S.recStartT) / 1000;
      setRecStatus('录音中 ' + fmt(sec, 1) + ' 秒 · 唱完点停止');
    }

    if (S.sub === 'continuous' && S.mode === 'practice') {
      updateFree(freq, clarity, true);
      drawTrace();
      S.raf = requestAnimationFrame(loop);
      return;
    }

    if (S.mode === 'practice') judgePractice(freq, clarity);
    else if (S.mode === 'free') updateFree(freq, clarity, false);

    drawTrace();
    S.raf = requestAnimationFrame(loop);
  }

  /* ---------------- 跟唱判定 ---------------- */
  function judgePractice(freq, clarity) {
    var notes = S.melody.notes;
    if (S.idx >= notes.length) return;
    var target = notes[S.idx];
    var ref = DSP.midiToFreq(target);
    var cents = freq > 0 ? DSP.centsBetween(freq, ref) : null;
    var folded = cents === null ? null : ALIGN.foldCents(cents);
    var displayCents = folded ? folded.resid : cents;
    var octLabel = folded && folded.oct !== 0 ? (folded.oct > 0 ? '高八度' : '低八度') : '';
    renderLive(freq, target, displayCents, clarity, octLabel);

    var now = performance.now();
    var inTune = folded !== null && Math.abs(folded.resid) <= TOL && clarity > 0.5;

    // 滚动窗口（约 1 秒），允许颤音/短暂跑音，避免一抖就重来
    S.judgeWin.push({ t: now, resid: folded ? folded.resid : null, ok: inTune });
    while (S.judgeWin.length && now - S.judgeWin[0].t > 1200) S.judgeWin.shift();
    var win = S.judgeWin.filter(function (f) { return now - f.t <= 700; });
    var okCount = win.filter(function (f) { return f.ok; }).length;
    var okFrac = win.length ? okCount / win.length : 0;

    if (inTune && !S.holdStart) S.holdStart = now;
    if (!inTune && okFrac < 0.5) S.holdStart = 0;

    if (S.holdStart) {
      var held = now - S.holdStart;
      setHold((held / HOLD_MS) * 100);
      if (held >= HOLD_MS && okFrac >= 0.8 && win.length >= 8) {
        var okResid = win.filter(function (f) { return f.ok; }).map(function (f) { return f.resid; });
        var stableCents = DSP.median(okResid.map(function (c) { return c + 2000; })) - 2000; // 复用中值
        finishNote({
          pass: true,
          kind: 'pass',
          detected: target + 12 * (folded ? folded.oct : 0),
          cents: stableCents,
          octave: folded ? folded.oct : 0
        });
        return;
      }
    }

    if (!inTune && clarity > 0.5 && cents !== null) {
      var nm = Math.round(DSP.freqToMidi(freq));
      var diff = nm - target;
      if (((diff % 12) + 12) % 12 !== 0) { // 不同音级才算错音，八度偏差不算
        if (S.wrong.note === nm) {
          if (now - S.wrong.since >= WRONG_MS) {
            finishNote({ pass: false, kind: 'wrong', detected: nm, cents: displayCents });
            return;
          }
        } else {
          S.wrong.note = nm;
          S.wrong.since = now;
        }
      } else {
        S.wrong.note = null;
      }
    } else {
      S.wrong.note = null;
    }
    if (S.noteStart && now - S.noteStart > TIMEOUT_MS) {
      finishNote({ pass: false, kind: 'timeout', detected: null, cents: null });
    }
  }

  function finishNote(res) {
    S.results.push({
      target: S.melody.notes[S.idx],
      pass: res.pass,
      kind: res.kind,
      detected: res.detected,
      cents: res.cents,
      octave: res.octave || 0
    });
    S.idx++;
    S.holdStart = 0;
    S.wrong = { note: null, since: 0 };
    S.judgeWin = [];
    S.noteStart = performance.now();
    setHold(0);
    renderStrip();
    renderTarget();
    if (S.idx >= S.melody.notes.length) {
      finishSingSession();
      return;
    }
    var next = S.melody.notes[S.idx];
    var nextLabel = noteName(next) + '（' + noteSf(next) + '）';
    if (res.kind === 'pass') setStatus('通过！下一个：' + nextLabel, 'ok');
    else if (res.kind === 'wrong') setStatus('错音：唱成了 ' + DSP.midiToName(res.detected) + '，下一个：' + nextLabel, 'warn');
    else setStatus('这个音超时了，下一个：' + nextLabel, 'warn');
  }

  function finishSingSession() {
    var total = S.results.length;
    var passed = S.results.filter(function (r) { return r.pass; }).length;
    var wrongs = S.results.filter(function (r) { return r.kind === 'wrong'; });
    var timeouts = S.results.filter(function (r) { return r.kind === 'timeout'; });
    var centsArr = S.results.filter(function (r) { return r.pass; }).map(function (r) { return r.cents; });
    var avgCents = absMean(centsArr);
    var completion = total ? (passed / total) * 100 : 0;
    var accuracy = passed ? Math.max(0, Math.min(100, 100 - avgCents * 1.4)) : 0;
    var score = Math.round(completion * 0.6 + accuracy * 0.4);

    var rep = {
      mode: 'sing',
      ts: Date.now(),
      melody: S.melody.name,
      score: score,
      passed: passed,
      total: total,
      avgCents: avgCents,
      signedAvg: mean(centsArr),
      wrongs: wrongs.map(function (r) { return { target: r.target, detected: r.detected, cents: r.cents }; }),
      timeouts: timeouts.length,
      octaveCount: S.results.filter(function (r) { return r.pass && r.octave !== 0; }).length
    };
    S.report = rep;
    renderReport(rep);
    Store.add(rep);
    renderHistory();
    setStatus('练习完成，得分 ' + score + ' 分', score >= 80 ? 'ok' : 'warn');
  }

  /* ---------------- 连唱分析 ---------------- */
  function beginContinuous() {
    S.rec = [];
    S.recOn = false;
    S.recStartT = 0;
    setRecStatus('预备…');
    var beatMs = 60000 / S.bpm;
    for (var i = 0; i < 4; i++) playClick(i * beatMs / 1000, i === 0);
    S.countTimer = setTimeout(function () {
      S.countTimer = 0;
      S.recStartT = performance.now();
      S.recOn = true;
      if (S.metronome) startMetronome();
      setRecStatus('录音中 0.0 秒 · 唱完点停止');
      setStatus('连唱中：唱完整条后点「停止并分析」');
    }, 4 * beatMs);
    setStatus('预备… 4 拍后开始');
  }

  function stopContinuous() {
    var wasRec = S.recOn;
    S.recOn = false;
    stopMetronome();
    if (S.countTimer) { clearTimeout(S.countTimer); S.countTimer = 0; }
    if (!wasRec) {
      setRecStatus('未开始');
      if (S.report) renderReport(S.report);
      return;
    }
    setRecStatus('分析中…');
    analyzeContinuous();
  }

  function analyzeContinuous() {
    var frames = S.rec;
    if (!frames.length) {
      setStatus('没有录到声音，检查麦克风后再试', 'err');
      setRecStatus('未开始');
      return;
    }
    // 去掉录音尾部静音（避免把沉默当音符）
    var endT = frames[frames.length - 1].t;
    var sung = ALIGN.segment(frames, { minDur: 150, maxGap: 170, centTol: 70 });
    var beats = beatsOf(S.melody);
    var targets = S.melody.notes.map(function (m, i) { return { midi: m, beats: beats[i] || 1 }; });
    if (!sung.length) {
      setStatus('没检测到稳定音符，先点「听整条」跟唱两遍再试', 'err');
      setRecStatus('未识别');
      return;
    }
    var res = ALIGN.score(targets, sung, S.bpm);
    var wrongs = res.wrong.map(function (p) {
      return { target: targets[p.ti].midi, detected: sung[p.si].midi, cents: p.cents };
    });
    var rep = {
      mode: 'continuous',
      ts: Date.now(),
      melody: S.melody.name,
      score: res.score,
      pitchPct: res.pitchPct,
      completeness: res.completeness,
      rhythmPct: res.rhythmPct,
      avgCents: res.avgCents,
      okCount: res.okCount,
      total: targets.length,
      noteCount: sung.length,
      durationSec: Math.max(0, (endT - S.recStartT) / 1000),
      wrongs: wrongs,
      missed: res.missed.map(function (i) { return targets[i].midi; }),
      extra: res.extra.map(function (j) { return sung[j].midi; }),
      bpm: S.bpm,
      octaveShift: res.octaveShift || 0
    };
    S.report = rep;
    renderReport(rep);
    Store.add(rep);
    renderHistory();
    setRecStatus('已分析：唱了 ' + sung.length + ' 个音，用时 ' + fmt(rep.durationSec, 1) + ' 秒');
    setStatus('连唱分析完成，得分 ' + rep.score + ' 分', rep.score >= 80 ? 'ok' : 'warn');
  }

  /* ---------------- 报告 ---------------- */
  function buildAdvice(rep) {
    var parts = [];
    if (rep.mode === 'sing') {
      if (rep.passed === 0) parts.push('这次没有唱准任何音，先点「听目标音」跟唱两遍再开始。');
      else if (Math.abs(rep.signedAvg) > 15) parts.push(rep.signedAvg > 0 ? '整体偏高，注意气息下沉、别赶拍。' : '整体偏低，注意打开喉咙、气息支撑。');
      else parts.push('整体音准不错，继续保持。');
      var worst = null;
      S.results.forEach(function (r) {
        if (r.pass && (!worst || Math.abs(r.cents) > Math.abs(worst.cents))) worst = r;
      });
      if (worst && Math.abs(worst.cents) >= 8) {
        parts.push('最不稳的是 ' + DSP.midiToName(worst.target) + '（偏 ' + (worst.cents > 0 ? '+' : '') + fmt(worst.cents) + ' 音分），建议单独慢速练习。');
      }
      if (rep.wrongs.length) {
        var list = rep.wrongs.slice(0, 3).map(function (w) { return DSP.midiToName(w.target) + ' 唱成了 ' + DSP.midiToName(w.detected); });
        parts.push('错音 ' + rep.wrongs.length + ' 个：' + list.join('；') + (rep.wrongs.length > 3 ? ' 等' : '') + '。');
      }
      if (rep.timeouts) parts.push('有 ' + rep.timeouts + ' 个音没唱出来，起音要更果断。');
      if (rep.octaveCount) parts.push('有 ' + rep.octaveCount + ' 个音用了八度移位演唱（系统已按八度归一化判定）。');
      return parts.join('');
    }
    if (rep.completeness < 60) parts.push('漏音偏多，先把曲子在跟唱模式里练熟，再来连唱。');
    else if (rep.pitchPct < 70) parts.push('音高正确率偏低，注意听目标音后再起音。');
    else if (rep.rhythmPct !== null && rep.rhythmPct < 70) parts.push('时值不太稳，节奏练习可以开节拍器慢速跟拍。');
    else parts.push('整体完成度不错，可以试试更快的速度。');
    if (rep.octaveShift) parts.push('你整体' + (rep.octaveShift > 0 ? '高' : '低') + '八度演唱，系统已按八度归一化评分。');
    if (rep.missed.length) {
      parts.push('漏了 ' + rep.missed.length + ' 个音（' + rep.missed.slice(0, 3).map(DSP.midiToName).join('、') + '）。');
    }
    if (rep.extra.length) parts.push('多唱了 ' + rep.extra.length + ' 个音，注意按谱面走。');
    if (rep.wrongs.length) {
      parts.push('错音 ' + rep.wrongs.length + ' 个：' + rep.wrongs.slice(0, 3).map(function (w) {
        return DSP.midiToName(w.target) + ' 唱成了 ' + DSP.midiToName(w.detected);
      }).join('；') + '。');
    }
    return parts.join('');
  }

  function renderReport(rep) {
    $('result').hidden = false;
    $('scoreNum').textContent = rep.score;
    var isCont = rep.mode === 'continuous';
    $('subScores').hidden = !isCont;
    if (isCont) {
      $('subPitch').textContent = rep.pitchPct;
      $('subComplete').textContent = rep.completeness + '%';
      $('subRhythm').textContent = rep.rhythmPct === null ? '—' : rep.rhythmPct;
    }
    $('resCompletion').textContent = isCont ? (rep.okCount + '/' + rep.total) : (rep.passed + '/' + rep.total);
    $('resAccuracy').textContent = rep.avgCents || rep.avgCents === 0 ? '±' + fmt(rep.avgCents) + ' 音分' : '—';
    if (isCont) {
      $('resErrors').textContent = (rep.wrongs.length ? rep.wrongs.length + ' 个错音' : '无') + (rep.missed.length ? ' · 漏 ' + rep.missed.length : '');
    } else {
      $('resErrors').textContent = rep.wrongs.length ? rep.wrongs.length + ' 个' : '无';
    }
    $('advice').textContent = buildAdvice(rep);
    $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function reportText(rep) {
    var isCont = rep.mode === 'continuous';
    var lines = ['【视唱练耳练习报告】'];
    lines.push('时间：' + Store.fmtDate(rep.ts));
    lines.push('曲目：' + rep.melody);
    lines.push('模式：' + (isCont ? '连唱分析（速度 ' + (rep.bpm || S.bpm) + ' BPM）' : '跟唱'));
    if (rep.octaveShift) lines.push('八度：整体' + (rep.octaveShift > 0 ? '高' : '低') + '八度演唱（已归一化）');
    if (rep.octaveCount) lines.push('八度：' + rep.octaveCount + ' 个音为八度移位演唱（已归一化）');
    lines.push('得分：' + rep.score + ' / 100');
    if (isCont) {
      lines.push('音准：' + rep.pitchPct + ' 分｜完整度：' + rep.completeness + '%' + (rep.rhythmPct === null ? '' : '｜时值：' + rep.rhythmPct + ' 分'));
      lines.push('完成度：' + rep.okCount + '/' + rep.total + '，唱了 ' + rep.noteCount + ' 个音');
      if (rep.missed.length) lines.push('漏音：' + rep.missed.map(DSP.midiToName).join('、'));
      if (rep.extra.length) lines.push('多唱：' + rep.extra.map(DSP.midiToName).join('、'));
    } else {
      lines.push('完成度：' + rep.passed + '/' + rep.total);
    }
    lines.push('平均音准：' + (rep.avgCents || rep.avgCents === 0 ? '±' + fmt(rep.avgCents) + ' 音分' : '—'));
    lines.push('错音：' + (rep.wrongs.length ? rep.wrongs.length + ' 个' : '无'));
    rep.wrongs.forEach(function (w) {
      lines.push('  · ' + DSP.midiToName(w.target) + ' → 唱成 ' + DSP.midiToName(w.detected) + '（' + (w.cents > 0 ? '+' : '') + fmt(w.cents) + ' 音分）');
    });
    lines.push('建议：' + buildAdvice(rep));
    return lines.join('\n');
  }

  function saveReportImage(rep) {
    var cv = document.createElement('canvas');
    var scale = 2;
    cv.width = 600 * scale;
    cv.height = 900 * scale;
    var c = cv.getContext('2d');
    c.scale(scale, scale);
    var g = c.createLinearGradient(0, 0, 0, 900);
    g.addColorStop(0, '#101a2c');
    g.addColorStop(1, '#0b0f16');
    c.fillStyle = g;
    c.fillRect(0, 0, 600, 900);

    c.fillStyle = '#7ee787';
    c.font = '700 32px -apple-system, "PingFang SC", sans-serif';
    c.fillText('视唱练耳练习报告', 40, 78);
    c.fillStyle = '#8b98a9';
    c.font = '15px -apple-system, "PingFang SC", sans-serif';
    c.fillText(Store.fmtDate(rep.ts) + ' · ' + (rep.mode === 'continuous' ? '连唱模式' : '跟唱模式') + (rep.octaveShift || rep.octaveCount ? ' · 八度归一化' : ''), 40, 108);

    c.fillStyle = '#e6edf3';
    c.font = '700 92px -apple-system, "PingFang SC", sans-serif';
    c.fillText(String(rep.score), 40, 220);
    c.fillStyle = '#8b98a9';
    c.font = '20px -apple-system, "PingFang SC", sans-serif';
    c.fillText('/ 100 分', 40 + c.measureText(String(rep.score)).width + 14, 220);

    c.fillStyle = '#e6edf3';
    c.font = '19px -apple-system, "PingFang SC", sans-serif';
    c.fillText('曲目：' + rep.melody, 40, 280);
    if (rep.mode === 'continuous') {
      c.fillText('音准 ' + rep.pitchPct + ' · 完整度 ' + rep.completeness + '%' + (rep.rhythmPct === null ? '' : ' · 时值 ' + rep.rhythmPct), 40, 320);
      c.fillText('完成度：' + rep.okCount + '/' + rep.total, 40, 360);
      c.fillText('平均音准：' + (rep.avgCents || rep.avgCents === 0 ? '±' + fmt(rep.avgCents) + ' 音分' : '—'), 40, 400);
    } else {
      c.fillText('完成度：' + rep.passed + '/' + rep.total, 40, 320);
      c.fillText('平均音准：' + (rep.avgCents || rep.avgCents === 0 ? '±' + fmt(rep.avgCents) + ' 音分' : '—'), 40, 360);
      c.fillStyle = rep.wrongs.length ? '#f85149' : '#3fb950';
      c.fillText('错音：' + (rep.wrongs.length ? rep.wrongs.length + ' 个' : '无'), 40, 400);
    }

    c.fillStyle = '#8b98a9';
    c.font = '17px -apple-system, "PingFang SC", sans-serif';
    drawWrapped(c, buildAdvice(rep), 40, 470, 520, 28);

    if (rep.wrongs.length) {
      c.fillStyle = '#f85149';
      c.font = '15px -apple-system, "PingFang SC", sans-serif';
      var y = 640;
      rep.wrongs.slice(0, 4).forEach(function (w) {
        c.fillText('· ' + DSP.midiToName(w.target) + ' 唱成了 ' + DSP.midiToName(w.detected) + '（' + (w.cents > 0 ? '+' : '') + fmt(w.cents) + ' 音分）', 40, y);
        y += 26;
      });
    }

    c.fillStyle = '#5b6675';
    c.font = '14px -apple-system, "PingFang SC", sans-serif';
    c.fillText('视唱练耳 AI 陪练 · Demo v0.7', 40, 850);

    try {
      var a = document.createElement('a');
      a.download = '视唱练耳报告_' + new Date().toISOString().slice(0, 10) + '.png';
      a.href = cv.toDataURL('image/png');
      a.click();
      setStatus('报告图片已生成，请查看下载文件夹', 'ok');
    } catch (e) {
      setStatus('生成图片失败，可改用「复制报告」', 'err');
    }
  }

  function drawWrapped(c, text, x, y, maxWidth, lineHeight) {
    var line = '';
    for (var i = 0; i < text.length; i++) {
      var test = line + text[i];
      if (c.measureText(test).width > maxWidth && line) {
        c.fillText(line, x, y);
        line = text[i];
        y += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) c.fillText(line, x, y);
  }

  /* ---------------- 界面渲染 ---------------- */
  function renderMelodySel() {
    var cats = ['全部'].concat(DATA.CATS);
    var filter = $('catFilter');
    filter.innerHTML = '';
    cats.forEach(function (c) {
      var b = document.createElement('span');
      b.className = 'melChip cat' + (S.cat === c ? ' on' : '');
      b.textContent = c;
      b.onclick = function () { S.cat = c; renderMelodySel(); };
      filter.appendChild(b);
    });
    var wrap = $('melodySel');
    wrap.innerHTML = '';
    DATA.MELODIES.filter(function (m) { return S.cat === '全部' || m.cat === S.cat; })
      .forEach(function (m) {
        var b = document.createElement('span');
        b.className = 'melChip' + (m.id === S.melody.id ? ' on' : '');
        b.textContent = m.name;
        b.setAttribute('data-id', m.id);
        b.onclick = function () {
          S.melody = m;
          renderMelodySel();
          resetSession();
        };
        wrap.appendChild(b);
      });
    $('melodyTip').textContent = S.melody.tips || '先点「听整条」熟悉旋律，再开始唱。';
  }

  function syncInlineSibelius() {
    var box = $('sibeliusInline');
    var cv = $('practiceStaff');
    if (!box || !cv) return;
    var has = S.melody && S.melody.id === 'song-mel-twinkle' && window.SibeliusScores && window.SibeliusScores.twinkle;
    box.hidden = !has;
    cv.hidden = !!has;
    if (has) {
      var img = $('sibeliusInlineImg');
      if (img.getAttribute('src') !== window.SibeliusScores.twinkle.image) {
        img.src = window.SibeliusScores.twinkle.image;
      }
      updateSibeliusCursor(sibPracticeBeat(), 'twinkle');
    }
  }

  function renderStrip() {
    var sb = $('btnSibeliusPractice');
    if (sb) sb.hidden = true;
    syncVrvPractice();
    var wrap = $('noteStrip');
    wrap.innerHTML = '';
    S.melody.notes.forEach(function (midi, i) {
      var d = document.createElement('span');
      d.className = 'nchip';
      if (i === S.idx) d.className += ' active';
      if (i < S.results.length) d.className += S.results[i].pass ? ' done' : ' fail';
      var b = document.createElement('b');
      b.textContent = noteName(midi);
      var small = document.createElement('small');
      small.textContent = num(midi) + ' · ' + noteSf(midi);
      d.appendChild(b);
      d.appendChild(small);
      wrap.appendChild(d);
    });
    drawPracticeStaff();
  }

  /** 练习区五线谱：显示当前曲目，跟唱时高亮当前音 */
  function drawPracticeStaff() {
    var cv = $('practiceStaff');
    if (!cv) return;
    var dpr = window.devicePixelRatio || 1;
    var w = cv.clientWidth || 320;
    var h = cv.clientHeight || 110;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fbf9f2';
    ctx.fillRect(0, 0, w, h);
    var notes = (S.melody && S.melody.notes) || [];
    if (!notes.length) return;
    var R = window.SolfegeRhythm;
    if (!R) return;

    var durs = (S.melody.durations && S.melody.durations.length === notes.length)
      ? S.melody.durations : notes.map(function () { return 1; });
    var meter = S.melody.meter || [4, 4];
    var bpb = meter[0];
    var beatStarts = [];
    var acc = 0;
    notes.forEach(function (m, i) { beatStarts.push(acc); acc += durs[i]; });
    var totalBeats = acc;

    var gap = 8, top = 42;
    var lines = [top, top + gap, top + 2 * gap, top + 3 * gap, top + 4 * gap];
    var left = 88, right = w - 18;
    var maxShow = 12;
    var showAll = notes.length <= maxShow;
    var count = showAll ? notes.length : 8;
    var start = showAll ? 0 : Math.max(0, Math.min(notes.length - count, S.idx - 3));
    var end = start + count;
    var viewStart = beatStarts[start];
    var viewEnd = beatStarts[end - 1] + durs[end - 1];
    if (viewEnd - viewStart < 0.001) viewEnd = viewStart + 1;
    function xOf(beat) {
      return left + ((beat - viewStart) / (viewEnd - viewStart)) * (right - left);
    }

    // 标题
    ctx.fillStyle = '#7a7568';
    ctx.font = '10px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    var tip = showAll ? '' : ' · 第 ' + (start + 1) + '–' + (start + count) + ' 音 / 共 ' + notes.length + ' 音';
    ctx.fillText('五线谱 · ' + meter[0] + '/' + meter[1] + ' · ' + S.melody.name + tip, 8, 14);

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
    ctx.font = '64px "Times New Roman", "Apple Symbols", serif';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('𝄞', 8, lines[4] + 6);

    // 拍号（五线内）
    ctx.font = '700 15px "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(meter[0]), 68, lines[2] - 1);
    ctx.fillText(String(meter[1]), 68, lines[4] + 2);

    // 小节线
    var firstBar = Math.ceil((viewStart + 1e-6) / bpb) * bpb;
    for (var bb = firstBar; bb < viewEnd - 1e-6; bb += bpb) {
      var bx = xOf(bb) - 6;
      if (bx < left + 2) continue;
      ctx.strokeStyle = '#2b2b2b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx, lines[0] - 2);
      ctx.lineTo(bx, lines[4] + 2);
      ctx.stroke();
    }
    // 终止双线（窗口包含曲末）
    if (viewEnd >= totalBeats - 1e-6) {
      var fx = xOf(totalBeats);
      ctx.strokeStyle = '#2b2b2b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(fx - 5, lines[0] - 2);
      ctx.lineTo(fx - 5, lines[4] + 2);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fx, lines[0] - 2);
      ctx.lineTo(fx, lines[4] + 2);
      ctx.stroke();
    }

    var e4 = R.diatonicIndex(64);
    var stepH = gap / 2;
    function yOfMidi(m) { return lines[4] - (R.diatonicIndex(m) - e4) * stepH; }

    for (var ni = start; ni < end; ni++) {
      var midi = notes[ni];
      var x = xOf(beatStarts[ni]) + 5;
      var y = yOfMidi(midi);
      var up = R.diatonicIndex(midi) < R.diatonicIndex(71);
      var color = '#222222';
      if (ni < S.results.length) color = S.results[ni].pass ? '#1f9d55' : '#c0392b';
      var current = S.sub === 'sing' && ni === S.idx;
      if (current) color = '#d97706';

      // 加线
      if (y > lines[4] + 0.5) {
        for (var ly = lines[4] + gap; ly <= y + 0.2; ly += gap) {
          ctx.strokeStyle = '#b3ada0';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x - 6, ly); ctx.lineTo(x + 6, ly); ctx.stroke();
        }
      } else if (y < lines[0] - 0.5) {
        for (var ly2 = lines[0] - gap; ly2 >= y - 0.2; ly2 -= gap) {
          ctx.strokeStyle = '#b3ada0';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x - 6, ly2); ctx.lineTo(x + 6, ly2); ctx.stroke();
        }
      }

      // 升号
      if (R.isSharp(midi)) {
        ctx.fillStyle = color;
        ctx.font = '11px "Times New Roman", serif';
        ctx.textAlign = 'center';
        ctx.fillText('♯', x - 12, y + 3);
      }

      // 符头 + 符干
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.4, 3.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();

      var sx = x + (up ? 5 : -5);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, y + (up ? 1 : -1));
      ctx.lineTo(sx, y + (up ? -20 : 20));
      ctx.stroke();

      if (current) {
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 音名（间距足够时才标，避免重叠）
      if (count <= 8 || (ni === 0 || x - xOf(beatStarts[ni - 1]) >= 15)) {
        ctx.fillStyle = current ? '#d97706' : (ni < S.results.length ? color : '#8a8578');
        ctx.font = '8px -apple-system, "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(DSP.midiToName(midi), x, lines[4] + 18);
      }
    }
  }



  /* ---------- Verovio 专业排版引擎（MusicXML → SVG，支持全部曲目） ---------- */
  var VRV = { ready: false, cache: {}, tk: null, pNotes: [], rNotes: [], last: { practice: -1, rhythm: -1 }, current: { practice: null, rhythm: null }, tries: { practice: 0, rhythm: 0 } };
  function vrvInit() {
    return !!(window.verovio && verovio.toolkit);
  }
  function scoreEl(which) {
    return $(which === 'practice' ? 'vrvPracticeScore' : 'vrvRhythmScore');
  }
  function showScoreLoading(which, failed) {
    var el = scoreEl(which);
    if (!el || el.querySelector('svg')) return;
    el.innerHTML = '<div class="scoreLoading">' + (failed ? '谱面加载失败，正在重试…' : '谱面加载中…') + '</div>';
  }
  function scoreFallback(which) {
    if (which === 'practice') {
      var box = $('vrvPractice'), cv = $('practiceStaff');
      if (box) box.hidden = true;
      if (cv) { cv.hidden = false; if (typeof drawPracticeStaff === 'function') drawPracticeStaff(); }
    } else if (window.SolfegeRhythmGame && window.SolfegeRhythmGame.debug &&
               window.SolfegeRhythmGame.debug.fallbackCanvas) {
      window.SolfegeRhythmGame.debug.fallbackCanvas();
    }
    setStatus('专业谱面加载失败，已切回备用谱面');
  }
  function scheduleScoreRetry(id, which, attempt) {
    if (attempt >= 40) {
      var el = scoreEl(which);
      if (el) el.innerHTML = '<div class="scoreLoading">谱面加载失败，已切回备用谱面</div>';
      scoreFallback(which);
      return;
    }
    setTimeout(function () {
      if (VRV.current[which] !== id) return;
      renderVrv(id, which, attempt + 1);
    }, 350);
  }
  function renderVrv(id, which, attempt) {
    attempt = attempt || 0;
    var xml = window.ScoreXML && window.ScoreXML[id];
    var el = scoreEl(which);
    if (!xml || !el) return false;
    VRV.current[which] = id;
    if (VRV.cache[id]) {
      el.innerHTML = VRV.cache[id];
      var cached = Array.prototype.slice.call(el.querySelectorAll('g.note'));
      if (cached.length) {
        if (which === 'practice') VRV.pNotes = cached; else VRV.rNotes = cached;
        VRV.ready = true;
        VRV.last[which] = -1;
        highlightVrv(which, 0);
        return true;
      }
      delete VRV.cache[id];
    }
    if (!window.verovio || !verovio.toolkit) {
      showScoreLoading(which, attempt > 0);
      scheduleScoreRetry(id, which, attempt);
      return false;
    }
    if (!VRV.tk) {
      try { VRV.tk = new verovio.toolkit(); }
      catch (e) { VRV.tk = null; showScoreLoading(which, attempt > 0); scheduleScoreRetry(id, which, attempt); return false; }
    }
    try {
      VRV.tk.setOptions({ scale: 55, pageWidth: 1500, pageHeight: 30000, adjustPageHeight: true, header: 'none', footer: 'none' });
      VRV.tk.loadData(xml);
      var svg = VRV.tk.renderToSVG(1);
      // 早期 wasm 初始化时可能返回空 SVG：视为失败，不写缓存
      if (!svg || svg.length < 2000 || svg.indexOf('class="note"') < 0) throw new Error('empty score');
      VRV.cache[id] = svg;
      VRV.ready = true;
      el.innerHTML = svg;
      var notes = Array.prototype.slice.call(el.querySelectorAll('g.note'));
      if (which === 'practice') VRV.pNotes = notes; else VRV.rNotes = notes;
      VRV.last[which] = -1;
      highlightVrv(which, 0);
      return true;
    } catch (e) {
      VRV.tk = null;
      VRV.ready = false;
      showScoreLoading(which, attempt > 0);
      scheduleScoreRetry(id, which, attempt);
      return false;
    }
  }
  function highlightVrv(which, idx) {
    var score = $(which === 'practice' ? 'vrvPracticeScore' : 'vrvRhythmScore');
    var ring = $(which === 'practice' ? 'vrvPracticeRing' : 'vrvRhythmRing');
    var notes = which === 'practice' ? VRV.pNotes : VRV.rNotes;
    if (!score || !ring || !notes.length) return;
    var i = Math.max(0, Math.min(notes.length - 1, idx));
    if (VRV.last[which] === i) return;
    VRV.last[which] = i;
    var el = notes[i];
    var br = el.getBoundingClientRect();
    var cr = score.getBoundingClientRect();
    ring.hidden = false;
    ring.style.left = (br.left - cr.left + br.width / 2) + 'px';
    ring.style.top = (br.top - cr.top + br.height / 2) + 'px';
    var wrap = $(which === 'practice' ? 'vrvPractice' : 'vrvRhythm');
    if (wrap) {
      var target = br.top - cr.top - wrap.clientHeight / 2 + br.height / 2;
      if (target > wrap.scrollTop + wrap.clientHeight - 70 || target < wrap.scrollTop + 30) {
        wrap.scrollTop = Math.max(0, target);
      }
    }
  }
  window.SolfegeScoreEngine = {
    render: renderVrv,
    highlight: highlightVrv,
    ready: function () { return VRV.ready; },
    debug: function () { return { ready: VRV.ready, tk: !!VRV.tk, cache: Object.keys(VRV.cache), p: VRV.pNotes.length, r: VRV.rNotes.length, last: VRV.last, pending: VRV.pendingReq }; }
  };
  function syncVrvPractice() {
    var box = $('vrvPractice'), cv = $('practiceStaff');
    if (!box || !cv) return;
    var id = S.melody && S.melody.id;
    var key = id ? 'melody:' + id : '';
    var has = !!(id && window.ScoreXML && window.ScoreXML[key]);
    box.hidden = !has;
    cv.hidden = true;  // 全部练习曲目都用 Verovio 渲染
    var si = $('sibeliusInline');
    if (si) si.hidden = true;
    if (has) {
      renderVrv(key, 'practice');
      highlightVrv('practice', S.idx);
    }
  }

  /* ---------- Sibelius 截图查看器（保留，不再默认使用） ---------- */

  var SIB = { id: null };
  function sibData() {
    return (SIB.id && window.SibeliusScores) ? window.SibeliusScores[SIB.id] : null;
  }
  function sibPracticeBeat() {
    var d = (S.melody && S.melody.durations) || [];
    var b = 0;
    var n = Math.min(S.idx, (S.melody && S.melody.notes.length) || 0);
    for (var i = 0; i < n; i++) b += d[i] || 1;
    return b;
  }
  function updateSibeliusCursor(beat, scoreId) {
    var d = (scoreId && window.SibeliusScores && window.SibeliusScores[scoreId]) || sibData();
    if (!d) return;
    var bpb = 4;
    var totalBars = d.systems.length * 6;
    var bar = Math.max(0, Math.min(totalBars - 1, Math.floor(beat / bpb)));
    var sysIdx = bar < 6 ? 0 : 1;
    var local = bar % 6;
    var sys = d.systems[sysIdx];
    var frac = Math.max(0, Math.min(1, (beat % bpb) / bpb));
    var x = (sys.bars[local] + frac * (sys.bars[local + 1] - sys.bars[local])) / d.width;
    var top = sys.y[0] / d.height;
    var bot = sys.y[1] / d.height;
    var pct = { left: (x * 100) + '%', top: (top * 100) + '%', height: ((bot - top) * 100) + '%' };
    ['scoreModalCursor', 'sibeliusInlineCursor'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.style.left = pct.left;
      el.style.top = pct.top;
      el.style.height = pct.height;
    });
  }
  function openSibelius(scoreId, beat) {
    var d = window.SibeliusScores && window.SibeliusScores[scoreId];
    if (!d) return;
    SIB.id = scoreId;
    $('scoreModalImg').src = d.image;
    $('scoreModal').hidden = false;
    updateSibeliusCursor(beat || 0);
  }
  function closeSibelius() {
    $('scoreModal').hidden = true;
    SIB.id = null;
  }
  window.SolfegeScoreViewer = {
    open: openSibelius,
    update: updateSibeliusCursor,
    close: closeSibelius,
    isOpen: function () { return $('scoreModal') && !$('scoreModal').hidden; }
  };

  function renderTarget() {
    if (S.melody && S.melody.id === 'song-mel-twinkle') highlightVrv('practice', S.idx);
    if (S.idx < S.melody.notes.length) {
      var midi = S.melody.notes[S.idx];
      $('targetName').innerHTML = noteName(midi) + '<span class="sf" id="targetSolfege">' + noteSf(midi) + '</span>';
      $('targetHz').textContent = fmt(DSP.midiToFreq(midi), 1) + ' Hz';
    } else {
      $('targetName').innerHTML = '完成';
      $('targetHz').textContent = '本次 ' + S.results.length + ' 个音';
    }
  }

  function renderLive(freq, targetMidi, cents, clarity, octLabel) {
    var nameEl = $('noteName');
    if (freq <= 0) {
      nameEl.classList.add('idle');
      nameEl.textContent = '♪';
      $('noteFreq').textContent = '没有检测到稳定音高';
      $('centsValue').textContent = '';
      $('centsValue').className = 'cents';
      $('meterNeedle').style.left = '50%';
      return;
    }
    var midi = DSP.freqToMidi(freq);
    var nearest = Math.round(midi);
    nameEl.classList.remove('idle');
    nameEl.textContent = DSP.midiToName(nearest);
    $('noteFreq').textContent = sf(nearest) + ' · ' + fmt(freq, 1) + ' Hz';
    if (cents !== undefined && cents !== null) {
      $('centsValue').textContent = (cents > 0 ? '+' : '') + fmt(cents) + ' 音分' + (octLabel ? '（' + octLabel + '）' : '');
      $('centsValue').className = 'cents ' + (Math.abs(cents) <= 15 ? 'good' : Math.abs(cents) <= 40 ? 'mid' : 'bad');
      $('meterNeedle').style.left = Math.max(0, Math.min(100, 50 + (cents / 50) * 45)) + '%';
    }
  }

  function updateFree(freq, clarity, relativeToNearest) {
    if (freq <= 0) { renderLive(0, 0, null, clarity); return; }
    var midi = DSP.freqToMidi(freq);
    var nearest = Math.round(midi);
    var cents = relativeToNearest ? (midi - nearest) * 100 : (midi - nearest) * 100;
    renderLive(freq, nearest, cents, clarity);
  }

  function drawTrace() {
    var cv = $('trace');
    if (!cv) return;
    if (!S.traceCtx) S.traceCtx = cv.getContext('2d');
    var ctx = S.traceCtx;
    var dpr = window.devicePixelRatio || 1;
    var w = cv.clientWidth || 320;
    var h = cv.clientHeight || 84;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    ctx.fillRect(0, 0, w, h);

    if (S.mode === 'practice' && S.sub === 'continuous') {
      drawContinuousTrace(ctx, w, h);
      return;
    }

    var targetMidi = S.melody.notes[Math.min(S.idx, S.melody.notes.length - 1)];
    ctx.strokeStyle = 'rgba(120,230,180,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(120,230,180,0.85)';
    ctx.font = '10px sans-serif';
    ctx.fillText(DSP.midiToName(targetMidi), 4, h / 2 - 5);

    if (S.trace.length > 1) {
      ctx.strokeStyle = 'rgba(120,190,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      S.trace.forEach(function (f, i) {
        var midi = DSP.freqToMidi(f);
        var cents = (midi - targetMidi) * 100;
        var x = (i / (S.trace.length - 1)) * w;
        var y = h / 2 - (cents / 100) * (h / 2 - 6);
        y = Math.max(3, Math.min(h - 3, y));
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }

  function drawContinuousTrace(ctx, w, h) {
    var beatMs = 60000 / S.bpm;
    var beats = beatsOf(S.melody);
    var totalBeats = beats.reduce(function (a, b) { return a + b; }, 0);
    var targetDur = totalBeats * beatMs;
    var recDur = S.rec.length ? S.rec[S.rec.length - 1].t - S.recStartT : 0;
    var span = Math.max(targetDur * 1.15, recDur * 1.05, 2000);
    var midis = S.melody.notes.slice();
    S.rec.forEach(function (p) { if (p.freq) midis.push(DSP.freqToMidi(p.freq)); });
    var lo = Math.min.apply(null, midis) - 1;
    var hi = Math.max.apply(null, midis) + 1;
    var xOfMidi = function (m) { return w - 10 - ((m - lo) / Math.max(1, hi - lo)) * (w - 20); };
    var yOfT = function (t) { return (t / span) * (h - 6) + 3; };

    // 目标音（绿色条）
    var acc = 0;
    S.melody.notes.forEach(function (m, i) {
      var startT = acc * beatMs;
      var endT = (acc + (beats[i] || 1)) * beatMs;
      acc += beats[i] || 1;
      ctx.fillStyle = (i === S.idx) ? 'rgba(126,231,135,0.55)' : 'rgba(120,230,180,0.22)';
      ctx.fillRect(xOfMidi(m) - 3, yOfT(startT), 6, Math.max(2, yOfT(endT) - yOfT(startT)));
    });
    // 实际唱的音高轨迹（蓝色）
    if (S.rec.length > 1) {
      ctx.strokeStyle = 'rgba(120,190,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      var started = false;
      S.rec.forEach(function (p) {
        if (!p.freq) { started = false; return; }
        var x = xOfMidi(DSP.freqToMidi(p.freq));
        var y = yOfT(p.t - S.recStartT);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(139,152,169,0.85)';
    ctx.font = '9px sans-serif';
    ctx.fillText('目标 ' + totalBeats + ' 拍 · ' + S.bpm + ' BPM', 4, h - 4);
  }

  function renderHistory() {
    var recs = Store.load();
    var list = $('historyList');
    list.innerHTML = '';
    if (!recs.length) {
      list.innerHTML = '<div class="empty">还没有练习记录，练一次试试</div>';
    } else {
      recs.slice(-8).reverse().forEach(function (r) {
        var row = document.createElement('div');
        row.className = 'histItem';
        var left = document.createElement('span');
        var tag = document.createElement('em');
        tag.textContent = r.mode === 'rhythm' ? '节奏' : r.mode === 'continuous' ? '连唱' : '跟唱';
        left.appendChild(tag);
        var title = r.mode === 'rhythm' ? (r.chart + ' · ' + r.grade) : r.melody;
        left.appendChild(document.createTextNode(Store.fmtDate(r.ts) + ' · ' + title));
        var right = document.createElement('b');
        right.textContent = r.score + ' 分';
        row.appendChild(left);
        row.appendChild(right);
        list.appendChild(row);
      });
    }
    drawHistoryChart(recs);
  }

  function drawHistoryChart(recs) {
    var cv = $('historyCanvas');
    if (!cv) return;
    if (!S.histCtx) S.histCtx = cv.getContext('2d');
    var ctx = S.histCtx;
    var dpr = window.devicePixelRatio || 1;
    var w = cv.clientWidth || 320;
    var h = cv.clientHeight || 110;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, 0, w, h);
    var data = recs.slice(-20);
    if (!data.length) {
      ctx.fillStyle = '#5b6675';
      ctx.font = '12px sans-serif';
      ctx.fillText('练习后这里会出现得分趋势', 12, h / 2);
      return;
    }
    var pad = 10;
    var stepX = data.length > 1 ? (w - pad * 2) / (data.length - 1) : 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    [0, 50, 100].forEach(function (v) {
      var y = pad + (1 - v / 100) * (h - pad * 2);
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(126,231,135,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    data.forEach(function (r, i) {
      var x = pad + stepX * i;
      var val = r.mode === 'rhythm' ? Math.max(0, Math.min(100, r.accuracy || 0)) : Math.max(0, Math.min(100, r.score));
      var y = pad + (1 - val / 100) * (h - pad * 2);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = '#7ee787';
    data.forEach(function (r, i) {
      var x = pad + stepX * i;
      var val = r.mode === 'rhythm' ? Math.max(0, Math.min(100, r.accuracy || 0)) : Math.max(0, Math.min(100, r.score));
      var y = pad + (1 - val / 100) * (h - pad * 2);
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  /* ---------------- 状态切换 ---------------- */
  function resetSession() {
    if (S.sub === 'continuous') {
      S.rec = [];
      S.recOn = false;
      setRecStatus('未开始');
      $('result').hidden = true;
      S.report = null;
      setStatus('连唱：点开始 → 4 拍预备 → 唱完整条 → 停止分析');
      return;
    }
    S.idx = 0;
    S.results = [];
    S.holdStart = 0;
    S.wrong = { note: null, since: 0 };
    S.judgeWin = [];
    S.noteStart = performance.now();
    S.trace = [];
    setHold(0);
    $('result').hidden = true;
    S.report = null;
    renderStrip();
    renderTarget();
    if (S.running) {
      var midi = S.melody.notes[0];
      setStatus('请唱：' + noteName(midi) + '（' + noteSf(midi) + '）');
    } else {
      setStatus('点击「开始」，唱准每个音（支持高/低八度）');
    }
  }

  function setSub(sub) {
    S.sub = sub;
    $('subSing').classList.toggle('on', sub === 'sing');
    $('subCont').classList.toggle('on', sub === 'continuous');
    $('singBlock').hidden = sub !== 'sing';
    $('contBlock').hidden = sub !== 'continuous';
    if (S.running) {
      S.running = false;
      cancelAnimationFrame(S.raf);
      stopAudio();
      $('btnStart').textContent = '开始';
    }
    resetSession();
    drawTrace();
    drawPracticeStaff();
  }

  function setMode(m) {
    S.mode = m;
    $('tabPractice').classList.toggle('on', m === 'practice');
    $('tabFree').classList.toggle('on', m === 'free');
    $('tabHistory').classList.toggle('on', m === 'history');
    $('practicePanel').hidden = m !== 'practice';
    $('freePanel').hidden = m !== 'free';
    $('historyPanel').hidden = m !== 'history';
    var isHistory = m === 'history';
    $('liveCard').hidden = isHistory;
    $('mainBtns').hidden = isHistory;
    if (isHistory) $('result').hidden = true;
    if (m !== 'rhythm') $('rhythmPanel').hidden = true;
    $('tabRhythm').classList.toggle('on', m === 'rhythm');
    $('rhythmPanel').hidden = m !== 'rhythm';
    if (m === 'rhythm') {
      $('liveCard').hidden = true;
      $('mainBtns').hidden = true;
      $('result').hidden = true;
      if (S.running) { stopAudio(); $('btnStart').textContent = '开始'; }
      if (window.SolfegeRhythmGame) window.SolfegeRhythmGame.activate();
    } else if (S.mode !== 'rhythm' && window.SolfegeRhythmGame) {
      window.SolfegeRhythmGame.deactivate();
    }
    if (m === 'practice') {
      resetSession();
      requestAnimationFrame(function () {
        syncVrvPractice();
        if (S.melody) highlightVrv('practice', S.idx);
      });
    }
    else if (m === 'free') setStatus('自由检测：唱任意音，看音名、唱名与音分偏差');
    else if (m === 'history') renderHistory();
    drawTrace();
  }

  /* ---------------- 偏好保存 ---------------- */
  function savePrefs() {
    try {
      localStorage.setItem('solfege_pref_v2', JSON.stringify({
        solfegeMode: S.solfegeMode, bpm: S.bpm, tone: S.tone, metronome: S.metronome, refOctave: S.refOctave
      }));
    } catch (e) { /* ignore */ }
  }
  function loadPrefs() {
    try {
      var raw = localStorage.getItem('solfege_pref_v2');
      if (!raw) return;
      var p = JSON.parse(raw);
      if (p.solfegeMode === 'movable') S.solfegeMode = 'movable';
      if (p.bpm) S.bpm = p.bpm;
      if (p.tone) S.tone = p.tone;
      if (typeof p.metronome === 'boolean') S.metronome = p.metronome;
      if (typeof p.refOctave === 'number') S.refOctave = p.refOctave;
    } catch (e) { /* ignore */ }
  }
  function syncSettings() {
    $('btnSfFixed').classList.toggle('on', S.solfegeMode === 'fixed');
    $('btnSfMovable').classList.toggle('on', S.solfegeMode === 'movable');
    $('btnBpm60').classList.toggle('on', S.bpm === 60);
    $('btnBpm80').classList.toggle('on', S.bpm === 80);
    $('btnBpm100').classList.toggle('on', S.bpm === 100);
    $('btnTonePiano').classList.toggle('on', S.tone === 'piano');
    $('btnToneSine').classList.toggle('on', S.tone === 'sine');
    $('btnMetro').classList.toggle('on', S.metronome);
    $('btnMetro').textContent = S.metronome ? '开' : '关';
    $('btnRefOct0').classList.toggle('on', S.refOctave === 0);
    $('btnRefOctDown').classList.toggle('on', S.refOctave === -1);
    $('btnRefOctUp').classList.toggle('on', S.refOctave === 1);
  }

  function bind() {
    $('tabPractice').onclick = function () { setMode('practice'); };
    $('tabRhythm').onclick = function () { setMode('rhythm'); };
    $('tabFree').onclick = function () { setMode('free'); };
    $('tabHistory').onclick = function () { setMode('history'); };
    $('subSing').onclick = function () { setSub('sing'); };
    $('subCont').onclick = function () { setSub('continuous'); };
    if ($('scoreModalClose')) $('scoreModalClose').onclick = closeSibelius;
    (function bootVrv() {
      if (vrvInit()) { if (S.melody) renderVrv('melody:' + S.melody.id, 'practice'); }
      else setTimeout(bootVrv, 250);
    })();
    window.addEventListener('load', function () {
      setTimeout(function () {
        if (S.mode === 'practice') syncVrvPractice();
      }, 200);
    });
    if ($('scoreModal')) $('scoreModal').onclick = function (e) {
      if (e.target && e.target.id === 'scoreModal') closeSibelius();
    };

    $('btnSfFixed').onclick = function () { S.solfegeMode = 'fixed'; savePrefs(); syncSettings(); renderStrip(); renderTarget(); };
    $('btnSfMovable').onclick = function () { S.solfegeMode = 'movable'; savePrefs(); syncSettings(); renderStrip(); renderTarget(); };
    [60, 80, 100].forEach(function (b) {
      var id = 'btnBpm' + b;
      $(id).onclick = function () { S.bpm = b; savePrefs(); syncSettings(); };
    });
    $('btnTonePiano').onclick = function () { S.tone = 'piano'; savePrefs(); syncSettings(); };
    $('btnToneSine').onclick = function () { S.tone = 'sine'; savePrefs(); syncSettings(); };
    $('btnMetro').onclick = function () {
      S.metronome = !S.metronome;
      savePrefs();
      syncSettings();
      if (S.metronome && S.running) startMetronome(); else stopMetronome();
    };
    $('btnRefOct0').onclick = function () { S.refOctave = 0; savePrefs(); syncSettings(); };
    $('btnRefOctDown').onclick = function () { S.refOctave = -1; savePrefs(); syncSettings(); };
    $('btnRefOctUp').onclick = function () { S.refOctave = 1; savePrefs(); syncSettings(); };

    $('btnStart').onclick = function () {
      if (S.running) {
        var wasCont = S.sub === 'continuous';
        if (wasCont) {
          stopContinuous();   // 先用录音帧分析，再关麦克风
          stopAudio();
          setIdleLive();
        } else {
          stopAudio();
          setStatus('已停止');
          setIdleLive();
        }
        $('btnStart').textContent = '开始';
        return;
      }
      setStatus('正在请求麦克风权限…');
      startAudio().then(function () {
        S.running = true;
        if (S.sub === 'continuous') {
          $('btnStart').textContent = '停止并分析';
          beginContinuous();
        } else {
          $('btnStart').textContent = '停止';
          resetSession();
          var midi = S.melody.notes[0];
          setStatus('请唱：' + noteName(midi) + '（' + noteSf(midi) + '）');
          if (S.metronome) startMetronome();
        }
        if (S.demoMode) startDemoSinging();
        loop();
      }).catch(function (err) {
        setStatus('无法使用麦克风：' + (err && err.message ? err.message : '请允许麦克风权限') + '（需 https 或 localhost）', 'err');
      });
    };

    $('btnReset').onclick = function () {
      if (S.running) {
        stopAudio();
        $('btnStart').textContent = '开始';
      }
      resetSession();
      drawTrace();
    };
    $('btnRef').onclick = function () {
      if (S.mode === 'practice' && S.idx < S.melody.notes.length) playTone(S.melody.notes[S.idx] + 12 * S.refOctave, 0, 0.9);
    };
    var refAll = function () {
      if (!S.audio.ctx) return;
      var beatMs = 60000 / S.bpm;
      var beats = beatsOf(S.melody);
      var acc = 0;
      S.melody.notes.forEach(function (m, i) {
        var dur = (beats[i] || 1) * beatMs / 1000;
        playTone(m + 12 * S.refOctave, acc * beatMs / 1000, Math.max(0.25, dur * 0.9));
        acc += (beats[i] || 1);
      });
    };
    $('btnRefAll').onclick = refAll;
    $('btnRefAll2').onclick = refAll;

    $('btnStdTone').onclick = function () {
      playTone(69, 0, 1.1); // A4 = 440Hz 标准音
      setStatus('标准音 A4 = 440 Hz', 'ok');
      var b = $('btnStdTone');
      b.classList.add('flash');
      setTimeout(function () { b.classList.remove('flash'); }, 500);
    };
    $('btnCopyReport').onclick = function () {
      if (!S.report) return;
      var text = reportText(S.report);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { setStatus('报告已复制，可直接粘贴到文档里', 'ok'); })
          .catch(function () { fallbackCopy(text); });
      } else fallbackCopy(text);
    };
    $('btnSaveReport').onclick = function () { if (S.report) saveReportImage(S.report); };
    $('btnClearHistory').onclick = function () { Store.clear(); renderHistory(); setStatus('记录已清空'); };
    window.addEventListener('resize', function () { drawTrace(); drawPracticeStaff(); });
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); setStatus('报告已复制', 'ok'); }
    catch (e) { setStatus('复制失败，请手动选择文本', 'err'); }
    document.body.removeChild(ta);
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    bind();
    if (window.SolfegeRhythmGame) {
      window.SolfegeRhythmGame.attach({
        onResult: function (rep) {
          Store.add(rep);
          renderHistory();
        }
      });
    }
    loadPrefs();
    syncSettings();
    renderMelodySel();
    resetSession();
    setMode('practice');
    renderHistory();
    drawTrace();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // 本地文件提示（file:// 无麦克风权限）
  if (location.protocol === 'file:') {
    setTimeout(function () { setStatus('本地文件演示模式：点「开始」自动模拟演唱；真实麦克风请用 localhost 或在线版', 'warn'); }, 600);
  }

  // 测试钩子（无头浏览器模拟演唱用，不影响真实使用）
  window.__solfegeDebug = {
    setPitch: function (f) { S.testPitch = f || 0; },
    state: S,
    modes: { setMode: setMode, setSub: setSub },
    report: function () { return S.report; }
  };
})();
