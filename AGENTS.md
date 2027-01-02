# AGENTS.md — 乐理闯关 v1.0

> 这是给 AI 的唯一入口页。任何 AI（Codex / Claude / DSH）接手本仓库，先读完这一页，
> 再读 `HANDOFF.md`（交接单）和 `docs/ai/TASKS.md`（任务板）。
> 当前主控：**Codex**（2026-12-12 起）。人类负责人：用户（最终产品决策在他那里）。

---

## 1. 这是什么

面向中国音乐艺考生的**小三门陪练产品**（乐理 + 视唱 + 练耳）：乐理为闯关主线（知识点树 + 一关 5 题 + 错题本 + 掌握度 + 模拟卷 + 题库导入），视唱练耳复用 v0.7 Demo 经 iframe 挂载（`/ear`、`/practice`），v1 通过 `apps/web/ear/` 改进节奏游戏和试听，保留原音高检测与曲库（ADR-019）。
纯前端，无后端、无登录依赖，数据存本机；生产构建是 PWA，断网可演示。

- 代码在 `v1/`，应用入口 `v1/apps/web`
- 线上形态：静态站点（Cloudflare Pages 一类），根路径直接进产品
- 根目录的 `index.html` / `src/` 是「视唱练耳 v0.7」Demo，**只保留可运行、不重构**；通过 `v1/apps/web/public/legacy/index.html` 随包发布，挂在 `/ear` 与 `/practice`（见 ADR-012）

## 2. 30 秒跑起来

```bash
cd v1
npm install          # 首次
npm run setup:tests  # 安装独立测试依赖
npm run dev          # http://localhost:5173/ ，根路径直接进乐理
npm test             # 单测/集成：23 + 94 + 91 + 196 = 404 项
npm run test:e2e     # Playwright 193 项（自动起 5174）
npm run build        # tsc --noEmit + 生产构建
```

演示/验收不需要登录、不需要网络。进度存 localStorage，内置关卡与模拟卷草稿存 sessionStorage。

## 3. 改完必须过的门槛

| 什么时候 | 命令 | 期望 |
|---|---|---|
| 任何改动 | `cd v1 && npm test` | 4 组全 pass，`fail 0` |
| 动过页面/路由 | `cd v1 && npm run test:e2e` | 193 passed（业务 12、模考复盘 6、查找 3、琴房 10、换课 2、答疑 4、小票 2、配乐 4、来信 3、听辨 5、琴键 3、排练 4、听鼓接力 4、回顾 4、练习单 2、掌握度 3、导入 3、谱例 7、修订 5、续答 2、结算 2、备份 5、视唱练耳 10、输入 10、输出 8、播放 8、浮光 2、双端 8、无障碍 8、窄屏 20、离线与手机模式 23、视唱地图 1） |
| 动过类型/构建配置 | `cd v1 && npm run build` | 构建成功 |
| 动过 PWA/SW/首屏 | `node v1/scripts/check-offline.mjs` | 断网后首页可渲染、关卡可进、琴房可排课 |

不要为了绿而删测试；测试是产品契约（星级、掌握度、错题移除、断点续答都在里面）。

## 4. 代码地图

