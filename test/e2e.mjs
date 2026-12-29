// 端到端烟测 v0.4：无头 Chrome + 假麦克风 + 调试钩子
// 覆盖：分类筛选 / 设置项 / 首调切换 / 连唱分析 / 跟唱 / 报告 / 记录
import fs from 'node:fs';

const PORT = process.env.CDP_PORT || '9333';
const pageUrl = 'file://' + process.cwd() + '/index.html';

const target = await (
  await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(pageUrl)}`, { method: 'PUT' })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let seq = 0;
const pending = new Map();
const logs = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) rej(new Error(JSON.stringify(msg.error)));
    else res(msg.result);
  } else if (msg.method === 'Log.entryAdded') logs.push(msg.params.entry);
  else if (msg.method === 'Runtime.exceptionThrown') logs.push({ level: 'error', text: msg.params.exceptionDetails.text || 'exception' });
  else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') logs.push({ level: 'error', text: msg.params.args.map((a) => a.value).join(' ') });
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq;
  pending.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params }));
});
const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const must = (label, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
  if (!cond) process.exitCode = 1;
};
const shot = async (file) => {
  const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(file, Buffer.from(s.data, 'base64'));
};

await send('Runtime.enable');
await send('Page.enable');
await send('Log.enable');
for (let i = 0; i < 50; i++) {
  if ((await evalJs('document.readyState')) === 'complete') break;
  await sleep(100);
}
await evalJs('localStorage.clear()');
await send('Page.reload');
await sleep(500);
for (let i = 0; i < 50; i++) {
  if ((await evalJs('document.readyState')) === 'complete') break;
  await sleep(100);
}
await send('Emulation.setDeviceMetricsOverride', { width: 600, height: 1700, deviceScaleFactor: 2, mobile: false });

// 1) 初始状态
const init = JSON.parse(await evalJs(`JSON.stringify({
  cats: [...document.querySelectorAll('#catFilter .melChip')].map(e => e.textContent),
  melodies: document.querySelectorAll('#melodySel .melChip').length,
  tabs: document.querySelectorAll('.tab').length,
  subs: [document.getElementById('subSing').textContent, document.getElementById('subCont').textContent],
  settings: ['btnSfFixed','btnSfMovable','btnBpm60','btnBpm80','btnBpm100','btnTonePiano','btnToneSine','btnMetro'].filter(id => !!document.getElementById(id)).length
})`));
must('分类 7 项（全部+6 类）', init.cats.length === 7, init.cats.join('/'));
must('曲目 ≥ 28 首', init.melodies >= 28, `渲染 ${init.melodies} 首`);
must('4 个主 Tab', init.tabs === 4, `${init.tabs}`);
must('跟唱/连唱子 Tab', init.subs.join('|').includes('跟唱') && init.subs.join('|').includes('连唱'));
must('8 个设置按钮存在', init.settings === 8, `找到 ${init.settings}`);

// Verovio 引擎就绪（全曲目专业谱面）
let engineReady = false;
for (let ei = 0; ei < 80; ei++) {
  engineReady = await evalJs("!!(window.SolfegeScoreEngine && window.SolfegeScoreEngine.ready())");
  if (engineReady) break;
  await sleep(300);
}
must('Verovio 引擎已就绪', engineReady === true);
let pNotesCount = 0;
for (let pi = 0; pi < 40; pi++) {
  pNotesCount = await evalJs("document.querySelectorAll('#vrvPracticeScore g.note').length");
  if (pNotesCount > 0) break;
  await sleep(300);
}
const ps = JSON.parse(await evalJs(`JSON.stringify({
  box: !document.getElementById('vrvPractice').hidden,
  canvas: document.getElementById('practiceStaff').hidden,
  notes: document.querySelectorAll('#vrvPracticeScore g.note').length,
  ring: !document.getElementById('vrvPracticeRing').hidden
})`));
must('练习区五线谱已绘制（全部曲目 Verovio）', ps.box === true && ps.canvas === true && ps.notes >= 8, JSON.stringify(ps));
must('五线谱高亮当前音', ps.ring === true, JSON.stringify(ps));

// Verovio 专业谱面（MusicXML 渲染，小星星试点）
await evalJs("document.querySelector('[data-id=\"song-mel-twinkle\"]').click()");
let vrvReady = false;
for (let vi = 0; vi < 60; vi++) {
  vrvReady = await evalJs("!!(document.querySelectorAll('#vrvPracticeScore g.note').length)");
  if (vrvReady) break;
  await sleep(300);
}
const vrv = JSON.parse(await evalJs(`JSON.stringify({
  box: !document.getElementById('vrvPractice').hidden,
  canvas: document.getElementById('practiceStaff').hidden,
  notes: document.querySelectorAll('#vrvPracticeScore g.note').length,
  ring: !document.getElementById('vrvPracticeRing').hidden,
  ringStyle: document.getElementById('vrvPracticeRing').style.cssText
})`));
must('练习页已接入 Verovio 专业谱面', vrv.box === true && vrv.canvas === true && vrv.notes >= 40, JSON.stringify(vrv));
must('Verovio 当前音高亮', vrv.ring === true && /left:\s*[\d.]+px/.test(vrv.ringStyle), vrv.ringStyle);
await evalJs("document.querySelector('[data-id=\"scale-c-up\"]').click()");
await sleep(300);

// 标准音常驻按钮（未开麦也能响）
must('标准音按钮常驻', (await evalJs("!!document.getElementById('btnStdTone')")) === true);
await evalJs("document.getElementById('btnStdTone').click()");
await sleep(300);
const tone = JSON.parse(await evalJs(`JSON.stringify({
  ctx: window.__solfegeDebug.state.toneCtx ? window.__solfegeDebug.state.toneCtx.state : 'none',
  status: document.getElementById('status').textContent
})`));
must('未开麦时标准音可用', tone.ctx === 'running', tone.ctx);
must('提示标准音 440', tone.status.includes('440'), tone.status);
await sleep(1200);

// 2) 节奏分类
await evalJs("[...document.querySelectorAll('#catFilter .melChip')].find(e => e.textContent === '节奏').click()");
const rhythm = JSON.parse(await evalJs(`JSON.stringify({
  count: document.querySelectorAll('#melodySel .melChip').length,
  ids: [...document.querySelectorAll('#melodySel .melChip')].map(e => e.dataset.id)
})`));
must('节奏分类有曲目', rhythm.count >= 3, rhythm.ids.join(','));
await evalJs("[...document.querySelectorAll('#catFilter .melChip')].find(e => e.textContent === '全部').click()");

// 3) 首调切换（G 大调）
await evalJs("document.querySelector('[data-id=\"scale-g\"]').click()");
const fixedText = await evalJs("document.querySelector('#noteStrip .nchip small').textContent");
await evalJs("document.getElementById('btnSfMovable').click()");
const movableText = await evalJs("document.querySelector('#noteStrip .nchip small').textContent");
must('固定调 G 大调首音含 sol', fixedText.includes('sol'), fixedText);
must('首调 G 大调首音含 do', movableText.includes('do'), movableText);
await evalJs("document.getElementById('btnSfFixed').click()");

// 4) 连唱：切 C 大调音阶 → 连唱模式 → 开始 → 4 拍预备 → 逐音唱 → 停止分析
await evalJs("document.querySelector('[data-id=\"scale-c-up\"]').click()");
await evalJs("document.getElementById('subCont').click()");
must('连唱模式切换后隐藏跟唱块', (await evalJs("document.getElementById('singBlock').hidden")) === true);
await evalJs("document.getElementById('btnStart').click()");
await sleep(3400);
must('预备结束进入录音', (await evalJs("document.getElementById('recStatus').textContent")).includes('录音中'), await evalJs("document.getElementById('recStatus').textContent"));
must('按钮变为停止并分析', (await evalJs("document.getElementById('btnStart').textContent")).includes('停止'));

const freqs = JSON.parse(await evalJs('JSON.stringify(window.__solfegeDebug.state.melody.notes.map(m => 440 * Math.pow(2, (m - 69) / 12)))'));
for (const f of freqs) {
  await evalJs(`window.__solfegeDebug.setPitch(${f})`);
  await sleep(500);
  await evalJs('window.__solfegeDebug.setPitch(0)');
  await sleep(140);
}
await evalJs("document.getElementById('btnStart').click()"); // 停止并分析
await sleep(900);

const contReport = await evalJs('JSON.stringify(window.__solfegeDebug.report())');
const cont = JSON.parse(contReport || '{}');
must('连唱报告已生成', cont.mode === 'continuous', cont.mode);
must('连唱得分 ≥ 80', cont.score >= 80, `得分 ${cont.score}`);
must('连唱音准≥90', cont.pitchPct >= 90, `音准 ${cont.pitchPct}`);
must('连唱完整度 100', cont.completeness === 100, `${cont.completeness}`);
must('时值分存在', cont.rhythmPct !== null, `${cont.rhythmPct}`);
must('报告子分数可见', (await evalJs("document.getElementById('subScores').hidden")) === false);
await sleep(300);
await shot('preview-report.png');
await evalJs("document.getElementById('btnCopyReport').click()");

// 5) 跟唱：切回跟唱 → 开始 → 逐音唱完
await evalJs("document.getElementById('subSing').click()");
await evalJs("document.getElementById('btnStart').click()");
await sleep(1200);
let singOk = true;
for (let i = 0; i < freqs.length; i++) {
  await evalJs(`window.__solfegeDebug.setPitch(${freqs[i]})`);
  let advanced = false;
  for (let t = 0; t < 25; t++) {
    await sleep(100);
    if ((await evalJs('window.__solfegeDebug.state.idx')) > i) { advanced = true; break; }
  }
  if (!advanced) { singOk = false; break; }
}
must('跟唱 8 音全部通过', singOk);
await evalJs('window.__solfegeDebug.setPitch(0)');
await sleep(600);
const singReport = JSON.parse(await evalJs('JSON.stringify(window.__solfegeDebug.report())') || '{}');
must('跟唱报告 100 分', singReport.score >= 95, `得分 ${singReport.score}`);
must('跟唱错音为无', singReport.wrongs.length === 0);
await evalJs("document.getElementById('btnStart').click()"); // 停止

// 6) 八度识别：跟唱低八度演唱
await evalJs("document.getElementById('btnStart').click()");
await sleep(1200);
let octSingOk = true;
for (let i = 0; i < freqs.length; i++) {
  await evalJs(`window.__solfegeDebug.setPitch(${freqs[i] / 2})`);
  let advanced = false;
  for (let t = 0; t < 25; t++) {
    await sleep(100);
    if ((await evalJs('window.__solfegeDebug.state.idx')) > i) { advanced = true; break; }
  }
  if (!advanced) { octSingOk = false; break; }
}
must('跟唱低八度 8 音全部通过', octSingOk);
await evalJs('window.__solfegeDebug.setPitch(0)');
await sleep(600);
const octSing = JSON.parse(await evalJs('JSON.stringify(window.__solfegeDebug.report())') || '{}');
must('低八度跟唱识别 8 个八度移位', octSing.octaveCount === 8, `${octSing.octaveCount}`);
must('低八度跟唱得分 ≥ 95', octSing.score >= 95, `得分 ${octSing.score}`);
await evalJs("document.getElementById('btnStart').click()"); // 停止

// 7) 参考音八度按钮
await evalJs("document.getElementById('btnRefOctDown').click()");
must('参考音低八度按钮可选中', (await evalJs("document.getElementById('btnRefOctDown').classList.contains('on')")) === true);
await evalJs("document.getElementById('btnRefOct0').click()");

// 8) 连唱低八度演唱
await evalJs("document.getElementById('subCont').click()");
await evalJs("document.getElementById('btnStart').click()");
await sleep(3400);
for (const f of freqs) {
  await evalJs(`window.__solfegeDebug.setPitch(${f / 2})`);
  await sleep(500);
  await evalJs('window.__solfegeDebug.setPitch(0)');
  await sleep(140);
}
await evalJs("document.getElementById('btnStart').click()");
await sleep(900);
const octCont = JSON.parse(await evalJs('JSON.stringify(window.__solfegeDebug.report())') || '{}');
must('连唱低八度识别 octaveShift=-1', octCont.octaveShift === -1, `${octCont.octaveShift}`);
must('连唱低八度得分 ≥ 90', octCont.score >= 90, `得分 ${octCont.score}`);


// 9) 节奏游戏：面板 / 谱面 / 自动完美演奏 / 结果 / 全漏测试
await evalJs("document.getElementById('tabRhythm').click()");
await sleep(500);
const rgInit = JSON.parse(await evalJs(`JSON.stringify({
  visible: !document.getElementById('rhythmPanel').hidden,
  charts: document.querySelectorAll('#rhythmCharts .melChip').length,
  hasChar: !!document.getElementById('rhythmChar'),
  hasCanvas: !!document.getElementById('rhythmCanvas'),
  hasHitBtn: !!document.getElementById('btnRhythmHit')
})`));
must('节奏面板可见', rgInit.visible === true);
must('谱面 ≥ 7 首', rgInit.charts >= 7, `${rgInit.charts} 首`);
must('有动画角色', rgInit.hasChar === true);
must('有下落画布', rgInit.hasCanvas === true);
must('有打击按钮', rgInit.hasHitBtn === true);

// 二次元角色 + 节奏型谱
must('桌宠形象已加载', (await evalJs("(()=>{const i=document.getElementById('rhythmCharImg');return !!i && i.src.startsWith('data:image') && i.naturalWidth>0;})()")) === true);
const f1 = await evalJs("document.getElementById('rhythmCharImg').src");
await sleep(700);
const f2 = await evalJs("document.getElementById('rhythmCharImg').src");
must('角色帧动画在播放', f1 !== f2);
let rgNotes = 0;
for (let ri = 0; ri < 40; ri++) {
  rgNotes = await evalJs("document.querySelectorAll('#vrvRhythmScore g.note').length");
  if (rgNotes > 0) break;
  await sleep(300);
}
const pat = JSON.parse(await evalJs(`JSON.stringify({
  box: !document.getElementById('vrvRhythm').hidden,
  canvas: document.getElementById('rhythmPattern').hidden,
  notes: document.querySelectorAll('#vrvRhythmScore g.note').length
})`));
must('节奏型谱已绘制（全部谱面 Verovio）', pat.box === true && pat.canvas === true && pat.notes >= 8, JSON.stringify(pat));

// 示范播放（纸面五线谱 + 自动演示）
must('示范按钮存在', (await evalJs("!!document.getElementById('btnRhythmDemo')")) === true);
await evalJs("document.getElementById('btnRhythmDemo').click()");
await sleep(1400);
must('示范播放中', (await evalJs("window.SolfegeRhythmGame.debug.state.demo")) === true);
await shot('preview-rhythm-demo.png');
await evalJs("document.getElementById('btnRhythmDemo').click()");
await sleep(300);
must('示范可停止', (await evalJs("window.SolfegeRhythmGame.debug.state.demo")) === false);

// 旋律视唱谱（音高五线谱 + 旋律示范）
await evalJs("document.querySelector('#rhythmCharts [data-id=\"mel-breeze\"]').click()");
await sleep(500);
must('可选旋律谱面', (await evalJs("window.SolfegeRhythmGame.debug.state.chart.id")) === 'mel-breeze');
const mp = JSON.parse(await evalJs(`JSON.stringify((() => {
  const cv = document.getElementById('rhythmPattern');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 10) n++;
  return { px: n };
})())`));
must('旋律五线谱已绘制', mp.px > 600, `像素 ${mp.px}`);
await evalJs("document.getElementById('btnRhythmDemo').click()");
await sleep(1300);
must('旋律示范播放中', (await evalJs("window.SolfegeRhythmGame.debug.state.demo")) === true);
await shot('preview-rhythm-melody.png');
await evalJs("document.getElementById('btnRhythmDemo').click()");
await sleep(400);
await evalJs("document.querySelector('#rhythmCharts [data-id=\"warmup\"]').click()");
await sleep(400);

// 自动完美演奏
await evalJs("window.SolfegeRhythmGame.debug.start()");
await sleep(300);
await evalJs("window.SolfegeRhythmGame.debug.autoPerfect()");
let rgDone = false;
for (let i = 0; i < 130; i++) {
  await sleep(100);
  if (await evalJs("!!window.SolfegeRhythmGame.debug.state.result")) { rgDone = true; break; }
}
must('节奏结果已生成', rgDone === true);
const rres = JSON.parse(await evalJs('JSON.stringify(window.SolfegeRhythmGame.debug.state.result)') || '{}');
must('8 个音全部 PERFECT', rres.perfect === 8, `perfect=${rres.perfect} good=${rres.good} miss=${rres.miss}`);
must('满分 800', rres.score === 800, `score=${rres.score}`);
must('等级 S', rres.grade === 'S', `${rres.grade}`);
must('最大连击 8', rres.maxCombo === 8, `${rres.maxCombo}`);
must('结果卡片可见', (await evalJs("document.getElementById('rhythmResult').hidden")) === false);
must('结果页显示 S', (await evalJs("document.getElementById('rhythmGrade').textContent")) === 'S');
await sleep(200);
await shot('preview-rhythm.png');

// 游戏中截图：音符下落
await evalJs("window.SolfegeRhythmGame.debug.start()");
await sleep(300);
await evalJs("window.SolfegeRhythmGame.debug.autoPerfect()");
await sleep(3000);
await shot('preview-rhythm-play.png');
await evalJs("document.getElementById('btnRhythmReset').click()");
await sleep(200);

// 全漏测试：开始后不按，自动 MISS
await evalJs("window.SolfegeRhythmGame.debug.start()");
let rgDone2 = false;
for (let i = 0; i < 130; i++) {
  await sleep(100);
  if (await evalJs("!!window.SolfegeRhythmGame.debug.state.result")) { rgDone2 = true; break; }
}
must('不按键也能正常结束', rgDone2 === true);
const rres2 = JSON.parse(await evalJs('JSON.stringify(window.SolfegeRhythmGame.debug.state.result)') || '{}');
must('全漏时 MISS=8', rres2.miss === 8, `miss=${rres2.miss}`);
must('全漏时得分 0', rres2.score === 0, `score=${rres2.score}`);

// 切回练习，节奏游戏应停用
await evalJs("document.getElementById('tabPractice').click()");
await sleep(300);
must('离开节奏页后游戏停用', (await evalJs("window.SolfegeRhythmGame.debug.state.active")) === false);

// 10) 历史记录
await evalJs("document.getElementById('tabHistory').click()");
await sleep(400);
const hist = JSON.parse(await evalJs(`JSON.stringify({
  items: document.querySelectorAll('#historyList .histItem').length,
  hasCont: document.body.innerHTML.includes('连唱'),
  hasRhythm: document.body.innerHTML.includes('节奏'),
  liveHidden: document.getElementById('liveCard').hidden
})`));
must('记录 ≥ 2 条', hist.items >= 2, `${hist.items} 条`);
must('记录包含连唱标签', hist.hasCont);
must('记录包含节奏标签', hist.hasRhythm);
must('记录页隐藏实时面板', hist.liveHidden === true);
await shot('preview-history.png');

// 7) 练习页截图（干净状态）
await evalJs("document.getElementById('tabPractice').click()");
await evalJs("document.getElementById('subSing').click()");
await sleep(400);
await shot('preview.png');

const errs = logs.filter((l) => l.level === 'error');
must('页面 0 报错', errs.length === 0, errs.slice(0, 3).map((e) => e.text).join(' | '));
console.log(process.exitCode ? '\nE2E 失败 ❌' : '\nE2E 通过 ✅');
ws.close();
process.exit(process.exitCode || 0);
