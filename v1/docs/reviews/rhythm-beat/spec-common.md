# 节奏游戏「拍子不对」复审任务（只读）

仓库：/Users/Zhuanz/Documents/deepseek-harness/3D国漫短剧/demo_solfege（分支 feat/sea-ui，HEAD 9de3af0）。先读 AGENTS.md。

## 背景
用户（产品负责人）反馈：视唱练耳里的节奏游戏「拍子不对」。没有更具体的描述。你的任务是**找出所有可能让用户感觉拍子不对的原因**，并给出证据。

## 范围
- 游戏实现：`v1/apps/web/ear/`（rhythm.js 主循环与调度、timing.js 计划与判定、lane.js 轨道绘制、drums.js 合成音色、reference.js 试听、practice.js 挂载）
- 曲目与谱面数据：根目录 `src/rhythm.js`（CHARTS、melFromBars、MusicXML 曲目转换），以及 legacy 页如何把谱面传给游戏
- 组装：`v1/apps/web/vite.config.mjs`、`v1/apps/web/public/legacy/index.html`
- 规则依据：`docs/ai/DECISIONS.md` 的 ADR-019、ADR-020、ADR-022
- 现有测试：`v1/e2e/ear.spec.ts`、`v1/tests/` 下相关单测

## 至少核查这些方向
1. **曲目数据本身**：每首曲目的 notes/durations 累加是否等于 小节数×拍号；3/4、附点、切分、休止、弱起（pickup）是否被正确换算成以四分音符为一拍；MusicXML 的 divisions/time 签名/八六拍等复合拍子是否被错当成 6 个四分拍；BPM 指的是哪种音符为一拍。
2. **节拍器调度**：预备拍（负数 beat）数量与拍号是否一致、首拍重音位置是否落在小节第一拍（b % meter[0] 对负拍和弱起是否正确）、lookahead 调度是否会丢拍/重拍/漂移、暂停/重开后 startAt 是否重置。
3. **音画同步**：轨道、谱面高亮、节拍器声音、示范鼓点、旋律试听是否共用同一时钟；outputLatency 补偿是否被重复或遗漏（声音调度用 contextTime，判定用 audioTime 减延迟，画面用什么？）。
4. **判定**：打拍子与跟谱敲模式的目标点、±35/±70ms 窗口、长按松手判定、多敲扣分，是否与 ADR-020/022 一致；判定时间戳换算是否在 Safari/无 getOutputTimestamp 时偏移。
5. **试听/示范**：reference.js 的 step=60/bpm 是否与游戏一致；示范鼓点与节拍器是否对齐。
6. 其他你发现的任何会导致节奏、速度、重音、时值听起来或判起来「不对」的问题。

## 规则
- **只读审查，不改任何仓库文件，不提交。** 可以在 /tmp 下写临时脚本、跑 node、跑 `cd v1 && npm run dev` 或 Playwright 去实测（端口用 5175+ 避免冲突），用完关掉。
- 每条结论必须有证据：文件:行号，最好附可复现的计算或脚本输出。没有证据的写成「疑似」。
- 区分：确定的 bug / 疑似 / 设计如此但体验差。
- 不要给大段重构方案，给最小修复建议。

## 交付物
把报告写到下面指定的文件（只允许写这一个文件），中文，结构：
1. 结论摘要（最可能让用户觉得「拍子不对」的前 3 个原因）
2. 发现列表：编号、严重度（高/中/低）、类型（bug/疑似/体验）、位置、现象、证据、最小修复建议
3. 已排除的方向（查过且没问题的，简述依据）
4. 逐曲目核对表（id、拍号、BPM、总拍数是否整小节、问题）

完成后用 worker_done 汇报报告路径和摘要。
