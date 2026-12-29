// 节奏游戏逻辑单测：判定窗口 / 计分 / 等级 / 谱面合法性
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'rhythm.js'), 'utf8'))();
const R = globalThis.SolfegeRhythm;

let pass = 0, total = 0;
function eq(label, got, want) {
  total++; const ok = got === want; if (ok) pass++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(36)} got ${String(got).padEnd(9)} want ${want}`);
}
function ok(label, cond, extra = '') {
  total++; if (cond) pass++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label.padEnd(36)} ${extra}`);
}

// 判定窗口
eq('偏差 0ms → perfect', R.judge(0), 'perfect');
eq('偏差 +79ms → perfect', R.judge(79), 'perfect');
eq('偏差 -80ms → perfect', R.judge(-80), 'perfect');
eq('偏差 +81ms → good', R.judge(81), 'good');
eq('偏差 +160ms → good', R.judge(160), 'good');
eq('偏差 -161ms → miss', R.judge(-161), 'miss');
eq('偏差 +400ms → miss', R.judge(400), 'miss');

// 计分与等级
{
  const s = R.summarize(10, { perfect: 10, good: 0, miss: 0 });
  eq('全完美得分', s.score, 1000);
  eq('全完美准确率', s.accuracy, 100);
  eq('全完美等级 S', s.grade, 'S');
}
{
  const s = R.summarize(10, { perfect: 5, good: 5, miss: 0 });
  eq('5 完美 5 良好得分', s.score, 750);
  eq('5 完美 5 良好准确率', s.accuracy, 75);
  eq('75% → B', s.grade, 'B');
}
{
  const s = R.summarize(10, { perfect: 8, good: 1, miss: 1 });
  eq('8P1G1M 准确率', s.accuracy, 85);
  eq('85% → A', s.grade, 'A');
}
{
  const s = R.summarize(8, { perfect: 0, good: 0, miss: 8 });
  eq('全错得分 0', s.score, 0);
  eq('全错等级 D', s.grade, 'D');
}
{
  const s = R.summarize(10, { perfect: 10, good: 0, miss: 0 });
  eq('满分 1000（10 音）', s.maxScore, 1000);
}

// 谱面
ok('谱面数量 ≥ 6', R.CHARTS.length >= 6, `${R.CHARTS.length} 首`);
ok('所有谱面合法', R.CHARTS.every(R.validateChart));
ok('谱面 id 唯一', new Set(R.CHARTS.map((c) => c.id)).size === R.CHARTS.length);
ok('有新手谱面（≤8 音）', R.CHARTS.some((c) => c.notes.length <= 8));
ok('难度标签齐全', R.CHARTS.every((c) => ['新手', '进阶', '挑战'].includes(c.level)));
ok('BPM 在 40–200', R.CHARTS.every((c) => c.bpm >= 40 && c.bpm <= 200));
ok('非法谱面会被拒绝', R.validateChart({ bpm: 80, notes: [0, 0, 1] }) === false && R.validateChart(null) === false);

// 时值数组
ok('所有谱面都有时值数组', R.CHARTS.every((c) => Array.isArray(c.durations) && c.durations.length === c.notes.length));
ok('总时值都是整小节', R.CHARTS.every((c) => {
  const end = Math.max(...c.notes.map((b, i) => b + c.durations[i]));
  return Math.abs(end / c.meter[0] - Math.round(end / c.meter[0])) < 1e-6;
}));
ok('音符不重叠', R.CHARTS.every((c) => c.notes.every((b, i) => i === 0 || b >= c.notes[i - 1] + c.durations[i - 1] - 1e-9)));
ok('时值只允许常见音值', R.CHARTS.every((c) => c.durations.every((d) => [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4].includes(d))));
ok('热身谱含二分音符（时值 2）', R.CHARTS.find((c) => c.id === 'warmup').durations.includes(2));

console.log(`\n结果：${pass}/${total} 通过`);
process.exit(pass === total ? 0 : 1);
