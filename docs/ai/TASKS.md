# 任务板

> 状态：`待领` → `进行中` → `待验收` → `已完成`；被外部条件卡住标 `阻塞`。
> 领任务时把自己的名字/agent 写进 owner 列，并只改规格里列出的文件。
> 每个任务完成后：跑门槛 → 提交 → 更新本表与 `docs/ai/STATUS.md`。

> **两条任务线别混**：本文件是**产品功能任务**（T1–T6，乐理主线）。
> **编排任务**（C 系列 + M1 合并，带 run task id、执行 agent、额度成本）在
> [`v1/docs/ai/TASKS.md`](../../v1/docs/ai/TASKS.md)，当前全部未启动 worker。

## 总览

| ID | 任务 | 优先级 | 量级 | 依赖 | 状态 | Owner |
|---|---|---|---|---|---|---|
| V3 | 组内离线校对稿，按关试听、对照谱例与批注，独立于正式应用 | P1 | M | S7、T1 | 待验收 | Codex + DeepSeek 验收场景 |
| R9 | 手机模式备份恢复、损坏保护与试玩隔离 | P0 | M | ADR-039 | 待验收 | Codex + DeepSeek 提示语 |
| R8 | 预览保留草稿、提示次数续答、空间不足提醒与模考重存 | P0 | M | ADR-038 | 待验收 | Codex + DeepSeek 边界用例 |
| S8 | 课后小票、离线纪念卡、直接选关与跨页交付 | P1 | M | ADR-037 | 待验收 | Codex + DeepSeek 文案初稿 |
| R7 | 自编关卡预览、另存冲突题、导入失败恢复、删除撤销 | P0 | M | ADR-036 | 待验收 | Codex + DeepSeek 提示语初稿 |
| S7 | 40 关声音示范、琴房三轮听辨小课、配乐换题对照 | P1 | L | ADR-035 | 待验收 | Codex + DeepSeek 验收用例 |
| P6 | 首页继续拆包，断网前逐项确认，缺图或缺包时可重试 | P0 | M | ADR-028、033 | 待验收 | Codex |
| R6 | 错题按章练，订正后隔天先自测，首页和报告能回到当天任务 | P1 | M | R5、S6 | 待验收 | Codex + DeepSeek 边界用例 |
| S6 | 订正大小三和弦后的小汐来信、配乐与换题反馈 | P1 | S | S5、ADR-032 | 待验收 | Codex + DeepSeek 文案与边界用例 |
| S4 | 今日一练与琴房共用课表 | P0 | S | ADR-030 | 待验收 | Codex + DeepSeek 边界用例 |
| S5 | 可选配乐委托《末班渡轮》 | P1 | M | S4 | 待验收 | Codex + DeepSeek 文案 |
| S1 | 琴行经营 | P1 | — | ADR-025 | 已完成 | Claude + DeepSeek 插画 |
| S2 | 每日特别课、店助小汐与琴房手记 | P1 | M | ADR-026 | 待验收 | Codex + DeepSeek 头像、测试与文档 |
| S3 | 海边琴房实景、布置、学员来信与窗边合奏 | P1 | L | ADR-027 | 待验收 | Codex + DeepSeek 文案、测试与文档 |
| U2 | 主菜单、全部关卡、报告、练耳与全站视觉统一 | P1 | L | S3 | 待验收 | Codex + DeepSeek 回归脚本与检查 |
| A0 | [小汐离线立绘预览和约稿包](../../v1/tools/portrait-preview/README.md) | P1 | S | U2 | 待验收 | Codex + DeepSeek 核对约稿说明 |
| A1 | [小汐微笑立绘及美术规范](../art/style-v1/README.md)，已选定角色母图 | P0 | S | S2 | 已完成 | Codex |
| A2 | 小汐专注、开心、困惑、惊喜四种表情与离线预览 | P2 | S | A1 | 待验收 | Codex + DeepSeek 台词初稿与验收清单 |
| A5 | 接入小汐正式立绘与表情，适配手机及离线缓存 | P1 | S | A1、A2 | 待验收 | Codex + DeepSeek 回归清单 |
| U1 | 海洋主题双端美化（乐理全页面换肤） | P1 | M | 无 | 已完成 | Codex |
| E5 | 二分音符和附点时值线、跟谱长按判定 | P1 | S | ADR-022 | 已完成 | Codex |
| E4 | 浮光原版演奏与移动端适配 | P1 | M | ADR-023 | 已完成 | Codex |
| E3 | 按正拍打拍子、跟谱敲与严格判定 | P0 | M | ADR-020 | 已完成 | Codex |
| E2 | 视唱练耳双端布局、节奏判定反馈、鼓组与试听 | P0 | M | ADR-019 | 已完成 | Codex + DeepSeek 音色 |
| R1 | 金种子双端首页、章节与快捷入口 | P0 | M | ADR-017 | 已完成 | DeepSeek 首页 |
| R2 | PC 谱例分栏、键盘与移动答题 | P0 | M | ADR-017 | 已完成 | DeepSeek 关卡 |
| R3 | 双端模拟卷答题卡与错题回顾 | P1 | M | ADR-017 | 已完成 | DeepSeek 模考 |
| R4 | 历史进度、选项分布、学习报告与独立验收 | P0 | M | ADR-017 | 已完成 | Codex |
| R5 | 错题专项训练与双端错题本 | P1 | S | ADR-018 | 已完成 | DeepSeek 闯关 |
| P2 | 首访离线准备提示与实测（R2），保留 12 张谱例预缓存 | — | — | P1 | 待验收 | Codex |
| T10 | 修复 T8 学习报告旧记录统计（R2），新增 3 项回归 | — | — | T8 | 待验收 | Codex |
| T9 | 修复 T7 续答结算、清空回滚、护盾和重复键（R2），新增 8 项回归 | — | — | T7 | 待验收 | Codex |
| T1 | 内容扩容：10 → 20 → 40 个知识点（50 → 100 → 200 题） | P0 | M（2–3 天） | 无 | 已完成 | Codex |
| T4 | 首屏拆包，移除 supabase 主包依赖 | P0 | S（半天） | 无 | 已完成 | Codex |
| T5 | 学习记录导出/导入 + 重置入口 | P1 | S（半天） | 无 | 待验收 | Codex |
| T2 | 谱例题面补齐（MuseScore 流水线） | P1 | M（1–2 天） | T1 已放行 | 待验收 | Codex |
| T6 | 模拟卷错题进入错题本/掌握度（设计先行） | P2 | M | ADR-010 拍板 | 阻塞 | — |
| T3 | 教师端最小闭环（班级/作业/班级报告） | — | L（1–2 周） | ADR-011 拍板 | 冻结（ADR-012） | — |

