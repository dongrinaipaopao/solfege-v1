// 离线验证音高检测算法（node，无需浏览器）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'pitch.js'), 'utf8');
new Function(code)(); // 以 globalThis 为 root 执行
const DSP = globalThis.PitchDSP;

function sine(freq, sr, n, amp = 0.25) {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = amp * Math.sin((2 * Math.PI * freq * i) / sr);
  return b;
}

// 模拟人声：基频 + 谐波 + 少量噪声
function voice(f0, sr, n, amp = 0.2) {
  const b = new Float32Array(n);
  const harms = [1, 0.55, 0.32, 0.18, 0.1, 0.06];
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff - 0.5;
  };
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let h = 0; h < harms.length; h++) {
      s += harms[h] * Math.sin((2 * Math.PI * f0 * (h + 1) * i) / sr + h * 0.7);
    }
    b[i] = amp * s + 0.01 * rand();
  }
  return b;
}

function check(name, samples, sr, expectHz, tolPct = 1.0) {
  const r = DSP.detectPitch(samples, sr);
  const ok = r.freq > 0 && Math.abs(r.freq - expectHz) / expectHz <= tolPct / 100;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(26)} expect ${expectHz.toFixed(1).padStart(8)} Hz  got ${r.freq.toFixed(1).padStart(8)} Hz  clarity=${r.clarity.toFixed(2)} rms=${r.rms.toFixed(3)}`
  );
  return ok;
}

let pass = 0, total = 0;
const tap = (ok) => { total++; if (ok) pass++; };

const rates = [48000, 44100];
const sizes = [1024, 2048];
for (const sr of rates) {
  for (const n of sizes) {
    tap(check(`sine 440 @ ${sr}/${n}`, sine(440, sr, n), sr, 440));
    tap(check(`sine 220 @ ${sr}/${n}`, sine(220, sr, n), sr, 220));
    tap(check(`voice G3 196 @ ${sr}/${n}`, voice(196, sr, n), sr, 196, 1.5));
    tap(check(`voice C4 261.6 @ ${sr}/${n}`, voice(261.63, sr, n), sr, 261.63, 1.5));
    tap(check(`voice C5 523.3 @ ${sr}/${n}`, voice(523.25, sr, n), sr, 523.25, 1.5));
    tap(check(`voice C6 1046.5 @ ${sr}/${n}`, voice(1046.5, sr, n), sr, 1046.5, 2.0));
    tap(check(`sine A2 110 @ ${sr}/${n}`, sine(110, sr, n), sr, 110));
    tap(check(`voice G3 196 @ ${sr}/${n}`, voice(196, sr, n), sr, 196));
  }
}

// 静音：应判定为无音高
{
  const r = DSP.detectPitch(new Float32Array(2048), 48000);
  const ok = r.freq === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'}  静音应返回 0 Hz        got ${r.freq}`);
  tap(ok);
}

// 白噪声：不应被稳定识别为某个音高（允许 0 或高不清晰度）
{
  const n = 2048, sr = 48000;
  const b = new Float32Array(n);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    b[i] = (seed / 0x7fffffff - 0.5) * 0.3;
  }
  const r = DSP.detectPitch(b, sr);
  const ok = r.freq === 0 || r.clarity < 0.9;
  console.log(`${ok ? 'PASS' : 'FAIL'}  噪声不应高置信输出      got ${r.freq.toFixed(1)} Hz clarity=${r.clarity.toFixed(2)}`);
  tap(ok);
}

// 音名 / 音分工具
{
  const cases = [
    ['midiToName(69)', DSP.midiToName(69), 'A4'],
    ['midiToName(60)', DSP.midiToName(60), 'C4'],
    ['midiToName(48)', DSP.midiToName(48), 'C3'],
    ['midiToName(72)', DSP.midiToName(72), 'C5'],
    ['midiToName(61)', DSP.midiToName(61), 'C#4']
  ];
  for (const [label, got, want] of cases) {
    const ok = got === want;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(14)} = ${got} (want ${want})`);
    tap(ok);
  }
  // 钢琴/ISO 标准音 A4 = 440 Hz
  {
    const a4 = DSP.midiToFreq(69), c4 = DSP.midiToFreq(60);
    const ok = Math.abs(a4 - 440) < 1e-6 && Math.abs(c4 - 261.6255653) < 0.01;
    console.log(`${ok ? 'PASS' : 'FAIL'}  标准音 A4=${a4.toFixed(2)}Hz C4=${c4.toFixed(2)}Hz (want 440/261.63)`);
    tap(ok);
  }
  const c = DSP.centsBetween(466.16, 440);
  const ok = Math.abs(c - 100) < 2;
  console.log(`${ok ? 'PASS' : 'FAIL'}  466.16 vs 440 = ${c.toFixed(1)} 音分 (want ~100)`);
  tap(ok);
}

console.log(`\n结果：${pass}/${total} 通过`);
process.exit(pass === total ? 0 : 1);
