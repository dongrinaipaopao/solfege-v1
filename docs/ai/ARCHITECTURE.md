# 架构与数据模型

> 读者：接手写代码的 AI。看完应能回答“改某功能该动哪些文件、数据从哪来、会不会破坏不变量”。

## 1. 运行时形态

```text
静态站点（vite build）
  └─ SPA：React 19 + React Router 7 + Tailwind 4
       ├─ /                     TheoryHome（知识点树，无登录）
       ├─ /theory               TheoryHome
       ├─ /theory/:levelId      TheoryPage（概念→答题→结算）
       ├─ /theory/room          琴行经营
       ├─ /theory/room/listen   听辨小课（三轮）
       ├─ /theory/room/ferry    配乐委托《末班渡轮》
       ├─ /ear                  视唱练耳
       ├─ /theory/review        错题本
       ├─ /theory/report        学习报告
       ├─ /theory/import        CSV 导入
       ├─ /theory/mock          模拟卷
       └─ 旧版会话路由（/login、/challenge、/practice、/classes、/profile）
数据：localStorage（进度/导入题/模考成绩）+ sessionStorage（内置关卡草稿、模考草稿）
离线：Service Worker 缓存壳与静态资源（仅生产构建注册）
```

没有后端调用；`src/data`、`src/auth`、`src/challenge` 是上一代视唱练耳的本地/Supabase 抽象，乐理路线不依赖。

## 2. 模块依赖（theory）

```text
types.ts            纯类型：TheoryLevel / TheoryQuestion / TheoryConcept / TheoryAttempt / Stars
levels.ts           内置 40 关；依赖 customLevels 做 allLevels()，导出 nextLevel()
chapters.ts         章节定义 + chapterFor() + groupByChapter()（依赖 types）
customLevels.ts     导入关卡读写（localStorage）
scoring.ts          星级/练习点/连击/排除选项（纯函数）
storage.ts          区分无存档、不可读与损坏。写前比对快照，按当天课表结算
studio.ts           订单、特别课、手记、学员来信和布置
ledger.ts           从当天结算和已交付课单汇总小票。ledgerCard.ts 按需生成纪念卡
room.ts             进度模型、升级、团员、结算入账（纯函数）
review.ts           错题、回顾日程 + 掌握度（依赖 levels/allLevels）
report.ts           学习报告聚合（依赖 review、room）
mock.ts             抽题/判分/上次成绩/草稿（依赖 levels）
import.ts           CSV 解析与校验，importPlan.ts 比对关卡冲突与可用新编号
backup.ts           学习备份、可用记录与原始副本
levelDraft.ts       一份内置关卡作答，包含选项顺序、护盾与提示
../listen/          示范数据、音画时间轴、播放控制与盲听
../ferry/           独立配乐与换题，离开时结束本轮
App.tsx             路由与旧版会话壳
```

页面层：`TheoryHome / TheoryPage / TheoryRoom / TheoryReview / TheoryReport / TheoryImport / TheoryMock`
（只做展示与交互，业务规则放上面的纯函数模块，便于测试）。

## 3. 数据模型

```ts
TheoryQuestion { id, prompt, options[4], answer:index, explanation, image? }
TheoryConcept  { definition, points[], example, image?, pitfalls[] }
TheoryLevel    { id, chapter, index, title, knowledgePoint, concept, questions[] }
TheoryAttempt  { levelId, correct, total, maxCombo, stars, points, finishedAt, answers[{questionId, correct}], kind? }
```

约定：

- 内置关卡 id：`theory-<topic>-<序号>`；导入关卡 id：`custom-<CSV 里的 level_id>`
- `knowledgePoint` 以 `A-01`…`E-08` 编号；章节归属先看编号前缀，其次 `chapter` 名，否则「我的题库」
- 每题必须 4 个选项、`answer` 为下标、`explanation` 非空；题面需要看谱时给 `image`（`public/theory/*.svg`）
- `index` 是章内序号；排序规则：内置按 index，导入关卡排在内置之后

## 4. 持久化 schema

