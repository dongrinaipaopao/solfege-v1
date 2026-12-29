# 节奏游戏「拍子不对」复审报告（deepseek）

- 仓库：`demo_solfege`，分支 `feat/sea-ui`，HEAD `9de3af0`（工作区有未提交的文档改动，与本次审查无关）。
- 方式：只读审查 + 在 `/tmp` 写脚本实测（node 计算 / Playwright 驱动 `127.0.0.1:5175` 的真实浏览器），没有改动仓库任何文件。
- 覆盖：`v1/apps/web/ear/{rhythm,timing,lane,drums,reference,practice}.js`、`src/rhythm.js`、`src/melody.js`、`tools/gen_score_xml.cjs`、`v1/apps/web/public/legacy/index.html`（内联副本）、`v1/apps/web/vite.config.mjs`、`v1/e2e/ear.spec.ts`、ADR-019/020/022。
- 实测基线：`v1/e2e/ear.spec.ts` 在 HEAD 上 **8/8 通过**（用临时 config 跑在 5176，避免和 5174 冲突）。

> 一句话结论：**游戏本体的调度、判定窗口、预备拍、重音和音画同源在 Chrome 上是正确的**（已逐项实测）；真正会让用户觉得「拍子不对」的，集中在①练习页对「完整版」歌曲时值的处理、②设备输出延迟补偿的兜底、③示范/节拍器没有传达出谱面与小节重音，以及几处判定体验问题。

---

## 1. 结论摘要（最可能让用户觉得「拍子不对」的前 3 个原因）

1. **「听整条」/连唱把 4 首「完整版」歌曲的每个音都当成 1 拍（确定 bug，已复现）。**
   这些歌的时值存在 `durations` 里，但 `beatsOf()` 只认 `beats`，于是全部退化为「每个音 1 拍」。实测「雨巷」试听相邻音间隔恒为 0.75s（80 BPM 的四分音符），而谱面明明是附点 + 十六分；整条长度 104 拍 = 78s，谱面却是 80 拍 = 60s。见 R1。
2. **示范与练习页节拍器都没有把「小节重音/谱面节奏」传达出来（确定，已实测）。**
   默认「打拍子」模式下点「播放示范」，木琴示范音和节拍器落在**同一个时刻**，只有正拍，而谱面显示的是附点/切分（R5）；练习页节拍器**只在开始响一次高音重音，之后全是弱拍**，且用 `setInterval` 立即发声（实测 0.750s 目标出现 0.736~0.768s 抖动）（R3、R6）。用户「听示范/开节拍器再对谱面」时最容易得出「拍子不对」。
3. **输出延迟补偿在 Safari / 蓝牙耳机等环境下不足，会把整局游戏一起推偏（疑似，已量化）。**
   判定/画面共用的 `audioTime()` 只在 `getOutputTimestamp()` 可用时准确；否则退回 `baseLatency`。真实输出延迟 100ms 时会把「听到的时刻」高估约 95ms（72 BPM 下约 11.4% 拍，远超 ±35ms 完美窗口），轨道会提前到环、判定会判「偏晚」；300ms（蓝牙）时误差 295ms。`docs/ai/STATUS.md:53` 也写明「尚未验证……蓝牙耳机延迟」。见 R2。

补充：游戏内还有一处确定会让人觉得「判定不跟手」的问题——**一次偏晚的敲击会同时被算成「漏拍」和「多敲 −50」，并提示“多敲”**（实测 +80ms：miss=1、extra=1、score=50），见 R4。

---

## 2. 发现列表

| 编号 | 严重度 | 类型 | 一句话 |
|---|---|---|---|
| R1 | 高 | bug | 完整版歌曲在试听/连唱里每个音都按 1 拍 |
| R2 | 高 | 疑似 | 无 `getOutputTimestamp`/`outputLatency` 时延迟补偿不足（Safari、蓝牙） |
| R3 | 中 | 体验 | 练习页节拍器无小节重音、setInterval 抖动、3/4 也是 4 拍预备 |
| R4 | 中 | bug/体验 | 一次偏晚敲击被「漏拍 + 多敲」双罚，提示还写“多敲” |
| R5 | 中 | 体验 | 打拍子「示范」只放正拍，与谱面附点/切分不符 |
| R6 | 中 | bug | 「听整条」用 16ms 定时器 + 立即发声，节奏抖动、卡顿后连发 |
| R7 | 低 | bug | 练习谱面速度永远印 ♩=80，和界面 60/80/100、播放速度不一致 |
| R8 | 低 | 疑似 | `meter[1]` 从未读取：6/8 会被当 6 个四分拍；弱起/缺字段无校验 |
| R9 | 低 | 疑似 | 「空拍练习」谱面里一个休止符都没有 |
| R10 | 低 | 体验 | 长按中按第二个键会提前中断长音（即使长音键还按着） |
| R11 | 低 | 维护 | `src/rhythm.js`、`src/score_xml.js` 在 legacy 页各有一份手抄副本 |