| 路径 | 职责 |
|---|---|
| `v1/apps/web/src/App.tsx` | 路由表：`/`、`/theory`、`/theory/:levelId`、`room`、`review`、`report`、`import`、`mock`；另有旧版登录/闯关路由（不在演示路径上） |
| `v1/apps/web/src/theory/levels.ts` | **内置题库**：40 个知识点、每关 5 题、概念卡、易错点；`THEORY_LEVELS` 顺序即考纲 A→E |
| `v1/apps/web/src/theory/chapters.ts` | 章节分组（A 记谱 / B 节奏 / C 音程 / D 和弦 / E 调式 + 我的题库），内置优先、导入后置 |
| `v1/apps/web/src/theory/TheoryPage.tsx` | 关卡页：概念 → 答题 → 结算（连击、护盾、提示、下一关） |
| `v1/apps/web/src/theory/scoring.ts` | 星级、练习点、连击、排除选项（纯函数，先改这里再改 UI） |
| `v1/apps/web/src/theory/storage.ts` | 读写 `solfege.theory.v1`，出现损坏时尽量展示可读记录并保护原件 |
| `v1/apps/web/src/theory/studio.ts` | 学员订单、每日特别课、口碑、手记、来信与布置，见 ADR-025–027 |
| `v1/apps/web/src/theory/room.ts` | 练习点、琴房升级、团员解锁、结算入账 |
| `v1/apps/web/src/theory/scoreCatalog.ts` | 取内置谱例清单。`Notation.tsx` 控制作答和重载，`ScoreReader.tsx` 负责放大与定位，`ScoreRepair.tsx` 负责修订副本 |
| `v1/apps/web/src/theory/afterClass.ts` | 交付内置课后可答疑，先抽本次备课错题，不改变成绩，见 ADR-050 |
| `v1/apps/web/src/theory/levelIndex.ts` | 知识点搜索和进度筛选，`LevelFinder.tsx` 提供查找框 |
| `v1/apps/web/src/theory/worksheet.ts` | 独立练习单，`paperFigures.ts` 校验内嵌谱例，见 ADR-042 |
| `v1/apps/web/src/theory/review.ts` | 错题本推导（最近一次答错才收录，答对移出）+ 掌握度 |
| `v1/apps/web/src/keys/` | 琴键小课，三轮补三音与回看，见 ADR-043 |
| `v1/apps/web/src/rehearsal/` | 小满的节奏排练、听写与听鼓接力，谱面和鼓声共用卡片时值，见 ADR-055、060 |
| `v1/apps/web/src/theory/calendar.ts` | 当地日期和跨日订阅，见 ADR-056 |
| `v1/apps/web/src/playbackOutput.ts` | 听辨、琴键、配乐、合奏的播放设备状态。视唱练耳的独立输入和输出在 `v1/apps/web/ear/` |
| `v1/apps/web/src/listen/` | 40 组声音示范、三轮听辨小课、音画同步与主动播放，见 ADR-035 |
| `v1/apps/web/src/theory/ledger.ts` | 当日小票汇总。纪念卡用本机画布导出，不写存档 |
| `v1/apps/web/src/theory/report.ts` | 学习报告聚合（答题数、正确率、天数、最弱、下一步） |
| `v1/apps/web/src/theory/mock.ts` | 模拟卷抽题、判分、最近成绩、**草稿存取**（sessionStorage） |
| `v1/apps/web/src/theory/mockStudy.ts` | 按章复盘、错题再练和换题。原卷选择随成绩校验，见 ADR-058、059 |
| `v1/apps/web/src/theory/import.ts` | CSV 解析与校验，`importPlan.ts` 处理编号冲突和另存 |
| `v1/apps/web/src/theory/customLevels.ts` | 导入关卡持久化（`solfege.theory.custom.v1`） |
| `v1/apps/web/src/theory/TheoryImport.tsx` | 导入页：模板下载、粘贴/选文件、预览、删除 |
| `v1/apps/web/public/sw.js` + `manifest.webmanifest` | PWA 与离线缓存；**只在生产注册**（见 `main.tsx`） |
| `v1/tools/theory-scores/` | MuseScore 谱面流水线：MusicXML → SVG → `public/theory/` |
| `v1/tools/ferry-preview/`、`v1/tools/content-review/` | 生成两个独立试玩、画册、内部内容复核页，检查命令见各自 README。含答案的复核页单独保管 |
| `v1/tests/app/` | jsdom 真实挂载测试（编译到 `.build` 再跑），业务规则 + 页面行为 |
| `v1/e2e/` | Playwright：业务流 + axe 无障碍 |
| `v1/docs/competition/` | 比赛材料（一页纸、BP、演示脚本、Q&A），数字改动要同步 |
| `v1/packaging/` | 软件包来源：启动脚本 + `serve.py`（`--lan` 手机模式）+ `qr.py`；`build-software-zip.sh` 出包 |

## 5. 不可违反的规则

1. **不虚构数据**：不虚构收入、用户数、提分数字；比赛材料里的占位必须标注“示例/待核”。
2. **题目内容要准**：新增题必须给解析；不确定的乐理结论先查证或标 TODO，不猜。不使用未授权真题。
3. **不改旧版**：根目录 `index.html`、`src/` 保持可运行，不重构。
4. **纯前端约束**：默认不加后端依赖；需要账号/云端时先写接口契约，再谈实现。
5. **一个文件一个 owner**：并行开发时按文件边界分工（见 `docs/ai/CONVENTIONS.md`）。
6. **每次提交前跑门槛**（第 3 节）；提交信息用中文或英文的 `type(scope): summary`。
7. **产品数字要对得上**：文档里的测试数、知识点数、题量必须和代码一致；改了内容就同步 `v1/docs/competition/` 和 `README.md`。

## 6. 数据与存储（不要随意改键名/结构）

| 键 | 位置 | 内容 |
|---|---|---|
| `solfege.theory.v1` | localStorage | `{ points, upgrades, bestStars, attempts(≤50), archive?, members, studio? }` |
| `solfege.theory.custom.v1` | localStorage | 导入的关卡数组 |
| `solfege.theory.mock.v1` | localStorage | 最近一次模拟考结果，含可选的错题题号和原选择 `wrongMarks` |
| `solfege.theory.mock.draft.v1` | **sessionStorage** | 未交卷草稿 `{ paper, answers, index, orders?, pendingSave? }`，只认同题库题号 |
| `solfege.theory.level.draft.v1` | **sessionStorage** | 当前内置关卡草稿 `{ version, levelId, answers, index, orders?, shieldUsed?, hints?, roundId? }`，见 ADR-016、038 |

