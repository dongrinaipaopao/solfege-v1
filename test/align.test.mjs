// 连唱分析单测：音符切分 / 序列对齐 / 综合评分
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'align.js'), 'utf8'))();
const A = globalThis.SolfegeAlign;

let pass = 0, total = 0;
function ok(label, cond, extra = '') {
  total++; if (cond) pass++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label.padEnd(40)} ${extra}`);
}
function near(label, got, want, tol) {
  const c = Math.abs(got - want) <= tol;
  ok(label, c, `got ${typeof got === 'number' ? got.toFixed(1) : got}, want ${want}±${tol}`);
}

const SR = 48000;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 生成一段帧序列：每段音符 + 静音间隔
function track(notes, { dur = 400, gap = 120, step = 16 } = {}) {
  const out = [];
  let t = 1000;
  notes.forEach((m) => {
    const freq = Array.isArray(m) ? m[0] : hz(m);
    const d = Array.isArray(m) ? m[1] : dur;
    for (let x = 0; x < d; x += step) out.push({ t: t + x, freq });
    t += d;
    for (let x = 0; x < gap; x += step) out.push({ t: t + x, freq: 0 });
    t += gap;
  });
  return out;
}

// ---------- segment ----------
{
  const segs = A.segment(track([60, 62, 64]), { minDur: 120, maxGap: 100 });
  ok('切分 3 个音', segs.length === 3, `得到 ${segs.length}`);
  ok('切分音高正确', segs.map((s) => Math.round(s.midi)).join(',') === '60,62,64', segs.map((s) => Math.round(s.midi)).join(','));
  ok('切分时长为正', segs.every((s) => s.dur >= 300 && s.dur <= 900), segs.map((s) => Math.round(s.dur)).join('/'));
}
{
  // 音高有小幅波动（±30 音分）仍应是一个音
  const wob = [];
  let t = 0;
  for (let i = 0; i < 25; i++) {
    const c = Math.sin(i / 3) * 30; // 音分波动
    wob.push({ t: t + i * 16, freq: 440 * Math.pow(2, ((60 - 69) * 100 + c) / 1200) });
  }
  const segs = A.segment(wob, { minDur: 120, maxGap: 100 });
  ok('小幅波动识别为 1 个音', segs.length === 1, `得到 ${segs.length}`);
}
{
  const segs = A.segment(track([60, 60], { gap: 200 }), { minDur: 120, maxGap: 100 });
  ok('同音重复被间隔切成 2 段', segs.length === 2, `得到 ${segs.length}`);
}

// ---------- align ----------
{
  const targets = [60, 62, 64, 65].map((m) => ({ midi: m }));
  const sung = [60, 62, 65].map((m) => ({ midi: m, dur: 400 }));
  const r = A.align(targets, sung);
  ok('对齐 3 对（漏 1 个）', r.pairs.length === 3 && r.missed.length === 1, `pairs=${r.pairs.length} missed=${r.missed.length}`);
  ok('漏掉的是第 3 个音', r.missed[0] === 2);
  ok('第 3 对错位到 65', r.pairs[2].ti === 3 && sung[r.pairs[2].si].midi === 65);
}
{
  const targets = [60, 62].map((m) => ({ midi: m }));
  const sung = [60, 62, 64].map((m) => ({ midi: m, dur: 400 }));
  const r = A.align(targets, sung);
  ok('多唱 1 个音被识别', r.extra.length === 1 && r.pairs.length === 2, `extra=${r.extra.length}`);
}

// ---------- score ----------
{
  // 完美演唱：4 个音，时值 1 拍，80BPM → 每音 750ms
  const notes = [60, 62, 64, 65];
  const segs = track(notes, { dur: 750, gap: 100 }).map(() => null); // placeholder
  const sung = notes.map((m) => ({ midi: m, dur: 750, freq: hz(m) }));
  const targets = notes.map((m) => ({ midi: m, beats: 1 }));
  const r = A.score(targets, sung, 80);
  ok('完美演唱 = 100 分', r.score === 100, `score=${r.score}`);
  ok('音准/完整度 100', r.pitchPct === 100 && r.completeness === 100, `pitch=${r.pitchPct} comp=${r.completeness}`);
  ok('时值 100（全部 1 拍 750ms）', r.rhythmPct === 100, `rhythm=${r.rhythmPct}`);
}
{
  // 一个音唱错（高半音）
  const notes = [60, 62, 64, 65];
  const sung = notes.map((m, i) => ({ midi: i === 2 ? 65 : m, dur: 750, freq: hz(i === 2 ? 65 : m) }));
  const targets = notes.map((m) => ({ midi: m, beats: 1 }));
  const r = A.score(targets, sung, 80);
  ok('错 1 音：完整度 75%', r.completeness === 75, `comp=${r.completeness}`);
  ok('错 1 音：得分 < 100', r.score < 100, `score=${r.score}`);
  ok('错音被记录', r.wrong.length === 1, `wrong=${r.wrong.length}`);
}
{
  // 时值错误：应该 1、2 拍，实际全 1 拍
  const notes = [60, 62, 64, 65];
  const sung = notes.map((m) => ({ midi: m, dur: 750, freq: hz(m) }));
  const targets = notes.map((m, i) => ({ midi: m, beats: i % 2 === 0 ? 1 : 2 }));
  const r = A.score(targets, sung, 80);
  ok('时值错误：rhythm < 80', r.rhythmPct < 80, `rhythm=${r.rhythmPct}`);
  ok('总分被时值拉低', r.score < 100, `score=${r.score}`);
}
{
  // 整体慢速（全部 ×1.5）应被归一化，不扣时值分
  const notes = [60, 62, 64, 65];
  const sung = notes.map((m) => ({ midi: m, dur: 1125, freq: hz(m) }));
  const targets = notes.map((m) => ({ midi: m, beats: 1 }));
  const r = A.score(targets, sung, 80);
  ok('整体变速不扣时值分', r.rhythmPct === 100, `rhythm=${r.rhythmPct}`);
}
{
  // 音高整体偏高 60 音分 → 错音
  const notes = [60, 62, 64];
  const sung = notes.map((m) => ({ midi: m + 0.6, dur: 750, freq: 440 * Math.pow(2, (m + 0.6 - 69) / 12) }));
  const targets = notes.map((m) => ({ midi: m, beats: 1 }));
  const r = A.score(targets, sung, 80);
  ok('偏高 60 音分判为错音', r.wrong.length === 3, `wrong=${r.wrong.length}`);
}

// ---------- 八度识别 ----------
{
  const f1 = A.foldCents(-1150);
  ok('foldCents(-1150) → 低八度 +50', f1.oct === -1 && f1.resid === 50, `oct=${f1.oct} resid=${f1.resid}`);
  const f2 = A.foldCents(1240);
  ok('foldCents(1240) → 高八度 +40', f2.oct === 1 && f2.resid === 40, `oct=${f2.oct} resid=${f2.resid}`);
  const f3 = A.foldCents(500);
  ok('foldCents(500) 不折叠', f3.oct === 0 && f3.resid === 500, `oct=${f3.oct} resid=${f3.resid}`);
}
{
  // 整体低八度演唱：应识别 octaveShift=-1 并满分
  const notes = [60, 62, 64, 65];
  const sung = notes.map((m) => ({ midi: m - 12, dur: 750, freq: hz(m - 12) }));
  const targets = notes.map((m) => ({ midi: m, beats: 1 }));
  const r = A.score(targets, sung, 80);
  ok('低八度演唱识别 octaveShift=-1', r.octaveShift === -1, `${r.octaveShift}`);
  ok('低八度演唱 = 100 分', r.score === 100, `score=${r.score}`);
  ok('低八度演唱完整度 100', r.completeness === 100, `${r.completeness}`);
}
{
  // 整体高八度演唱
  const notes = [60, 62, 64];
  const sung = notes.map((m) => ({ midi: m + 12, dur: 750, freq: hz(m + 12) }));
  const targets = notes.map((m) => ({ midi: m, beats: 1 }));
  const r = A.score(targets, sung, 80);
  ok('高八度演唱识别 octaveShift=+1', r.octaveShift === 1, `${r.octaveShift}`);
  ok('高八度演唱 = 100 分', r.score === 100, `score=${r.score}`);
}
{
  // 低八度 + 一个错音：仍应报错
  const notes = [60, 62, 64];
  const sung = notes.map((m, i) => ({ midi: (i === 1 ? 63 : m) - 12, dur: 750, freq: hz((i === 1 ? 63 : m) - 12) }));
  const targets = notes.map((m) => ({ midi: m, beats: 1 }));
  const r = A.score(targets, sung, 80);
  ok('低八度中夹错音仍能识别', r.wrong.length === 1, `wrong=${r.wrong.length} shift=${r.octaveShift}`);
}

console.log(`\n结果：${pass}/${total} 通过`);
process.exit(pass === total ? 0 : 1);
