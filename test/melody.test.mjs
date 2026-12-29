// 曲目库 + 唱名/简谱工具单测（固定调 / 首调 / 节奏时值）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'pitch.js'), 'utf8'))();
new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'melody.js'), 'utf8'))();

const DSP = globalThis.PitchDSP;
const M = globalThis.SolfegeData;

let pass = 0, total = 0;
function eq(label, got, want) {
  total++; const ok = got === want; if (ok) pass++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(38)} got ${String(got).padEnd(10)} want ${want}`);
}
function ok(label, cond, extra = '') {
  total++; if (cond) pass++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label.padEnd(38)} ${extra}`);
}

// 固定调
eq('固定调 C4 → do', M.solfege(60), 'do');
eq('固定调 D4 → re', M.solfege(62), 're');
eq('固定调 E4 → mi', M.solfege(64), 'mi');
eq('固定调 F4 → fa', M.solfege(65), 'fa');
eq('固定调 G4 → sol', M.solfege(67), 'sol');
eq('固定调 A4 → la', M.solfege(69), 'la');
eq('固定调 B4 → si', M.solfege(71), 'si');
eq('固定调 C#4 → ♯do', M.solfege(61), '♯do');
eq('固定调 F#4 → ♯fa', M.solfege(66), '♯fa');

// 首调
eq('首调 G 大调 G4 → do', M.solfege(67, 'movable', 7), 'do');
eq('首调 G 大调 A4 → re', M.solfege(69, 'movable', 7), 're');
eq('首调 G 大调 B4 → mi', M.solfege(71, 'movable', 7), 'mi');
eq('首调 G 大调 C5 → fa', M.solfege(72, 'movable', 7), 'fa');
eq('首调 F 大调 F4 → do', M.solfege(65, 'movable', 5), 'do');
eq('首调 F 大调 B♭4 → fa', M.solfege(70, 'movable', 5), 'fa');
eq('首调 a 小调 A4 → do', M.solfege(69, 'movable', 9), 'do');

// 标签
eq('label 固定调 C4', M.label(60), 'C4（do）');
eq('label 首调 G4(tonic G)', M.label(67, 'movable', 7), 'G4（do）');

// 简谱
eq('简谱 C4', M.numbered(60), '1');
eq('简谱 D4', M.numbered(62), '2');
eq('简谱 B4', M.numbered(71), '7');
eq('简谱 C5 高音', M.numbered(72), '1̇');
eq('简谱 G5(tonic G) 高音', M.numbered(79, 7), '1̇');
eq('简谱 F#4(tonic C)', M.numbered(66), '♯4');
eq('简谱 B♭4(tonic F) → 4', M.numbered(70, 5), '4');

// 曲库
ok('曲目数量 ≥ 28', M.MELODIES.length >= 28, `共 ${M.MELODIES.length} 首`);
ok('6 个分类都有曲目', M.CATS.length === 6 && M.CATS.every((c) => M.MELODIES.some((m) => m.cat === c)), M.CATS.join('/'));
ok('id 唯一', new Set(M.MELODIES.map((m) => m.id)).size === M.MELODIES.length);
ok('音域 C2–C6', M.MELODIES.every((m) => m.notes.every((n) => n >= 36 && n <= 84)));
ok('主音 pitch class 合法', M.MELODIES.every((m) => Number.isInteger(m.tonic) && m.tonic >= 0 && m.tonic <= 11));
ok('音符数量 3–20', M.MELODIES.every((m) => m.notes.length >= 3 && m.notes.length <= 20));
ok('所有音可生成唱名', M.MELODIES.every((m) => m.notes.every((n) => /^♯?(do|re|mi|fa|sol|la|si)$/.test(M.solfege(n)))));
ok('所有音可生成简谱', M.MELODIES.every((m) => m.notes.every((n) => /^♯?[1-7][̇.]?$/.test(M.numbered(n, m.tonic)))));

// 时值
ok('beatsOf 默认全为 1', (function () {
  const m = M.MELODIES.find((x) => x.id === 'scale-c-up');
  return M.beatsOf(m).every((b) => b === 1) && M.beatsOf(m).length === m.notes.length;
})());
ok('节奏类有 beats 且长度匹配', (function () {
  const r = M.MELODIES.filter((x) => x.cat === '节奏');
  return r.length >= 3 && r.every((m) => Array.isArray(m.beats) && m.beats.length === m.notes.length);
})());
ok('节奏类时值总和合理（1–8 拍）', M.MELODIES.filter((x) => x.cat === '节奏').every((m) => {
  const s = m.beats.reduce((a, b) => a + b, 0);
  return s >= 1 && s <= 8;
}));

console.log(`\n结果：${pass}/${total} 通过`);
process.exit(pass === total ? 0 : 1);
