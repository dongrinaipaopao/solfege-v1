/* 节奏游戏：谱面数据 + 判定 + 计分（纯逻辑，可单测） */
(function (root) {
  'use strict';

  var PERFECT_MS = 80;
  var GOOD_MS = 160;

  // 谱面：notes 为“拍”位置（从 0 开始），bpm 决定速度
  var CHARTS = [
    { id: 'warmup', name: '热身 8 拍', bpm: 100, level: '新手', meter: [4, 4],
      notes: [0, 1, 1.5, 2, 3, 4, 5, 6], durations: [1, 0.5, 0.5, 1, 1, 1, 1, 2] },
    { id: 'quarter', name: '四分音符', bpm: 72, level: '新手', meter: [4, 4],
      notes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], durations: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
    { id: 'eighth', name: '八分音符', bpm: 72, level: '进阶', meter: [4, 4],
      notes: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5],
      durations: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5] },
    { id: 'dotted', name: '附点节奏', bpm: 80, level: '进阶', meter: [4, 4],
      notes: [0, 1.5, 2, 3.5, 4, 5.5, 6, 7.5],
      durations: [1.5, 0.5, 1.5, 0.5, 1.5, 0.5, 1.5, 0.5] },
    { id: 'sync', name: '切分节奏', bpm: 80, level: '挑战', meter: [4, 4],
      notes: [0, 1, 1.5, 2.5, 3, 4, 5, 5.5, 6.5, 7],
      durations: [1, 0.5, 1, 0.5, 1, 1, 0.5, 1, 0.5, 1] },
    { id: 'waltz', name: '3/4 圆舞曲', bpm: 96, level: '进阶', meter: [3, 4],
      notes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], durations: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
    { id: 'combo', name: '综合练习', bpm: 92, level: '挑战', meter: [4, 4],
      notes: [0, 1, 1.5, 2, 4, 5, 5.5, 6, 7, 8, 9, 9.5, 10],
      durations: [1, 0.5, 0.5, 2, 1, 0.5, 0.5, 1, 1, 1, 0.5, 0.5, 2] },
    // 带休止符：♩ 𝄽 ♩ 𝄽 | ♩ ♩ 𝄽 ♩ | 𝄻 𝅗𝅥
    { id: 'rest', name: '空拍练习', bpm: 80, level: '进阶', meter: [4, 4],
      notes: [0, 2, 4, 5, 7, 10], durations: [1, 1, 1, 1, 1, 2] },
  ];

  function judge(deltaMs) {
    var d = Math.abs(deltaMs);
    if (d <= PERFECT_MS) return 'perfect';
    if (d <= GOOD_MS) return 'good';
    return 'miss';
  }

  function summarize(totalNotes, counts) {
    var perfect = counts.perfect || 0;
    var good = counts.good || 0;
    var miss = counts.miss || 0;
    var score = perfect * 100 + good * 50;
    var maxScore = totalNotes * 100;
    var accuracy = maxScore ? (perfect + good * 0.5) / totalNotes : 0;
    var grade = accuracy >= 0.95 ? 'S' : accuracy >= 0.85 ? 'A' : accuracy >= 0.7 ? 'B' : accuracy >= 0.5 ? 'C' : 'D';
    return {
      total: totalNotes,
      perfect: perfect,
      good: good,
      miss: miss,
      score: score,
      maxScore: maxScore,
      accuracy: Math.round(accuracy * 1000) / 10,
      grade: grade
    };
  }

  /** 谱面合法性检查（供单测使用） */

  // ---------- 完整旋律谱（按小节构建，保证每小节时值对齐） ----------
  function melFromBars(id, name, bpm, meter, bars, level) {
    var beatsPerBar = meter[0];
    var beat = 0, notes = [], durs = [], pitches = [];
    bars.forEach(function (bar) {
      var b = 0;
      bar.forEach(function (n) {
        notes.push(beat + b);
        durs.push(n[1]);
        pitches.push(n[0]);
        b += n[1];
      });
      beat += beatsPerBar;
    });
    return { id: id, name: name, bpm: bpm, level: level || '挑战', meter: meter,
      notes: notes, durations: durs, pitches: pitches };
  }

  (function addFullSongs() {
    var breezeA = [
      [[67, 1], [69, 0.5], [71, 0.5], [72, 1], [71, 0.5], [69, 0.5]],
      [[67, 1], [64, 0.5], [67, 0.5], [69, 2]],
      [[72, 1], [69, 1], [67, 0.5], [69, 0.5], [71, 1]],
      [[72, 1.5], [71, 0.5], [67, 2]]
    ];
    var breezeB = [
      [[74, 0.5], [72, 0.5], [71, 1], [69, 0.5], [67, 0.5], [69, 1]],
      [[72, 1], [71, 0.5], [69, 0.5], [67, 2]],
      [[69, 0.5], [71, 0.5], [72, 1], [74, 0.5], [72, 0.5], [71, 1]],
      [[72, 1.5], [71, 0.5], [69, 2]]
    ];
    var rainA = [
      [[64, 1], [67, 0.5], [69, 0.25], [67, 0.25], [64, 1], [62, 1]],
      [[64, 0.5], [65, 0.5], [67, 1], [65, 0.5], [64, 0.5], [62, 1]],
      [[60, 1.5], [62, 0.5], [64, 0.5], [65, 0.5], [67, 1]],
      [[69, 2], [67, 1], [64, 1]]
    ];
    var rainB = [
      [[72, 0.5], [71, 0.5], [69, 0.5], [67, 0.5], [69, 1], [67, 0.5], [64, 0.5]],
      [[65, 0.5], [67, 0.5], [69, 1], [71, 0.5], [72, 0.5], [74, 1]],
      [[72, 0.5], [69, 0.5], [67, 1], [65, 0.5], [64, 0.5], [62, 1]],
      [[64, 1.5], [62, 0.5], [60, 2]]
    ];
    var starA = [
      [[72, 1], [71, 0.5], [69, 0.5], [67, 1]],
      [[69, 1], [71, 0.5], [72, 0.5], [74, 1]],
      [[72, 1.5], [71, 0.5], [69, 1]],
      [[67, 1], [66, 0.5], [67, 0.5], [72, 1]]
    ];
    var starB = [
      [[74, 1], [72, 1], [71, 1]],
      [[69, 1], [71, 0.5], [72, 0.5], [74, 1]],
      [[72, 1], [71, 1], [69, 1]],
      [[67, 1.5], [69, 0.5], [72, 1]]
    ];
    var twinkle = [
      [[60, 1], [60, 1], [67, 1], [67, 1]],
      [[69, 1], [69, 1], [67, 2]],
      [[65, 1], [65, 1], [64, 1], [64, 1]],
      [[62, 1], [62, 1], [60, 2]],
      [[67, 1], [67, 1], [65, 1], [65, 1]],
      [[64, 1], [64, 1], [62, 2]],
      [[67, 1], [67, 1], [65, 1], [65, 1]],
      [[64, 1], [64, 1], [62, 2]],
      [[60, 1], [60, 1], [67, 1], [67, 1]],
      [[69, 1], [69, 1], [67, 2]],
      [[65, 1], [65, 1], [64, 1], [64, 1]],
      [[62, 1], [62, 1], [60, 2]]
    ];
    function cat() { return Array.prototype.concat.apply([], arguments); }
    var songs = [
      melFromBars('mel-breeze', '晚风（完整版）', 96, [4, 4], cat(breezeA, breezeA, breezeB, breezeB, breezeA)),
      melFromBars('mel-rain', '雨巷（完整版·十六分）', 84, [4, 4], cat(rainA, rainA, rainB, rainB, rainA)),
      melFromBars('mel-starry', '星空（完整版·3/4）', 100, [3, 4], cat(starA, starA, starB, starA, starB, starA)),
      melFromBars('mel-twinkle', '小星星（完整版）', 108, [4, 4], twinkle)
    ];
    songs.forEach(function (c) { CHARTS.push(c); });
    // 同步到「练习」曲库（跟唱 / 连唱）
    if (root.SolfegeData && root.SolfegeData.MELODIES) {
      songs.forEach(function (c) {
        root.SolfegeData.MELODIES.push({
          id: 'song-' + c.id,
          name: c.name.replace('（完整版）', '').replace('（完整版·十六分）', '').replace('（完整版·3/4）', ''),
          cat: '旋律',
          tonic: 0,
          notes: c.pitches.slice(),
          durations: c.durations.slice(),
          beats: c.durations.slice(),
          meter: c.meter,
          tips: '完整旋律视唱：先分段慢速，注意长音要保持住时值。'
        });
      });
    }
  })();

  function validateChart(chart) {
    if (!chart || !chart.notes || !chart.notes.length) return false;
    if (!(chart.bpm >= 40 && chart.bpm <= 200)) return false;
    if (chart.meter && (!Array.isArray(chart.meter) || chart.meter.length !== 2 || chart.meter[0] < 2 || chart.meter[0] > 12)) return false;
    if (chart.durations) {
      if (!Array.isArray(chart.durations) || chart.durations.length !== chart.notes.length) return false;
      if (chart.durations.some(function (d) { return !(d > 0); })) return false;
      var totalDur = chart.notes[0];
      for (var k = 0; k < chart.notes.length; k++) {
        if (chart.notes[k] < totalDur - 1e-9) return false; // 不允许重叠
        totalDur = chart.notes[k] + chart.durations[k];
      }
      if (chart.meter) {
        var bars = chart.meter[0];
        var beats = totalDur;
        if (Math.abs(beats / bars - Math.round(beats / bars)) > 1e-6) return false; // 总时值须为整小节
      }
    }
    if (chart.pitches) {
      if (!Array.isArray(chart.pitches) || chart.pitches.length !== chart.notes.length) return false;
      if (chart.pitches.some(function (m) { return !(m >= 48 && m <= 88); })) return false;
    }
    var prev = -1;
    for (var i = 0; i < chart.notes.length; i++) {
      if (typeof chart.notes[i] !== 'number' || chart.notes[i] < 0) return false;
      if (chart.notes[i] <= prev) return false;
      prev = chart.notes[i];
    }
    return true;
  }

    // 五线谱：midi → 全音阶序号（C0=0, D0=1 … B0=6, C1=7）
  var DIATONIC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  function diatonicIndex(midi) {
    var m = Math.round(midi);
    var pc = ((m % 12) + 12) % 12;
    var oct = Math.floor(m / 12) - 1;
    return oct * 7 + DIATONIC[pc];
  }
  function isSharp(midi) {
    var pc = ((Math.round(midi) % 12) + 12) % 12;
    return [1, 3, 6, 8, 10].indexOf(pc) >= 0;
  }
  function pitchName(midi) {
    var names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    var m = Math.round(midi);
    return names[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  }

  root.SolfegeRhythm = {
    PERFECT_MS: PERFECT_MS,
    GOOD_MS: GOOD_MS,
    CHARTS: CHARTS,
    judge: judge,
    summarize: summarize,
    validateChart: validateChart,
    diatonicIndex: diatonicIndex,
    isSharp: isSharp,
    pitchName: pitchName
  };
})(typeof window !== 'undefined' ? window : globalThis);