**2026-12-29 本地待验收**　P6、R6–R9、S7–S8 和 V3 的实现与自动检查已完成。见[本地验证](STATUS.md)和[复验步骤](VERIFY.md)。[同学试玩](../../v1/tools/ferry-preview/README.md)与[内部内容校对](../../v1/tools/content-review/README.md)分开发放。下一步安排独立回归、实体手机试听和音乐教师复核，尚未部署。下文的排期和首轮审订保留为历史记录。

**U2 全站视觉统一（2026-12-17）** [主菜单](../../v1/tests/screenshots/home-1366.png)、[40 个关卡](../../v1/tests/screenshots/theory-home.png)、[我的琴房](../../v1/tests/screenshots/studio-390.png)和[视唱练耳](../../v1/tests/screenshots/ear-practice-390.png)已接入。详见[本地回归](STATUS.md#2026-12-17-全站视觉统一--u2-本地回归)与[美术记录](../art/site-art.md)。实体设备与独立验收待安排。

**U1 海洋主题美化（2026-12-14）** 用户已确认双端视觉效果。提交 `9de3af0` 位于 `feat/sea-ui`，尚未合并到 `main`。
- 仅提交 `v1/apps/web/` 下的 24 个文件，含双端页面、统一导航、图标、离线缓存和 3 张海洋主题图片。
- [双端预览](../../v1/docs/reviews/sea-ui/)包含 1366px 与 390px 首页和谱例答题页。
- 从暂存区独立还原项目后，284 项单测与集成、63 项 E2E、生产构建和离线检查全部通过。

**内容修订（2026-12-14 初审）**：`v1/docs/reviews/theory-bank-audit.md` 列出 13 项优先修订 + 25 条建议，建议修订前暂停用相关关卡和随机模拟卷做正式测评/宣传。是否立任务、谁改、改完谁复核，待用户与主控决定。

T1 实现提交 `d632cf3`。技术门槛已通过，新增的 10 张概念卡与 50 道题待音乐专业教师复核。

T5（`bc14813`）待独立验收。T2 新增 6 张谱例，现有 12 张已通过离线检查，新增谱面与题干待音乐专业复核。

## 已放行顺序

T1 已通过独立验收；T4 已完成（主入口 gzip 185.67 → 110.09 kB）。

**原阶段顺位见 `v1/docs/ai/SPRINT-19D.md`**（ADR-012：小三门产品线）：
M1 合并 → T5 导出/导入 → T2 谱例 → T1b 内容 20→40 → C5 全量回归。
视唱练耳保留 iframe 不迁移（入口验收见编排任务 E1）；教师端 T3 冻结，不在 v1.0 范围。

## 待拍板

- 模考错题是否计入掌握度与错题本（T6 / ADR-010）。
- 内容扩到 40 个知识点后，模拟卷维持 40 题（每知识点抽 1 题）是否合适。
- 教师端已移出 v1.0（ADR-012）。后续是否接入后端和账号、开放哪些机构版功能、如何收费，待用户决定。

## 通用验收（每个任务都要满足）

- `cd v1 && npm test`：当前 341 项全过（新增测试要说明新增数量）
- 动过页面：`npx playwright test` 106 项通过（新增流程要加 spec）
- `npm run build` 通过；动过 PWA 跑 `node scripts/check-offline.mjs`
- 文档数字同步：`README.md`、`v1/docs/competition/one-pager.md`、`docs/ai/STATUS.md`
- 提交信息 `type(scope): summary`，一个提交只做一件事

## 任务规格

- [T1 内容扩容](tasks/T1-content-40.md)
- [T2 谱例题面](tasks/T2-score-images.md)
- [T3 教师端最小闭环](tasks/T3-teacher-lite.md)
- [T4 首屏拆包](tasks/T4-bundle-split.md)
- [T5 学习记录导出/导入](tasks/T5-data-export.md)
- [T6 模拟卷与错题本联动](tasks/T6-mock-integration.md)