---

### R1【高】【bug】练习页「听整条」与连唱评分把「完整版」歌曲每个音当 1 拍

- **位置**
  - `src/rhythm.js:139-152`：把 4 首完整旋律推进 `SolfegeData.MELODIES` 时写的是 `durations: c.durations.slice()`（第 147 行），没有 `beats`。
  - `src/melody.js:84-86`：`function beatsOf(m) { return m.beats || m.notes.map(function () { return 1; }); }` —— 只认 `beats`。
  - `v1/apps/web/public/legacy/index.html:668-669`：同一份 `beatsOf` 的内联副本（与 src 逐字节相同）。
  - `v1/apps/web/ear/reference.js:42-50`：`step = 60/S.bpm`，`beats = beatsOf(S.melody)`，`duration = (beats[i]||1)*step`。
  - `v1/apps/web/public/legacy/index.html:2845-2852`：连唱分析 `targets = ... { beats: beats[i] || 1 }` → `ALIGN.score(targets, sung, S.bpm)`，`rhythmPct` 用 `targets[ti].beats * 60000/bpm` 折算（`src/align.js` 中 `score()`）。
- **现象**：这 4 首在「视唱练习」里点「听整条」时，所有音等长（四分音符），附点/八分/十六分全部消失；连唱模式的「时值/节奏」也是按该错误目标算的。谱面（Verovio）画的是正确时值，于是**谱面与声音对不上**。
- **证据**
  - `node` 计算（把 `src/melody.js`+`src/rhythm.js` 跑在 vm 里）：

    | 曲目 | 音符数 | Σdurations（谱面拍数） | ΣbeatsOf（实际播放拍数） |
    |---|---|---|---|
    | song-mel-breeze | 92 | 80 | 92 |
    | song-mel-rain | 104 | 80 | 104 |
    | song-mel-starry | 86 | 72 | 86 |
    | song-mel-twinkle | 42 | 48 | 42 |

    雨巷在 80 BPM 下：实际播放 104×0.75=78s，谱面 80×0.75=60s。
  - 浏览器实测（`#melodySel` 选 `song-mel-rain`，点击 `#btnRefAll`，拦截 `OscillatorNode.start`）：`beatsOf=[1,1,1,...]`，`durations=[1,0.5,0.25,0.25,1,1,...]`，相邻起音间隔 `[0.768,0.736,0.749,0.755]`（目标 0.750）。
- **最小修复**：`src/rhythm.js:141-150` 的 push 里补一行 `beats: c.durations.slice(),`（`durations` 可以保留，`gen_score_xml.cjs:144` 也在用）；或把两处 `beatsOf` 改成 `m.beats || m.durations || 全 1`。**改完必须同步 `public/legacy/index.html:668-669` 的内联副本**（见 R11）。

---

### R2【高】【疑似】无 `getOutputTimestamp` / `outputLatency` 时，输出延迟补偿不足

- **位置**：`v1/apps/web/ear/timing.js:24-33`（`audioTime`）。第 27-31 行走 `getOutputTimestamp()`；第 32 行兜底是
  `ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - (now-at)/1000`。
  使用方：`ear/rhythm.js:161`（`startAt = ctx.currentTime + …`，音频调度在 `ctx.currentTime` 轴）、`ear/rhythm.js:175-177`（判定/画面共用 `currentBeat`）。
