// 从谱面/练习数据生成 MusicXML（含调号与正确临时记号的拼写）
global.window = global;
require(process.cwd() + '/src/melody.js');
require(process.cwd() + '/src/rhythm.js');
const R = global.SolfegeRhythm;
const M = global.SolfegeData;
const fs = require('fs');

const SHARP = [['C',0],['C',1],['D',0],['D',1],['E',0],['F',0],['F',1],['G',0],['G',1],['A',0],['A',1],['B',0]];
const FLAT  = [['C',0],['D',-1],['D',0],['E',-1],['E',0],['F',0],['G',-1],['G',0],['A',-1],['A',0],['B',-1],['B',0]];
const TYPE = { 4:['whole',0], 3:['half',1], 2:['half',0], 1.5:['quarter',1], 1:['quarter',0], 0.75:['eighth',1], 0.5:['eighth',0], 0.25:['16th',0], 0.125:['32nd',0] };

const MAJOR_PCS = {
  0: [0,2,4,5,7,9,11], 1: [7,9,11,0,2,4,6], 2: [2,4,6,7,9,11,1], 3: [9,11,1,2,4,6,8],
  4: [4,6,8,9,11,1,3], 5: [11,1,3,4,6,8,10], '-1': [5,7,9,10,0,2,4],
  '-2': [10,0,2,3,5,7,9], '-3': [3,5,7,8,10,0,2]
};
function keyFor(id, tonic) {
  if (id === 'scale-am') return { fifths: 0, mode: 'minor', spell: 'sharp', pcs: [9,11,0,2,4,5,7] };
  if (/^scale-/.test(id) || /^penta-/.test(id)) {
    const map = { 0: 0, 7: 1, 5: -1, 2: 2, 9: 3, 4: 4, 11: 5 };
    if (Object.prototype.hasOwnProperty.call(map, tonic)) {
      return { fifths: map[tonic], mode: 'major', spell: map[tonic] < 0 ? 'flat' : 'sharp', pcs: MAJOR_PCS[map[tonic]] };
    }
  }
  return { fifths: 0, mode: 'major', spell: 'sharp', pcs: MAJOR_PCS[0] };
}

function pitch(midi, key) {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  const sp = (key.spell === 'flat' ? FLAT : SHARP)[pc];
  return { step: sp[0], alter: sp[1], oct: Math.floor(midi / 12) - 1 };
}

function noteXml(midi, dur, div, key, beams, acc) {
  const p = pitch(midi, key);
  const [type, dots] = TYPE[dur] || ['quarter', 0];
  let s = '      <note>\n        <pitch><step>' + p.step + '</step>' +
    (p.alter ? '<alter>' + p.alter + '</alter>' : '') +
    '<octave>' + p.oct + '</octave></pitch>\n';
  s += '        <duration>' + Math.round(dur * div) + '</duration>\n        <voice>1</voice>\n        <type>' + type + '</type>\n';
  if (dots) s += '        <dot/>\n';
  if (acc) s += '        <accidental>' + acc + '</accidental>\n';
  if (beams && beams.length) {
    for (var bi = 0; bi < beams.length; bi++) s += '        <beam number="' + (bi + 1) + '">' + beams[bi] + '</beam>\n';
  }
  s += '      </note>\n';
  return s;
}

function restXml(dur, div) {
  const [type, dots] = TYPE[dur] || ['quarter', 0];
  return '      <note><rest/><duration>' + Math.round(dur * div) + '</duration><voice>1</voice><type>' + type + '</type>' + (dots ? '<dot/>' : '') + '</note>\n';
}

