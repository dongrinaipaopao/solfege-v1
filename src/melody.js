/* 曲目库 + 唱名/简谱工具（固定调 / 首调） */
(function (root) {
  'use strict';

  var DEG = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];
  var REL = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  var SHARP = [false, true, false, true, false, false, true, false, true, false, true, false];
  var NUM = [1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6, 7];

  var CATS = ['音阶', '音程', '和弦', '五声', '节奏', '旋律'];

  var MELODIES = [
    // ---------------- 音阶 ----------------
    { id: 'scale-c-up', name: 'C 大调音阶（上行）', cat: '音阶', tonic: 0, notes: [60, 62, 64, 65, 67, 69, 71, 72], tips: '注意半音位置：3–4、7–1 之间只隔半音。' },
    { id: 'scale-c-down', name: 'C 大调音阶（下行）', cat: '音阶', tonic: 0, notes: [72, 71, 69, 67, 65, 64, 62, 60], tips: '下行容易偏低，注意气息支撑。' },
    { id: 'scale-g', name: 'G 大调音阶', cat: '音阶', tonic: 7, notes: [67, 69, 71, 72, 74, 76, 78, 79], tips: 'F 要唱成 ♯F（升 fa），首调时是第 7 级。' },
    { id: 'scale-f', name: 'F 大调音阶', cat: '音阶', tonic: 5, notes: [65, 67, 69, 70, 72, 74, 76, 77], tips: 'B 要唱成 ♭B（降 si），首调时是第 4 级。' },
    { id: 'scale-am', name: 'a 自然小调音阶', cat: '音阶', tonic: 9, notes: [57, 59, 60, 62, 64, 65, 67, 69], tips: '自然小调：2–3、5–6 之间是半音。' },

    // ---------------- 音程 ----------------
    { id: 'int-m2', name: '小二度', cat: '音程', tonic: 0, notes: [60, 61, 60, 62], tips: '小二度最紧张，先在心里听到“半音”。' },
    { id: 'int-M2', name: '大二度', cat: '音程', tonic: 0, notes: [60, 62, 60, 64], tips: '大二度＝全音，注意别唱成半音。' },
    { id: 'int-M3', name: '大三度', cat: '音程', tonic: 0, notes: [60, 64, 60, 65], tips: '大三度是明亮色彩，可对照 do–mi。' },
    { id: 'int-P4', name: '纯四度', cat: '音程', tonic: 0, notes: [60, 65, 60, 67], tips: '纯四度上行要站住，不要滑音。' },
    { id: 'int-P5', name: '纯五度', cat: '音程', tonic: 0, notes: [60, 67, 60, 69], tips: '纯五度是空五度色彩，注意高音别偏低。' },
    { id: 'int-M6', name: '大六度', cat: '音程', tonic: 0, notes: [60, 69, 60, 67], tips: '大六度跨度大，先找高音的“位置”。' },
    { id: 'int-P8', name: '纯八度', cat: '音程', tonic: 0, notes: [60, 72, 60, 67], tips: '八度最容易偏低，高音要多给一点气息。' },

    // ---------------- 和弦 ----------------
    { id: 'chord-C', name: 'C 大三和弦（分解）', cat: '和弦', tonic: 0, notes: [60, 64, 67, 72], tips: '大三和弦＝大三度＋小三度。' },
    { id: 'chord-G', name: 'G 大三和弦（分解）', cat: '和弦', tonic: 7, notes: [67, 71, 74, 79], tips: '注意 ♯F 的音准。' },
    { id: 'chord-F', name: 'F 大三和弦（分解）', cat: '和弦', tonic: 5, notes: [65, 69, 72, 77], tips: '注意 ♭B 的音准。' },
    { id: 'chord-Am', name: 'a 小三和弦（分解）', cat: '和弦', tonic: 9, notes: [57, 60, 64, 69], tips: '小三和弦＝小三度＋大三度。' },
    { id: 'chord-arp', name: 'C 大调琶音（do–mi–sol–do）', cat: '和弦', tonic: 0, notes: [60, 64, 67, 72, 67, 64, 60], tips: '琶音上下行各一遍，注意换声区。' },

    // ---------------- 五声 ----------------
    { id: 'penta-C', name: '五声音阶（C 宫）', cat: '五声', tonic: 0, notes: [60, 62, 64, 67, 69, 72], tips: '五声音阶没有 4、7 级。' },
    { id: 'penta-G', name: '五声音阶（G 宫）', cat: '五声', tonic: 7, notes: [67, 69, 71, 74, 76, 79], tips: 'G 宫五声：宫商角徵羽。' },
    { id: 'penta-D', name: '五声音阶（D 宫）', cat: '五声', tonic: 2, notes: [62, 64, 66, 69, 71, 74], tips: '注意 ♯F 的音准。' },

    // ---------------- 节奏（单音时值练习） ----------------
    { id: 'rhythm-quarter', name: '四分音符（平稳）', cat: '节奏', tonic: 0, notes: [60, 60, 60, 60], beats: [1, 1, 1, 1], tips: '“哒 哒 哒 哒”，每个音一样长。' },
    { id: 'rhythm-eighth', name: '八分组合', cat: '节奏', tonic: 0, notes: [60, 60, 60, 60, 60, 60], beats: [0.5, 0.5, 1, 0.5, 0.5, 1], tips: '“哒哒 哒，哒哒 哒”，短音不要拖。' },
    { id: 'rhythm-dotted', name: '附点节奏', cat: '节奏', tonic: 0, notes: [60, 60, 60, 60], beats: [1.5, 0.5, 1.5, 0.5], tips: '附点＝长音占 3 份、短音占 1 份。' },
    { id: 'rhythm-sync', name: '切分节奏', cat: '节奏', tonic: 0, notes: [60, 60, 60], beats: [0.5, 1, 0.5], tips: '重音移到中间那个音。' },

    // ---------------- 公版旋律 ----------------
    { id: 'mel-twinkle', name: '小星星（第一句）', cat: '旋律', tonic: 0, notes: [60, 60, 67, 67, 69, 69, 67], tips: '先听整条，再跟着唱。' },
    { id: 'mel-tiger', name: '两只老虎（前四音）', cat: '旋律', tonic: 0, notes: [60, 62, 64, 60], tips: '级进为主，注意二度不要唱大。' },
    { id: 'mel-ode', name: '欢乐颂（第一句）', cat: '旋律', tonic: 0, notes: [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62], tips: '注意第 7 音到第 8 音的半音。' },
    { id: 'mel-bee', name: '小蜜蜂（第一句）', cat: '旋律', tonic: 0, notes: [67, 64, 64, 65, 62, 62, 60, 62, 64, 65, 67, 67, 67], tips: '跳进较多，先慢速再提速。' },
    { id: 'mel-birthday', name: '生日快乐（前两句）', cat: '旋律', tonic: 0, meter: [3, 4], notes: [67, 67, 69, 67, 72, 71, 67, 67, 69, 67, 74, 72], tips: '注意 6 度、7 度跳进。' },
    { id: 'mel-jingle', name: '铃儿响叮当（第一句）', cat: '旋律', tonic: 0, notes: [64, 64, 64, 64, 64, 64, 64, 67, 60, 62, 64], tips: '同音重复要稳定，不要越唱越高。' }
  ];

  function pcOf(midi) { return ((Math.round(midi) % 12) + 12) % 12; }

  function solfege(midi, mode, tonic) {
    mode = mode || 'fixed';
    tonic = tonic || 0;
    var pc = pcOf(midi);
    var rel = mode === 'movable' ? ((pc - tonic + 12) % 12) : pc;
    return (SHARP[rel] ? '♯' : '') + DEG[REL[rel]];
  }

  function label(midi, mode, tonic) {
    var name = root.PitchDSP ? root.PitchDSP.midiToName(midi) : String(midi);
    return name + '（' + solfege(midi, mode, tonic) + '）';
  }

  function numbered(midi, tonic) {
    tonic = tonic || 0;
    var pc = pcOf(midi);
    var rel = (pc - tonic + 12) % 12;
    var s = String(NUM[rel]);
    if (SHARP[rel]) s = '♯' + s;
    var octave = Math.floor(midi / 12) - 1;
    var tonicOctave = Math.floor(tonic / 12) + 4;
    if (octave > tonicOctave) s += '̇';
    if (octave < tonicOctave) s += '.';
    return s;
  }

  function beatsOf(m) {
    return m.beats || m.notes.map(function () { return 1; });
  }

  root.SolfegeData = {
    CATS: CATS,
    MELODIES: MELODIES,
    solfege: solfege,
    label: label,
    numbered: numbered,
    beatsOf: beatsOf
  };
})(typeof window !== 'undefined' ? window : globalThis);