- **为什么会偏**：Chrome 的 `outputLatency` 含设备输出延迟，所以「听到的时刻 ≈ currentTime − outputLatency」，与调度轴一致、延迟抵消。**Safari 没有 `outputLatency`**（WebKit 的 `AudioContext.idl` 里该属性仍是 `// FIXME: Add support.`），只能退到 `baseLatency`（约 5ms），比真实链路（有线 20~50ms、蓝牙 150~300ms）小得多。于是「听到的时刻」被高估，轨道/判定一起**提前**：note 提前到环，用户跟着声音打会被判「偏晚」。
  - WebKit 源码：<https://webkit.googlesource.com/WebKit/+/45bf1fabf6e4df11d2e987d7b838e2bd8078a428/Source/WebCore/Modules/webaudio/AudioContext.idl>
  - Safari 上 `getOutputTimestamp` 返回值不可靠的公开报告：<https://developer.apple.com/forums/thread/696356>
  - 项目自己的风险记录：`docs/ai/STATUS.md:53`「尚未验证真机振动、扬声器和蓝牙耳机延迟」
- **证据**（`node` 直接加载 `timing.js`，构造 ctx 调 `audioTime`）：
  - Chrome 有 `outputLatency=0.032`、事件发生在 8ms 前：返回 19.960，真值 20−0.032−0.008=19.960，**完全吻合**；
  - Safari 情形（无 `outputLatency`/`getOutputTimestamp`，`baseLatency=0.005`，真实链路 100ms）：`audioTime` 返回 19.987，真值应为 20−0.100−0.008=19.892 → **返回值比「真正听到的时刻」大 95ms**（补偿缺口 = 真实 100ms − 估计 5ms）；
  - 补偿缺口换算成判定误差：真实延迟 20/50/100/200/300ms → 缺口 15/45/95/195/295ms → 72 BPM 下占一拍 1.8%/5.4%/11.4%/23.4%/35.4%。±35ms 的 perfect 窗口在 50ms 延时下就基本失效。
  - 逻辑本身没有「重复补偿」：`startAt` 是 `ctx.currentTime` 轴上的调度时刻，`audioTime` 把输入映射到「听到的同一轴」，相减时延迟抵消——问题只在延迟估计不准。画面用的也是同一个 `state.beat`（`ear/rhythm.js:117-120`），所以画面与判定一致，但二者会一起偏离「听到的声音」。
- **最小修复**：①给 `getOutputTimestamp` 分支加合理性校验，例如 `Math.abs(output.contextTime - ctx.currentTime) > 1` 就退回兜底（防止 WebKit 已知的异常 `contextTime`）；②没有 `outputLatency` 时不要只用 `baseLatency`，加一个可配置的 `latencyOffset`（或做一次「跟着节拍器点 8 下」的校准），至少覆盖蓝牙场景；③`(ctx.outputLatency || …)` 改成显式 0 判断，避免 0 被当成缺失。

---

### R3【中】【体验】练习页节拍器：没有小节重音、`setInterval` 抖动、3/4 也是 4 拍预备

- **位置**：`v1/apps/web/public/legacy/index.html:2540-2548`（`startMetronome`：先 `playClick(0,true)`，之后 `setInterval(() => playClick(0,false), interval)`）、`2524-2538`（`playClick` 里 `t = ctx.currentTime + (when||0)`）、`2803-2818`（`beginContinuous` 固定 `for i<4` 预备、只有 `i===0` 重音）。
- **现象**：整个练习过程只有**第一下**是 1600Hz 强拍，后面全是 1100Hz 弱拍，听不出小节；每次点击在定时器回调里「立即」发声，实际间隔有抖动；3/4 曲目也被 4 拍预备。
- **证据**（Playwright + 假麦克风，选 3/4 的「生日快乐」，打开节拍器后开始）：
  - 方形波点击：`[[0,1600],[0.757,1100],[1.509,1100],[2.261,1100]]`；
  - 间隔 `[0.757,0.752,0.752]`（80 BPM 应为 0.750）。
- **最小修复**：在 `startMetronome` 里维护 `next = ctx.currentTime`，用绝对网格预约（`playClick(next-ctx.currentTime, bar===0)`），按 `S.melody.meter?.[0] || 4` 循环重音；`beginContinuous` 的预备拍数改用同一拍号。注意这是 legacy 区段（第 3 节「不改旧版」约束指的是根目录 `index.html`/`src/`，此处属于随包页面，可按产品决定是否动）。

---

### R4【中】【bug/体验】一次偏晚的敲击被同时算「漏拍」和「多敲 −50」，提示写“多敲”