核心不变量：

- 星级：正确率 100%→3 星、≥80%→2、≥60%→1；最佳星只升不降
- 练习点只在结算入账一次（基础分 + 琴房加成 + 节奏担当加成）。学员订单在交付时独立入账一次，包含设施与特别课加成
- 掌握度 = 该关历史作答的累计正确率；**≥90% 记为已掌握**（用实际累计数判断，不用取整后的展示值，见 ADR-048）
- `MOCK_TOTAL = Math.min(40, THEORY_LEVELS.length * 2)`，当前每个内置知识点抽 1 题，模拟卷独立计分
- 近期最多 50 条，更早记录进入 `archive`。错题专项记录标记 `kind: "review"`，计入掌握度，不发星或练习点
- 导入关卡 id 统一 `custom-` 前缀，章节归属看知识点编号前缀，其次章节名，否则进「我的题库」

## 7. 当前进度（2027-01-02）

- 40 个知识点 / 200 题、**40 题模拟卷（可断点续答）**、错题本、掌握度、学习报告、琴行经营（口碑五级、每日学员订单从薄弱知识点生成、练到 80% 交付、5 件设施、每日特别课、手记、学员来信、自由布置与窗边合奏）、CSV 导入
- 首页和报告可打开离线练习包，手动检查会重读文件并补缺，见 ADR-057。普通 HTTP 手机模式仍需电脑保持在线。
- 模考可看五章得分，重做错题、换题巩固、打印练习单。换新卷后首次作答前可撤销，离开页面后不能撤销，见 ADR-058、059。
- 今日一练和琴房共用当天课表。可选配乐委托《末班渡轮》在 `/theory/room/ferry`，代码位于 `v1/apps/web/src/ferry/`，见 ADR-030、031。
- 订正 D-01 大小三和弦题后可从小汐来信进入配乐，见 ADR-032。小汐来信只在本轮结算展示，独立离线样例与主应用存档隔离，见 [试玩构建说明](v1/tools/ferry-preview/README.md)。
- 内置关卡可听 A / B 示范，琴房有三轮听辨和当日小票。错题订正后安排三次回顾。题库冲突可另存，概念预览保留原草稿。损坏的进度先下载副本，见 ADR-033–039。
- 选关可搜索、错题本可制作练习单。琴房可练三轮琴键、交付后可给学员答疑。报告支持掌握度试算和备份合并预览。设备中断、跨页重置和离线更新机制见 ADR-040–050。
- 视唱按音频设备时钟走完预备拍。题图未就绪时不可盲答。失效的旧题可另存修订版，同关其他错题可继续订正。无法继续的自编课可由店长确认换课，见 ADR-051–054。
- 琴房可跟小满排练 2/4、3/4 和 6/8，从听辨进入另一组节奏听写。校时后重新检查琴房课表与回顾日期，见 ADR-055–056。
- 排练顶部可进听鼓接力。两小节互相出题，支持传手机、五位题码、下载 PNG 题卡和单人练习。听完或主动看文字提示后还原，错处可对照听。仅保留当次第一稿，不记成绩，见 ADR-060。
- 给同学的[综合与短版试玩](v1/tools/ferry-preview/README.md)和[教研组校对稿](v1/tools/content-review/README.md)在正式路由之外，后者含答案。
- 404 单测/集成通过；193 个 E2E 用例逐项通过（初跑 192 通过，1 个造题夹具修正后专项通过）；`build` 通过
- 未做：教师端/机构版；视唱练耳原生化（v1.1）；支付与小程序

详细状态、决策、风险见 `docs/ai/STATUS.md`、`docs/ai/DECISIONS.md`。

## 8. 任务去哪找

- **全部资料索引**：`docs/README.md`（文档、素材、比赛材料、宣传资料的总入口）
- 任务板与优先级：`docs/ai/TASKS.md`
- 单个任务的完整规格（文件、验收、验证命令）：`docs/ai/tasks/T*.md`
- 想改规则/阈值/存储结构：先加一条 ADR 到 `docs/ai/DECISIONS.md`，再改代码

## 9. 常见坑

- **SW 只在生产注册**：`npm run dev` 下没有 Service Worker，别用 dev 验离线。
- **Playwright 选择器用 role**：`getByRole('button', { name: /^A/ })` 这类；文字包含匹配容易撞“知识点名含标题”。
- **应用测试不是 jest**：用 `node --test` + jsdom，组件挂载用 `tests/challenge/support/react.mjs` 的 `mount()`。
- **sessionStorage 在测试里**：`tests/challenge/support/dom.mjs` 已挂到 globalThis；新测试文件记得 `sessionStorage.clear()`。
- **报告/首页文案里的数字**写死会过期（如“5 章 · 40 个知识点”），加内容后搜一遍文案与测试。
- **PWA 缓存命中**用 `ignoreVary`，不同上下文请求头不同；改 SW 后用 `check-offline.mjs` 复验，别只看首页。