function build(item) {
  const div = 8, bpb = item.meter[0], bt = item.meter[1];
  const notes = item.notes, durs = item.durations, pit = item.pitches;
  const total = Math.max(...notes.map((b, i) => b + durs[i]));
  const bars = Math.max(1, Math.ceil(total / bpb));
  const key = item.key;
  let x = '<?xml version="1.0" encoding="UTF-8"?>\n';
  x += '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n';
  x += '<score-partwise version="4.0">\n  <work><work-title>' + item.name.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</work-title></work>\n';
  x += '  <identification><creator type="composer">视唱练耳 AI 陪练</creator></identification>\n';
  x += '  <part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list>\n  <part id="P1">\n';
  for (let bar = 0; bar < bars; bar++) {
    x += '    <measure number="' + (bar + 1) + '">\n';
    if (bar === 0) {
      x += '      <attributes><divisions>' + div + '</divisions>' +
        '<key><fifths>' + key.fifths + '</fifths><mode>' + key.mode + '</mode></key>' +
        '<time><beats>' + bpb + '</beats><beat-type>' + bt + '</beat-type></time>' +
        '<clef><sign>G</sign><line>2</line></clef></attributes>\n';
      x += '      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' + item.bpm + '</per-minute></metronome></direction-type><sound tempo="' + item.bpm + '"/></direction>\n';
    }
    const inBar = [];
    for (let i = 0; i < notes.length; i++) {
      const m = Math.floor(notes[i] / bpb + 1e-9);
      if (m === bar) inBar.push({ off: notes[i] - m * bpb, dur: durs[i], midi: pit[i] });
    }
    inBar.sort((a, b) => a.off - b.off);
    // 符杠：同一拍内连续的八分/十六分音符
    (function assignBeams(barNotes) {
      var i = 0;
      while (i < barNotes.length) {
        var n = barNotes[i];
        if (n.dur === 0.5 || n.dur === 0.25) {
          var beat = Math.floor(n.off + 1e-9);
          var g = [n], j = i + 1;
          while (j < barNotes.length && barNotes[j].dur === n.dur &&
                 Math.floor(barNotes[j].off + 1e-9) === beat &&
                 Math.abs(barNotes[j].off - (g[g.length - 1].off + g[g.length - 1].dur)) < 1e-9) {
            g.push(barNotes[j]); j++;
          }
          if (g.length > 1) {
            g.forEach(function (x, k) {
              var pos = k === 0 ? 'begin' : (k === g.length - 1 ? 'end' : 'continue');
              x.beams = [pos];
              if (n.dur === 0.25) x.beams.push(pos);
            });
            i = j; continue;
          }
        }
        i++;
      }
    })(inBar);
    let cur = 0;
    for (const n of inBar) {
      if (n.off > cur + 1e-9) x += restXml(n.off - cur, div);
      var pc = ((Math.round(n.midi) % 12) + 12) % 12;
      var acc = null;
      if (key.pcs && key.pcs.indexOf(pc) < 0) {
        var pp = pitch(n.midi, key);
        if (pp.alter > 0) acc = 'sharp';
        else if (pp.alter < 0) acc = 'flat';
      }
      x += noteXml(n.midi, n.dur, div, key, n.beams, acc);
      cur = n.off + n.dur;
    }
    if (cur < bpb - 1e-9) x += restXml(bpb - cur, div);
    if (bar === bars - 1) {
      x += '      <barline location="right"><bar-style>light-heavy</bar-style></barline>\n';
    }
    x += '    </measure>\n';
  }
  x += '  </part>\n</score-partwise>\n';
  return x;
}

const out = {};
R.CHARTS.forEach(c => {
  const key = { fifths: 0, mode: 'major', spell: 'sharp', pcs: MAJOR_PCS[0] };
  out['chart:' + c.id] = build({
    name: c.name, bpm: c.bpm, meter: c.meter || [4, 4],
    notes: c.notes, durations: c.durations || c.notes.map(() => 1),
    pitches: c.pitches || c.notes.map(() => 71), key: key
  });
});
M.MELODIES.forEach(m => {
  let beat = 0;
  const notes = [], durs = [];
  m.notes.forEach((p, i) => {
    notes.push(beat);
    const d = (m.durations && m.durations[i]) || (m.beats && m.beats[i]) || 1;
    durs.push(d); beat += d;
  });
  const key = keyFor(m.id, m.tonic || 0);
  out['melody:' + m.id] = build({
    name: m.name, bpm: 80, meter: m.meter || [4, 4],
    notes: notes, durations: durs, pitches: m.notes.slice(), key: key
  });
});
fs.writeFileSync(process.cwd() + '/src/score_xml.js', 'window.ScoreXML = ' + JSON.stringify(out) + ';\n');
console.log('scores', Object.keys(out).length, 'KB', Math.round(fs.statSync(process.cwd() + '/src/score_xml.js').size / 1024));