- **位置**：`v1/apps/web/ear/rhythm.js:275-295`。`tap()` 先 `expire(beat)`（会把已过 +70ms 的目标判为漏拍），再 `state.notes.find(n => !n.judged)` 取「下一个」目标；此时下一次敲击与下一个目标相差 −interval，`kind==='miss'` → 走 `extra` 分支（第 286-295 行），扣 50 并提示「多敲 −50 / 每个圆点只敲一次」。
- **现象**：用户「晚了一点点」（比如 80ms）只会看到一个「多敲」，扣 50 分；但实际这次输入同时产生了 `miss=1`（断连击）和 `extra=1`，总分 −50 之外连击也断。观感是「我明明打了，它说我没打还说我多打」。
- **证据**（Playwright，桩掉 `AudioContext` 把时钟钉在 `startAt`，热身谱）：
  - 正点：`score=100 perfect=1 judge=精准 +100`
  - 第 1 拍 +80ms：`score=50 perfect=1 miss=1 extra=1 judge=多敲 −50`
  - 第 2 拍 −100ms（累计值；这次只新增了 `extra`）：`score=0 perfect=1 miss=1 extra=2 judge=多敲 −50`
  - 另：长音进行中 ≥70ms 的提前敲击会连带触发 `ear/rhythm.js:278-280` 的 `endHold`，把还没到线的长音判「长按中断」。
- **最小修复**：记一个 `lastMissBeat/lastMissAt`；在 `kind==='miss'` 且 `delta < 0`（早于下一个目标）且距上一次漏拍不到半拍时，**只记漏拍不记 `extra`**，提示改「偏晚 −xx ms」。这样一次输入最多扣一次。

---

### R5【中】【体验】打拍子模式的「示范」只放正拍，与谱面附点/切分不符

- **位置**：`v1/apps/web/ear/timing.js:9-10`（`pulse` 时 `beats = Array.from({length:end},(_,i)=>i)`，目标是每个整数拍）；`v1/apps/web/ear/rhythm.js:92-97`（`state.demo` 时只遍历 `state.notes`，对每个目标 `kit.hit(when,'demo')`）。
- **现象**：默认模式是「打拍子」，此时点「播放示范」听到的是：节拍器每拍一下 + 木琴示范音也在每一下（`when` 完全相同），而谱面显示的是附点四分/十六分/切分。示范没有演示谱面节奏；用户「看谱听示范」会觉得两者拍子对不上。
- **证据**：`plan(chart,'pulse')` 的目标 = `0..end-1`（`timing.js:10`），而 `schedule()` 里示范音的时间 = `startAt + note.beat*interval`（`rhythm.js:93-95`），与 `tick` 的 `startAt + b*interval` 同点；谱面 XML 是附点（`chart:dotted`）/切分（`chart:sync`）。
- **最小修复**：示范改用 `chart.notes/chart.durations`（或强制 `score` 计划）演奏；若产品坚持打拍子示范只给正拍，就在按钮/文案上写清「示范只给正拍」，避免和谱面对读。

---

### R6【中】【bug】「听整条」用 16ms 定时器 + 立即发声，节奏抖动、卡顿后连发

- **位置**：`v1/apps/web/ear/reference.js:42-56`：`next = ctx.currentTime`；`advance()` 只在 `ctx.currentTime >= next` 时执行，并把 `playTone(notes[index], 0, …)` 的 `when` 写死为 0（立即播），然后 `next += duration`；`setInterval(advance,16)`。
- **现象**：实际起音时刻 = 定时器唤醒时刻（`next` 之后 0~16ms），不是 `next` 本身；一旦主线程卡住/切后台，`advance` 每个 tick 只补一个音，不会追上，还会在一帧内急促地放几个音。
- **证据**：上面实测 gaps `[0.768,0.736,0.749,0.755]`（目标 0.750，抖动 −14~+18ms）。
- **最小修复**：`playTone(notes[index], Math.max(0, next - ctx.currentTime), dur)`，并用 `setTimeout(advance, 间隔)`/下一次预约代替固定 16ms 轮询；停止时清 `previewTimer` 后 close ctx（现有逻辑已做）。

---

### R7【低】【bug】练习谱面速度永远印 ♩=80，与界面 60/80/100 和播放速度不一致

