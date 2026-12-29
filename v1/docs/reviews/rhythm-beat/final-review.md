# 节奏游戏“拍子不对”——终审结论（Claude）

> 输入：`review-codex.md`（Codex）、`review-deepseek.md`（DeepSeek）、终审复核（2026-12-14）。
> 范围：`v1/apps/web/ear/*`、`public/legacy/index.html`（随包发布副本）、根 `src/melody.js` / `src/rhythm.js`。本轮未改代码。

## 0. 一句话结论

游戏核心（Web Audio 预排程、同钟判定、±35/±70ms、预备拍、重音）在 Chrome 下是对的，12 条节奏谱 96 小节 / 408 音与 MusicXML 一致。
用户感到“拍子不对”，主要是下面 5 个**确定存在**的问题叠加，而不是判定窗口本身错了。

## 1. 已确认问题（按严重度）

| # | 严重度 | 现象 | 根因 | 来源 / 复核方式 |
|---|---|---|---|---|
| F1 | 高 | 4 首完整曲“听整条/连唱”时值全错：微风 92 拍 vs 谱 80、小雨 104 vs 80、星空 86 vs 72、小星星 42 vs 48 | 这 4 首只有 `durations` 没有 `beats`，`beatsOf()` 回退为每音 1 拍 | 双方 + 终审 vm 脚本实测 |
| F2 | 高 | 默认“打拍子”模式只判整数拍，但谱面高亮每个音头；照谱敲会被大量判多敲（暖身 650/800、附点 200/800） | 模式语义与谱面提示不一致，默认模式选错 | Codex #01，代码确认 |
| F3 | 高 | 敲击反馈音落在 `ctx.currentTime`，比节拍器晚一个输出延迟，听感“我敲得拖” | 反馈音没减延迟/没对齐目标拍 | Codex #02 |
| F4 | 中 | Safari / 蓝牙耳机下系统性偏晚（实测 100ms 延迟会残留约 95ms） | `outputLatency` 不可用时回退不足，无校准入口 | Codex #06、DS R2 |
| F5 | 中 | 一次敲晚 = miss + 多敲 −50 双重扣分，提示“多敲” | `tap()` 先 `expire()` 再找下一目标，落空计 extra | DS R4，代码确认 `ear/rhythm.js` tap |
| F6 | 中 | 长音按住时按第二个键会提前结束长音 | `tap()` 里 `state.holding` 分支调用 `endHold` | DS R10，代码确认 |
| F7 | 中 | 旧练习页节拍器：只有第一下重音、`setInterval` 漂移、3/4 拍用 4 拍预备 | legacy `startMetronome` 用 setInterval + `playClick(0,false)` | DS R3，代码确认 `public/legacy/index.html:2540` |
| F8 | 低 | 试听整条有 ±15ms 抖动 | `reference.js` 16ms 轮询后立即发声 | DS R6，代码确认 |
| F9 | 低 | 主线程卡顿时会跳拍；输入晚到一帧被先判 miss | 排程/过期依赖 rAF | Codex #04/#05（推断，未真机复现） |
| F10 | 低 | 连唱预备拍切到游戏后仍在响；练习谱恒显 ♩=80；空拍练习无休止符；6/8 不支持 | 各自独立小缺陷 | Codex #07/#10、DS R7/R8/R9 |

另：节奏类 4 条（quarter/eighth/dotted/sync）有 `beats` 但旋律 XML 全是四分音符，谱面与播放不一致（Codex #11）。

## 2. 最小修复清单

| 批次 | 内容 | 改动位置 | 建议执行 |
|---|---|---|---|
| P0 | F1：4 首曲补 `beats`（由 `durations` 映射）；F5：落空不再叠加 extra；F6：删除 tap 中 endHold 分支；F3：反馈音按目标拍时刻/扣延迟播放 | v1 挂载层（`ear/*`）优先，必要时同步 legacy 副本 | Claude |
| P0 | F2：默认改“跟谱敲”，或“打拍子”模式只高亮拍点；提示文案说清两种模式 | `ear/panel.html`、`ear/rhythm.js` | Claude，文案需用户确认 |
| P1 | F4：延迟合理性检查 + “校准”入口（敲 8 下求平均偏移，存本机） | `ear/timing.js` + 新存储键（先写 ADR） | Claude |
| P1 | F8：参考音按 `next - ctx.currentTime` 预排程 | `ear/reference.js` | DeepSeek |
| P2 | F7/F10：legacy 节拍器改绝对网格 + 小节重音、3/4 预备拍、♩ 显示真实 BPM | `public/legacy/index.html`（发布副本） | 需用户决定是否允许改旧版副本 |
| P2 | Codex #11 节奏类旋律谱重出 | `tools/` 谱面流水线 | DeepSeek |

每批改完跑：`node test/rhythm.test.mjs`、`cd v1 && npm test`、`npm run test:e2e`（视唱练耳 8 项）、`npm run build`；F1/F5/F6 各加一条回归测试。

## 3. 需要用户决定

1. 默认模式改成“跟谱敲”还是保留“打拍子”并改高亮？
2. 是否允许修改 `v1/apps/web/public/legacy/index.html`（旧版发布副本）的节拍器？AGENTS 规定不改根目录旧版，副本修改需确认。
3. “空拍练习”改名还是补休止符？
4. 具体症状（哪首曲 / 哪种模式 / 设备 / 是否蓝牙）——可确认是否还有未覆盖的原因。
