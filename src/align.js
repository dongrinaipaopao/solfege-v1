/* 连唱分析：音高轨迹 → 音符切分 → 与目标音序列对齐 → 评分 */
(function (root) {
  'use strict';

  function midiOf(freq) { return 69 + 12 * Math.log2(freq / 440); }

  /**
   * 八度折叠：把相对于目标音的音分偏差折到 ±600 内。
   * 返回 {oct: 八度偏移, resid: 折叠后音分}，例如 -1150 → {oct:-1, resid:+50}
   */
  function foldCents(cents) {
    var oct = Math.round(cents / 1200);
    return { oct: oct, resid: cents - 1200 * oct };
  }

  function median(arr) {
    if (!arr.length) return 0;
    var a = arr.slice().sort(function (x, y) { return x - y; });
    return a[Math.floor(a.length / 2)];
  }

  /**
   * 把 [{t, freq}] 轨迹切成音符段。
   * @param {Array} track 帧序列（freq=0 表示静音）
   * @param {{minDur?:number,maxGap?:number,centTol?:number,minFrames?:number}} [opts]
   * @returns {Array<{startT:number,endT:number,dur:number,freq:number,midi:number}>}
   */
  function segment(track, opts) {
    opts = opts || {};
    var minDur = opts.minDur || 150;
    var maxGap = opts.maxGap || 170;
    var centTol = opts.centTol || 70;
    var minFrames = opts.minFrames || 5;
    var notes = [];
    var cur = null;

    function close() {
      if (!cur) return;
      var dur = cur.lastT - cur.startT;
      if (dur >= minDur && cur.freqs.length >= minFrames) {
        var f = median(cur.freqs);
        notes.push({
          startT: cur.startT,
          endT: cur.lastT,
          dur: dur,
          freq: f,
          midi: midiOf(f)
        });
      }
      cur = null;
    }

    for (var i = 0; i < track.length; i++) {
      var p = track[i];
      if (!p || !p.freq) { close(); continue; }
      var m = midiOf(p.freq);
      if (!cur) {
        cur = { startT: p.t, lastT: p.t, freqs: [p.freq], midis: [m] };
        continue;
      }
      var gap = p.t - cur.lastT;
      var meanMidi = cur.midis.reduce(function (a, b) { return a + b; }, 0) / cur.midis.length;
      if (gap > maxGap || Math.abs(m - meanMidi) * 100 > centTol) {
        close();
        cur = { startT: p.t, lastT: p.t, freqs: [p.freq], midis: [m] };
      } else {
        cur.freqs.push(p.freq);
        cur.midis.push(m);
        cur.lastT = p.t;
      }
    }
    close();
    return notes;
  }

  /**
   * 目标音序列 vs 实际唱出的音序列做编辑距离对齐（允许漏音/多音）。
   * @param {Array<{midi:number}>} targets
   * @param {Array<{midi:number,dur:number,freq:number}>} sung
   * @returns {{pairs:Array<{ti:number,si:number,cents:number}>, missed:number[], extra:number[]}}
   */
  function align(targets, sung) {
    var n = targets.length, m = sung.length;
    var INS = 1.1; // 漏音 / 多音惩罚（半音数）
    var dp = [];
    for (var i = 0; i <= n; i++) {
      dp.push(new Array(m + 1));
      dp[i][0] = i * INS;
    }
    for (var j = 0; j <= m; j++) dp[0][j] = j * INS;

    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var sub = Math.abs(targets[i - 1].midi - sung[j - 1].midi) + dp[i - 1][j - 1];
        var del = dp[i - 1][j] + INS;
        var ins = dp[i][j - 1] + INS;
        dp[i][j] = Math.min(sub, del, ins);
      }
    }

    var pairs = [], missed = [], extra = [];
    i = n; j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0) {
        var subCost = Math.abs(targets[i - 1].midi - sung[j - 1].midi);
        if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < 1e-9) {
          var cents = (sung[j - 1].midi - targets[i - 1].midi) * 100;
          pairs.push({ ti: i - 1, si: j - 1, cents: cents });
          i--; j--;
          continue;
        }
      }
      if (i > 0 && (j === 0 || Math.abs(dp[i][j] - (dp[i - 1][j] + INS)) < 1e-9)) {
        missed.push(i - 1);
        i--;
      } else {
        extra.push(j - 1);
        j--;
      }
    }
    pairs.sort(function (a, b) { return a.ti - b.ti; });
    // 过短的多余音（<180ms）视为噪声，不计入“多唱”
    var extraF = extra.filter(function (j) { return sung[j].dur >= 180; });
    return { pairs: pairs, missed: missed.sort(function (a, b) { return a - b; }), extra: extraF.sort(function (a, b) { return a - b; }) };
  }

  /**
   * 综合评分。
   * @param {Array<{midi:number,beats?:number}>} targets
   * @param {Array<{midi:number,dur:number,freq:number}>} sung
   * @param {number} bpm 参考速度（用于时值判定）
   */
  function score(targets, sung, bpm, opts) {
    bpm = bpm || 80;
    opts = opts || {};
    var octaveTolerant = opts.octaveTolerant !== false;

    // 估算整体八度偏移（-2…+2），选对齐代价最小的
    var octaveShift = 0;
    if (octaveTolerant) {
      var bestCost = Infinity;
      for (var k = -2; k <= 2; k++) {
        var adj = targets.map(function (t) { return { midi: t.midi + 12 * k, beats: t.beats }; });
        var alt = align(adj, sung);
        var cost = 0;
        alt.pairs.forEach(function (p) { cost += Math.abs(p.cents) / 100; });
        cost += (alt.missed.length + alt.extra.length) * 1.2;
        if (cost < bestCost - 1e-9) { bestCost = cost; octaveShift = k; }
        else if (Math.abs(cost - bestCost) < 1e-9 && k === 0) { octaveShift = 0; }
      }
    }
    var shiftedTargets = octaveShift === 0 ? targets : targets.map(function (t) {
      return { midi: t.midi + 12 * octaveShift, beats: t.beats };
    });

    var al = align(shiftedTargets, sung);
    var tolerance = 50; // 音分
    var okPairs = al.pairs.filter(function (p) { return Math.abs(p.cents) <= tolerance; });
    var wrongPairs = al.pairs.filter(function (p) { return Math.abs(p.cents) > tolerance; });

    var centsArr = okPairs.map(function (p) { return Math.abs(p.cents); });
    var avgCents = centsArr.length ? centsArr.reduce(function (a, b) { return a + b; }, 0) / centsArr.length : 0;

    // 音准：在“唱到的音”中，音高正确的比例 + 偏差
    var pitchPct = al.pairs.length
      ? Math.max(0, Math.min(100, (okPairs.length / al.pairs.length) * 100 - avgCents * 0.8))
      : 0;
    // 完整度：唱对的目标音占比（错音算没唱对）
    var completeness = targets.length ? (okPairs.length / targets.length) * 100 : 0;

    // 时值（节奏）：匹配音的“实际/谱面”时长比，先按中位数归一化（消除整体速度差异）
    var rhythmPct = null;
    var matched = al.pairs.filter(function (p) {
      var t = targets[p.ti];
      return t.beats && t.beats > 0;
    });
    if (matched.length >= 3) {
      var ratios = matched.map(function (p) {
        var expected = targets[p.ti].beats * (60000 / bpm);
        return sung[p.si].dur / expected;
      });
      var base = median(ratios);
      if (base > 0) {
        var errs = ratios.map(function (r) { return Math.abs(r / base - 1); });
        var meanErr = errs.reduce(function (a, b) { return a + b; }, 0) / errs.length;
        rhythmPct = Math.max(0, Math.min(100, (1 - meanErr / 0.6) * 100));
      }
    }

    var composite;
    if (rhythmPct === null) {
      composite = Math.round(pitchPct * 0.65 + completeness * 0.35);
    } else {
      composite = Math.round(pitchPct * 0.5 + completeness * 0.3 + rhythmPct * 0.2);
    }

    return {
      pairs: al.pairs,
      missed: al.missed,
      extra: al.extra,
      wrong: wrongPairs,
      okCount: okPairs.length,
      pitchPct: Math.round(pitchPct),
      completeness: Math.round(completeness),
      rhythmPct: rhythmPct === null ? null : Math.round(rhythmPct),
      avgCents: avgCents,
      octaveShift: octaveShift,
      score: composite
    };
  }

  root.SolfegeAlign = { segment: segment, align: align, score: score, foldCents: foldCents, midiOf: midiOf, median: median };
})(typeof window !== 'undefined' ? window : globalThis);