- **位置**：`tools/gen_score_xml.cjs:149`（melody 一律 `bpm: 80`）；界面速度在 `public/legacy/index.html:3802-3804`，播放用 `S.bpm`（`reference.js:42`、`2524/2542`）。
- **现象**：把速度切到 100，练习谱面仍显示 ♩=80，播放却是 100；切到 60 同理。
- **与游戏的关系（任务里问的 step=60/bpm）**：`reference.js` 用练习页的 `S.bpm`（只可选 60/80/100），游戏用 `chart.bpm`（84~108）；同一首「晚风」在练习页默认 80、在节奏页 96，而且练习页那份 `melody:song-mel-breeze` 谱是生成器按 80 BPM 写的完整旋律，两边不是同一个速度、也不是同一份谱。这本身不算错（两个功能），但用户先在练习页听、再到节奏页打，会感到「同一首曲子速度变了」。
- **证据**：Playwright 实测，`song-mel-breeze` 谱面 `<text>` 含 `= 80`（切到 100 BPM 后不变）；节奏谱 `chart:mel-breeze` 显示 96（与 chart 一致）。
- **最小修复**：练习谱生成时不要写死 tempo（去掉 `<direction>/<sound>`），或前端按 `S.bpm` 动态覆盖/隐藏速度标记。

---

### R8【低】【疑似】`meter[1]` 从未被读取：6/8 会被当 6 个四分拍；弱起/缺字段无校验

- **位置**：`src/rhythm.js:155-184`（`validateChart` 的整小节判断只用 `meter[0]`）、`timing.js:10/19`（拍 = 整数、`interval=60/bpm`）、`ear/lane.js:135`（`b % chart.meter[0]`）、`tools/gen_score_xml.cjs:57-58`（`bpb=item.meter[0]` 直接当时值，`bt` 只写进 `<time>`）。
- **现象**：当前 12 首只有 4/4 和 3/4，所以不触发；一旦有人加 6/8，会要求每小节敲 6 下、以四分音符为一拍，而 MusicXML 的小节只有 3 个四分音符长度，`b % 6` 的重音也落错。弱起同理：`nextTick=-beats` 永远假设第一小节从第 0 拍开始，`melFromBars`（`src/rhythm.js:62-77`）遇到小节内容不足会留空拍但不报错。
- **最小修复**：短期在 `validateChart` 里拒绝 `meter[1] !== 4` 的谱（并校验 `meter`/`durations` 必填）；要支持复合拍时统一引入 `beatUnit`（`beatsPerBar = meter[0]*4/meter[1]`，BPM 按 `beat-unit` 换算）。

---

### R9【低】【疑似】「空拍练习」谱面里一个休止符都没有

- **位置**：`src/rhythm.js:28-29`：`notes:[0,2,3,4,6]`、`durations:[2,1,1,2,2]`。时值正好填满 0-8，没有间隙，生成的 `chart:rest` XML 里也没有 `<rest>`（实测 2 小节 5 个音、0 个休止）。
- **现象**：名字叫「空拍练习」，但跟谱敲实际是「按 0/2/3/4/6 并按住三个 2 拍长音」，没有一拍拍子是空的；如果本意是练休止，用户会觉得内容不对（虽不影响拍速）。
- **最小修复**：要么改名为「长音/延音练习」，要么改成真正的休止（例如留空第 1、5 拍并用休止符填满小节，注意 `validateChart` 要求总时值是整小节）。

---

### R10【低】【体验】长按中按第二个键会提前中断长音

- **位置**：`ear/rhythm.js:278-280`（`tap()` 里只要 `state.holding` 存在且离尾端 ≥ −70ms 就 `endHold`），配合 `324-329`（`press` 允许多个不同 source 同时处于 down）。
- **现象**：空格按住长音时再按 F/J（或反过来），长音会被判「长按中断」并计 miss，即使长音键并没有松开。单键不会触发（`down.has(source)` 去重），但界面明示「空格 / F / J」，交替按键或双指同时可用。
- **证据**：代码路径；长音判定 `endHold` 的条件与 `release` 的 `source === state.holdSource` 不一致。
- **最小修复**：删掉 `tap()` 里 278-280 这三行，让长音只由 `release()`（同源松手）或 `expire()`（到线）结束——`release()` 已经允许提前 70ms，`expire()` 会在到线时自动结算。

---

### R11【低】【维护】两份手抄副本，改一处不会自动同步