| 键 | 介质 | 结构 | 读取方 |
|---|---|---|---|
| `solfege.theory.v1` | localStorage | `TheoryProgress`：`{points, upgrades, bestStars, attempts≤50, archive?, members, studio?, importedBalances?}` | `storage.loadProgress` |
| `solfege.theory.custom.v1` | localStorage | `TheoryLevel[]` | `customLevels.loadCustomLevels` |
| `solfege.theory.mock.v1` | localStorage | `{correct,total,topics,wrong}`（最近一次） | `mock.lastMockScore` |
| `solfege.theory.mock.draft.v1` | sessionStorage | `{paper:[{levelId,question:{id}}],answers,index,orders?}` | `mock.loadMockDraft` |
| `solfege.theory.level.draft.v1` | sessionStorage | `{version,levelId,answers,index,orders?,shieldUsed?,hints?}` | `levelDraft`（ADR-016、038） |
| `solfege.demo.identity.v1` | localStorage | 演示身份；不属于学习数据，清空学习数据不会删除（ADR-015） | `localAuth` |

校验策略：读取一律当作不可信输入。进度逐字段过滤（星数枚举、点数非负、attempts 截断 50）；
模考草稿要求题数等于 `MOCK_TOTAL`、题号能在题库中找到、选项下标合法，题面按当前题库重建。预览与试听不清除其他关卡的草稿，确认换关后才清除旧稿。

兼容性：只做“读时容错 + 未知字段忽略”，没有版本号迁移；**若改结构，先加 ADR，再考虑迁移函数**。

## 5. 关键推导

- **掌握度** `masteryFor(progress, levelId)`：遍历该关所有 attempt 的 answers，累计 answered/correct → percent
- **已掌握**：`percent >= MASTERED_PERCENT(90)` 且 answered > 0；首页、章节、报告、建议共用
- **错题本** `wrongEntries`：按（关+题）取最后一次结果，最后为错才收录；答对即移出。`reviewPlan` 从历史明细推导到期和待订正列表。订正后按实际成功日期依次间隔 1、2、4 天安排。
- **今日一练**：已练里最弱（<90）→ 没有则第一个未练 → 都练过则第一关
- **报告建议**：同“今日一练”判定，空进度不给建议
- **模拟卷**：每个内置知识点抽 1 题（题池不足时补抽），共 `MOCK_TOTAL = min(40, THEORY_LEVELS.length × 2)`（当前 40）

## 6. 测试分层

| 层 | 位置 | 方式 | 用途 |
|---|---|---|---|
| 契约 | `v1/tests/integration` | node:test | 旧版 DataProvider/会话契约 |
| 数据 | `v1/tests/data` | node:test | provider 校验、排序等 |
| 闯关 | `v1/tests/challenge` | node:test + jsdom | 旧版闯关流程 |
| 应用 | `v1/tests/app` | tsc→.build + node:test + jsdom 挂载 | **乐理全部业务/页面** |
| E2E | `v1/e2e` | Playwright（390×844，dev server 5174） | 业务流 + axe 无障碍 |

页面测试挂载用 `tests/challenge/support/react.mjs` 的 `mount()`；`dom.mjs` 已把 window/document/sessionStorage 挂到 `globalThis`。

## 7. 构建与部署

- `npm run build`：`tsc --noEmit` + `vite build apps/web` → `v1/apps/web/dist`
- 静态托管根路径（`/`）；`manifest.start_url = /`，SW scope 为根
- 预览：`npx vite preview apps/web --port 5200`（离线检查脚本会自动起）
- 没有 CI 配置；合并门槛靠本地命令（见 `docs/ai/VERIFY.md`）

生产构建在 HTML 的 `offline-chunks` 中列出所有 JS、CSS 分包。`offline.ts` 负责首访提示和重试，`sw.js` 校验资源可用后再切换离线入口。首次联网没有完成准备时请保留网络。只读内置内容的[复核工具](../../v1/tools/content-review/README.md)和两种[独立试玩](../../v1/tools/ferry-preview/README.md)不在产品路由中。

报告页的学习记录备份包含 `kind/version/exportedAt/progress/customLevels/mock`，版本为 1。合并前下载本机副本。成功导入清除本标签页的关卡草稿，保留模考草稿。主动两步清空时删除两个草稿。用同一种摘要标记已合并的余额，普通 HTTP 无浏览器摘要接口时按需载入本地依赖。遇到内容损坏，保留相应原件，学习报告提供原始副本和可通过校验的部分。见 ADR-013、036、038、039。