---

<!-- PIRTEN-CODEX-RULES:START -->
# 高通过率与多 Agent 避坑规则 + 78~80 轮自动交接规则（Codex CLI / AGENTS.md）

用 Codex CLI 在 free.pirten.com 开发时，从分工到测试都遵守以下 6 条规则。长任务接近 78~80 轮时，自动写好 `HANDOFF.md` 并提醒用户开新会话。

## 高通过率与多 Agent 避坑硬规则（6 条）

1. **在同一会话里完成开发和验证**。每个独立会话都要完成真实的端到端编程任务，从改代码到跑测试。至少 2 轮用户对话，助手回复和工具调用合计至少 15 轮。单轮问答、只查一行或不用工具的短活并入主会话，不要单独开会话或刻意凑轮数。
2. **多 Agent 不重复派发**。并行时，每个会话负责独立的模块或子任务，范围互不重叠。不要把同一道题或完全相同的提示词发到多个会话反复跑。重复任务不计入通过奖励。
3. **不压缩上下文，不中途换模型**。关闭客户端的自动压缩，也不要手动压缩（`/compact`）。同一会话不要切到非本站模型继续开发。
4. **用官方编程客户端接入**。选用 Codex CLI、Claude Code、OpenCode 或 Cline。支持 Responses 的客户端请用 `/v1/responses`。新版 Codex 用户请在 `~/.codex/config.toml` 顶层设置 `approvals_reviewer = "user"`，改由用户审批，停用本站未开放的自动审批模型 `codex-auto-review`。
5. **保护密钥、凭据和私有代码**。提示词、命令行输出、日志、单元测试和交接文件中严禁出现真实 API Key、Token、PEM 私钥、个人敏感信息、公司私仓代码或公司和客户的保密资料。建议用 [隔离启动脚本](https://free.pirten.com/isolation)，只开放当前项目目录。
6. **提前交接，别误点撤回**。接近 78~80 轮或上下文接近 180K~200K tokens 时，按下方流程写好 `HANDOFF.md`，提醒用户开新会话，避开 100 次调用上限。在「我的质量」页，撤回标有「不重复计奖」的合格会话不影响通过率。撤回其他已通过或待定的会话会记为未通过，拉低通过率。

## 78~80 轮自动交接硬规则

为避免触发单会话 100 次调用上限或 250K 输入上下文上限（本站不启用上下文压缩），请在长任务中严格执行以下交接流程：

1. **主动计数与预警**：
   - 在连续开发与工具调用过程中，持续关注当前会话累计工具/助手轮次与上下文体积。
   - 正常阶段专注于端到端代码修改、命令验证与排查，无需提前打断任务。

2. **触发交接时机（满足任一条件即执行）**：
   - 当前会话助手/工具轮次达到 **78~80 轮**；
   - 或自估当前上下文输入已接近 **180K~200K tokens**（长日志、大文件较多时提前触发）。

3. **交接动作（写入 `HANDOFF.md` 后停下）**：
   - 立刻将当前进行中的最小改动收尾到可编译/可定位状态，不要在临近上限时开启新的大重构。
   - 在项目根目录创建或覆盖写入 `HANDOFF.md`，必须包含以下 5 节：
     1. **当前总目标与验收标准**（一句话说明最终要做成什么、怎么算通过）
     2. **已完成改动清单**（精确列出改过的文件路径、关键函数/符号与改动要点）
     3. **已运行验证与真实结果**（命令、通过项、当前仍存在的失败点与原样报错摘要）
     4. **未完成事项与下一步第一条指令**（按顺序写明新会话接手后立刻要做的 1~3 步）
     5. **关键约束与已排雷结论**（明确不能碰的边界、已经试过但行不通的方案）
   - 写完 `HANDOFF.md` 后，在回复中明确提醒用户：
     > 「当前会话已接近 80 轮安全交接点，我已把完整进度、文件清单与下一步指令写入 `HANDOFF.md`。请新开一个会话，首句直接发送：`阅读 HANDOFF.md 继续执行`，即可无缝续接。」

4. **新会话接手规则**：
   - 当用户要求阅读 `HANDOFF.md` 继续时，先完整读取 `HANDOFF.md` 与其中提到的关键文件，再从「下一步第一条指令」继续推进，不要重复做已完成的改动。
   - 全部任务验收完成后，可按需更新或清理 `HANDOFF.md`。
<!-- PIRTEN-CODEX-RULES:END -->