- **位置**：`src/rhythm.js` 与 `v1/apps/web/public/legacy/index.html:926-1140` 是同一份内容的两个副本（本次 diff 逐字节一致）；`src/score_xml.js` 与 legacy 里的 `window.ScoreXML = {…}` 也逐字节一致。`v1/apps/web/vite.config.mjs:19-25` 只内联 `ear/*.js`，不读 `src/`。
- **风险**：修 R1 时如果只改 `src/`，随包页面不会生效；反之亦然。
- **最小修复**：让 `earPage()` 也从 `src/` 读 `rhythm.js`/`score_xml.js` 内联（或在 CI 加一条「两份相等」校验）。

---

## 3. 已排除的方向（查过且没问题的）

1. **曲目数据总时值**：12 首的 `notes[i]+durations[i]` 都能整除 `meter[0]`，无重叠、无意外空拍；`validateChart` 全部返回 true。（脚本见附录 A）
2. **MusicXML 与 CHARTS 一致**：每首的 `divisions=8`、`<time>` 拍号、`<per-minute>`/`<sound tempo>` 与 chart 的 meter/bpm 完全一致；每小节时值和 = `beats*4/beat-type*divisions` 全部相等；XML 起音序列 = `chart.notes`（e2e 第 91 行起的用例也在测这个，通过）。
3. **BPM 语义**：`<beat-unit>quarter</beat-unit>` + `interval=60/bpm`，所有谱都是四分音符为一拍；3/4 是「每小节 3 个四分拍」，不是 3/8。
4. **预备拍/重音**：实测 4/4 为 `[-4,-3,-2,-1]`、3/4 为 `[-3,-2,-1]`，重音在 `b % meter[0] === 0`；JS 里 `-4 % 4 === -0`、`-3 % 3 === -0`，与 `0` 比较为 true，负拍重音正确（`ear/rhythm.js:81`）。
5. **lookahead 不丢拍/不漂移**：拦截 `createRhythmKit` 记录 `tick`，热身谱 12 次 tick 的时刻精确等于 `startAt + b*0.6`（b=-4..7），无重复/遗漏；`setInterval(schedule,40)` + 0.2s 预排足够。
6. **重开/切歌 `startAt` 重置**：`startRound` 先 `reset()` 再重算 `startAt`（`ear/rhythm.js:153-173`），旧音频经 `silence()` 淡出并在 24ms 后断开。
7. **判定窗口与 ADR 一致**：`±35` perfect / `±70` good / 超出 miss（`timing.js:3-4,40-43`），长按松手早于尾端 70ms 记失误（`rhythm.js:209-214`），多敲 −50、总分下限 0（`timing.js:45-47`），strict 最佳分按 `mode+chart` 分开（`rhythm.js:24`）。ADR-020/022 的要求逐条对得上。
8. **音频延迟没有被重复补偿**：`startAt` 在 `ctx.currentTime` 轴，`audioTime` 把输入映射到「听到的」同一轴，相减时抵消；只有 R2 的估计误差。
9. **音画/判定同源**：轨道（`lane.draw` 用 `state.beat`）、谱面高亮（`state.current`/`markNote` 用同一个 `state.beat`）、判定（`currentBeat`）全部来自 `timing.audioTime`；示范鼓点与节拍器都按 `startAt + beat*interval` 入队（`rhythm.js:79/88/94`，tick 实测命中该公式），两者对齐。练习页的试听/节拍器用的是另一个 `S.toneCtx`（`legacy:2481-2487/2489/2525`），与游戏的 `ctx` 相互独立；两者不会同时响，因此不存在跨时钟对齐问题。
10. **谱面音符下标与 CHARTS 对齐**：12 首 `g.note` 数量 = `chart.notes.length`，延长线数量 = 长音数；延长线 `--split=100/duration` 对 1.5 拍是 66.7%，实测分段比例合理。（本库目前没有休止符，见 R9；将来若加带休止符的谱，需要再确认 Verovio 是否把休止符也输出成 `g.note`，否则 `scoreNotes[span.index]` 会错位。）
11. **旧 80/160 判定已不参与 v1**：`src/rhythm.js` 里的 `PERFECT_MS/GOOD_MS/judge/summarize` 是遗留常量/函数；v1 实际用 `timing.js` 的 35/70（legacy 页里 `R.GOOD_MS` 的引用都在被 `vite.config` 删掉的旧游戏脚本里）。别被这两个常量误导。
12. **e2e 回归**：HEAD 上 `ear.spec.ts` 8 项全过（含 12 首时值/BPM、±35/70、长按提前松手、空格连发过滤）。

---

## 4. 逐曲目核对表

（总拍数 = 最后一个音 `beat+duration`；小节数 = 总拍数 / `meter[0]`；「XML」= MusicXML 起音/时值与 CHARTS 是否一致）

| id | 名称 | 拍号 | BPM | 总拍数 | 小节 | 整小节 | XML | 问题 |
|---|---|---|---|---|---|---|---|---|
| warmup | 热身 8 拍 | 4/4 | 100 | 8 | 2 | ✅ | ✅ | 无 |
| quarter | 四分音符 | 4/4 | 72 | 12 | 3 | ✅ | ✅ | 无 |
| eighth | 八分音符 | 4/4 | 72 | 8 | 2 | ✅ | ✅ | 无 |
| dotted | 附点节奏 | 4/4 | 80 | 8 | 2 | ✅ | ✅ | 跟谱敲中 1.5 拍音须按住（ADR-022 设计如此） |
| sync | 切分节奏 | 4/4 | 80 | 8 | 2 | ✅ | ✅ | 无 |
| waltz | 3/4 圆舞曲 | 3/4 | 96 | 12 | 4 | ✅ | ✅ | 无（预备 3 拍已实测） |
| combo | 综合练习 | 4/4 | 92 | 12 | 3 | ✅ | ✅ | 长音尾端与下一音同拍，换键需先松后按（体验） |
| rest | 空拍练习 | 4/4 | 80 | 8 | 2 | ✅ | ✅ | R9：谱面没有休止符，名字与内容不符 |
| mel-breeze | 晚风（完整版） | 4/4 | 96 | 80 | 20 | ✅ | ✅ | 游戏内正常；**试听/连唱按 92 拍播放**（R1） |
| mel-rain | 雨巷（完整版·十六分） | 4/4 | 84 | 80 | 20 | ✅ | ✅ | 游戏内正常；**试听/连唱按 104 拍播放**（R1）；16 分间距 178ms > 2×70ms 窗口，判定不重叠 |
| mel-starry | 星空（完整版·3/4） | 3/4 | 100 | 72 | 24 | ✅ | ✅ | 游戏内正常；**试听/连唱按 86 拍播放**（R1） |
| mel-twinkle | 小星星（完整版） | 4/4 | 108 | 48 | 12 | ✅ | ✅ | 游戏内正常；**试听/连唱按 42 拍播放**（R1） |

---

## 附录 A：关键复现命令（都在 `/tmp`，不写仓库）

```bash
# 1) 曲目总拍数/小节数/合法性
node - <<'EOF'
const fs=require('fs'),vm=require('vm');const s={window:{}};s.globalThis=s;
vm.runInNewContext(fs.readFileSync('src/rhythm.js','utf8'),s);
for(const c of s.window.SolfegeRhythm.CHARTS){
  const end=c.notes.at(-1)+c.durations.at(-1);
  console.log(c.id,c.meter.join('/'),c.bpm,'beats',end,'bars',end/c.meter[0],"valid",s.window.SolfegeRhythm.validateChart(c));
}
EOF

# 2) 4 首完整歌的 durations vs beatsOf
node - <<'EOF'
const fs=require('fs'),vm=require('vm');const s={window:{}};s.globalThis=s;
vm.runInNewContext(fs.readFileSync('src/melody.js','utf8'),s);
vm.runInNewContext(fs.readFileSync('src/rhythm.js','utf8'),s);
for(const m of s.window.SolfegeData.MELODIES.filter(m=>m.id.startsWith('song-')))
  console.log(m.id,'notes',m.notes.length,'Σdurations',(m.durations||[]).reduce((a,b)=>a+b,0),
              'ΣbeatsOf',s.window.SolfegeData.beatsOf(m).reduce((a,b)=>a+b,0));
EOF
```

3) 浏览器实测（Playwright，`cd v1 && npm run dev -- --host 127.0.0.1 --port 5175`，用 `page.frames()` 取 `legacy/index.html` 那个 frame）：
- 拦截 `window.createRhythmKit` 记录 `tick/hit/lead` 的 `time`，对比 `startAt + b*interval`；
- 拦截 `AudioContext.prototype.createOscillator` 记录 `start`，量「听整条」/节拍器的实际间隔；
- 用桩 `AudioContext`（`currentTime` 可写）把时钟钉在目标 ±ms，验证 R4 的双罚与 R2 的窗口。

4) 回归：`npx playwright test --config=<临时 config，端口 5176> ear.spec.ts` → 8 passed。
