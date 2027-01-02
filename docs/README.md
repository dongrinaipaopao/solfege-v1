# 资料总览（全仓库唯一索引）

> 2027-01-02 更新。本轮增加[听鼓接力](screens/README.md#听鼓接力)、模考分章复盘、错题再练与换题、撤销换卷和离线练习包检查。见[更新日志](../CHANGELOG.md)、[双端画册](screens/README.md)和[项目快照](ai/STATUS.md)。
> 规则：新资料先在这里登记，再写正文；所有产品数字以代码和实测命令为准，不抄旧文档。

---

## 0. 先看哪一页

| 你是 | 按这个顺序读 |
|---|---|
| 第一次接触产品 | [下载与入门](../README.md) → [双端画册](screens/README.md) → 本页 §1 → [`v1/docs/competition/one-pager.md`](../v1/docs/competition/one-pager.md) → [`demo-script.md`](../v1/docs/competition/demo-script.md) |
| 接手代码的 AI / 工程师 | [`AGENTS.md`](../AGENTS.md) → [`HANDOFF.md`](../HANDOFF.md) → [`docs/ai/STATUS.md`](ai/STATUS.md) → [`ARCHITECTURE.md`](ai/ARCHITECTURE.md) |
| 主控 / 排期 | [`docs/ai/TASKS.md`](ai/TASKS.md) → [`v1/docs/ai/SPRINT-19D.md`](../v1/docs/ai/SPRINT-19D.md) → [`DECISIONS.md`](ai/DECISIONS.md) |
| 做抖音 / 市场 | 本页 §5 → [`docs/marketing/douyin-plan.md`](marketing/douyin-plan.md)（先看 §4 的题库审核风险） |
| 找截图 / 视频 / 谱例 | 本页 §6 素材地图 |

---

## 1. 一页现状

| 维度 | 现状 |
|---|---|
| 产品 | 面向中国音乐艺考生的「小三门」陪练：乐理闯关为主线，视唱练耳复用 v0.7 能力经 iframe 挂载（ADR-012） |
| 形态 | 纯前端 PWA，无后端、无登录依赖；进度存本机，断网可演示 |
| 内容 | 5 章 / 40 个知识点 / 200 题（每关 5 题）/ 40 题模拟卷 / 12 张乐理谱例 |
| 端 | 电脑 1366 宽、手机 390 宽，内置题库相同。进度按浏览器和访问地址分别保存，可导出并导入 JSON 合并 |
| 测试 | 403 项单测/集成（23 + 94 + 91 + 195）+ 192 项 Playwright，生产构建和离线检查通过 |
| 代码 | `v1/`（Vite + React 19 + TS + Tailwind 4）；根目录 `index.html` / `src/` 是 v0.7 旧版，只读保留 |
| 版本管理 | [GitHub 主分支](https://github.com/dongrinaipaopao/solfege-v1) · [本地版本下载](https://github.com/dongrinaipaopao/solfege-v1/releases/tag/preview-2027-01-01) · 网站部署另行处理 |
| 商业化 | 未开始；试玩免费，无支付入口 |
| 真实试用数据 | **零**。比赛/宣传材料里的数字均为占位或示例 |

产品名目前有两个口径：对外的「小三门陪练（暂定）」和对内的「乐理闯关」。对外材料统一用前者，代码与仓库名保持现状。

---

## 2. 资料地图

### 2.1 权威文档（改规则先改这里）

| 文件 | 内容 | 什么时候更新 |
|---|---|---|
| [`AGENTS.md`](../AGENTS.md) | AI 唯一入口：产品定义、规则、代码地图、验收门槛 | 流程或门槛变化 |
| [`HANDOFF.md`](../HANDOFF.md) | 交接单：现状、边界、风险、升级路径 | 换主控时；正文是 2026-12-12 快照，任务状态以 `TASKS.md` 为准 |
| [`docs/ai/STATUS.md`](ai/STATUS.md) | 状态快照：交付、测试明细、已知问题 | 每次合并 |
| [`docs/ai/TASKS.md`](ai/TASKS.md) | 产品任务板：T1–T10 / E / R / U1 | 任务状态变化 |
| [`docs/ai/DECISIONS.md`](ai/DECISIONS.md) | ADR-001 ~ ADR-023：评分、存储、范围、体验决策 | 改规则/阈值/存储前 |
| [`docs/ai/ARCHITECTURE.md`](ai/ARCHITECTURE.md) | 运行时、模块依赖、数据模型、存储 schema | 改结构或模块 |
| [`docs/ai/CONVENTIONS.md`](ai/CONVENTIONS.md) | 代码风格、文案、内容规范、文件 owner | 协作方式变化 |
| [`docs/ai/VERIFY.md`](ai/VERIFY.md) | 验证手册：门槛命令、离线检查、数字自检 | 命令或测试数变化 |

### 2.2 排期与任务规格

| 文件 | 内容 | 状态 |
|---|---|---|
| [`docs/ai/tasks/`](ai/tasks/) | 单个任务的完整规格（T1–T6：文件、验收、验证命令） | T1/T4 已完成；T5/T2 待验收；T6/T3 冻结 |
| [`v1/docs/ai/SPRINT-19D.md`](../v1/docs/ai/SPRINT-19D.md) | 2026-12-12 → 12-31 的 19 天冲刺计划 | 历史排期，当前顺位以任务板为准 |
| [`v1/docs/ai/TASKS.md`](../v1/docs/ai/TASKS.md) | 编排任务索引（C / M / T 系列，run id、执行 agent） | 历史编排记录，全部未启动 worker |
| [`v1/docs/ai/QUALITY.md`](../v1/docs/ai/QUALITY.md) | 质量分级 R0–R3、执行者/复核人分离原则 | 原则有效；数字是 12-12 口径 |
| [`v1/docs/ai/FEATURE-PARITY.md`](../v1/docs/ai/FEATURE-PARITY.md) | v0.7 → v1.0 功能对等表 | 防止旧能力漏做；部署端口等细节已旧 |

### 2.3 比赛材料

目录：[`v1/docs/competition/`](../v1/docs/competition/)

| 文件 | 用途 | 状态 |
|---|---|---|
| `README.md` | 参赛包索引、演示环境、素材清单 | 可用；截止 2026-12-31，等比赛通知 |
| `one-pager.md` | 报名表 / 项目简介一页纸 | 可用；已按 ADR-012 修正「边界」口径 |
| `bp-outline.md` | 商业计划书 10 页大纲 | 可用；市场数据标「待核」 |
| `demo-script.md` | 3 分钟演示视频脚本 + 分镜 | 可用 |
| `qa.md` | 路演答辩 10 问 + 追问备用 | 可用 |
| `teacher-review.md` | 教师逐题复核清单（150 题） | 待教师签字 |
| `user-test-plan.md` | 10–20 人试用流程、问卷、分析口径 | 未启动 |
| `pre-post-quiz.md` | A/B 平行前测后测卷（含答案） | 可用；与题库有重题，见审核报告 |
| `pilot-template.csv` | 试用数据登记表 | 空模板 |
| `screenshots/` | 比赛用截图副本（9 张） | 已有 |
| `rhythm-demo.mp4` | 节奏跟打录屏（约 9 秒） | 已有 |

### 2.4 评审与验收记录

| 文件 | 内容 |
|---|---|
| [`v1/docs/reviews/theory-bank-audit.md`](../v1/docs/reviews/theory-bank-audit.md) | **题库初审（2026-12-14）**：13 项优先修订 + 25 条建议 + 谱例/试用风险 |
| [`p1-offline-e2e.md`](../v1/docs/reviews/p1-offline-e2e.md) | 离线 E2E 验收 |
| [`p3-viewport.md`](../v1/docs/reviews/p3-viewport.md) | 双端视口验收 |
| [`c1-c3-baseline.md`](../v1/docs/reviews/c1-c3-baseline.md) | v1.0 早期基线（旧账号体系） |
| [`auth-data-implementation.md`](../v1/docs/reviews/auth-data-implementation.md) · [`challenge-implementation.md`](../v1/docs/reviews/challenge-implementation.md) | 旧版账号/闯关实现评审 |

### 2.5 代码内说明（改对应模块前读）

| 文件 | 内容 |
|---|---|
| [`v1/docs/api.md`](../v1/docs/api.md) · [`v1/docs/integration.md`](../v1/docs/integration.md) | C2/C3 接口契约与集成记录（旧账号体系，乐理主线不依赖） |
| [`v1/apps/web/src/auth/INTEGRATION.md`](../v1/apps/web/src/auth/INTEGRATION.md) | Supabase / 本地演示身份接入 |
| [`v1/apps/web/src/challenge/README.md`](../v1/apps/web/src/challenge/README.md) | 旧版闯关模块 |
| [`v1/apps/web/src/data/README.md`](../v1/apps/web/src/data/README.md) | DataProvider 抽象 |
| [`v1/tests/challenge/README.md`](../v1/tests/challenge/README.md) · [`v1/tests/data/VERIFICATION.md`](../v1/tests/data/VERIFICATION.md) | 测试支撑与数据校验 |
| [教研组离线校对稿](../v1/tools/content-review/README.md) | 40 组声音对照、40 张概念卡与 200 题。可写批注、保存进度和汇总多份意见。含答案，单独使用 |
| [海边琴房与小汐来信单文件试玩](../v1/tools/ferry-preview/README.md) | 两份离线 HTML 及手机与电脑画册的生成、存档隔离、全关检查。[来信](../v1/tests/screenshots/ferry-letter-390.png) · [换题](../v1/tests/screenshots/ferry-transfer-390.png) |
| [`v1/tools/theory-scores/README.md`](../v1/tools/theory-scores/README.md) | MuseScore 谱面流水线（仅改谱时用） |
| [`v1/supabase/README.md`](../v1/supabase/README.md) | 旧版云端 schema（当前未启用） |

### 2.6 历史资料（勿据此开发）

| 文件 | 说明 |
|---|---|
| `V1_PLAN.md` | v1.0 旧计划（账号/教师端/Supabase 方向），已被 ADR-012 改写 |
| `CODEX_TASKS.md` / `CLAUDE_TASKS.md` / `GPT_LEAD_BRIEF.md` | 旧的三方分工任务书 |
| `CODEX_C1_SPEC.md` | 旧 C1 脚手架规格（未跟踪） |
| [`v1/docs/ai/tasks/C6-ear-training.md`](../v1/docs/ai/tasks/C6-ear-training.md) | 视唱练耳算法迁移，已作废（ADR-012） |

这些文件不删除，保留追溯；读到时先看文首「历史文档」标头。

### 2.7 打包与分发

| 路径 | 说明 |
|---|---|
| [打包手册](../v1/packaging/README.md) · [使用说明](../v1/packaging/local/使用说明.md) | 两类压缩包的生成和校验方法、电脑与手机启动步骤 |
| [`v1/packaging/local/`](../v1/packaging/local/) | 软件包的启动脚本、`serve.py`（含 `--lan` 手机模式）、`serve.mjs`、`qr.py` 和使用说明 |
| [`v1/packaging/build-software-zip.sh`](../v1/packaging/build-software-zip.sh) | 一条命令出包：构建 → 组装 `app/` → 生成 `校验.sha256` → 打 zip → 解压复验 |
| [`v1/packaging/build-materials-zip.py`](../v1/packaging/build-materials-zip.py) | 生成资料包、打包说明、文件清单和校验文件，复验 ZIP 内容 |
| `release/乐理闯关-软件-<日期>.zip` | 解压后在电脑上运行启动脚本。手机连同一 Wi-Fi，扫码或输入手机地址 |
| `release/乐理闯关-资料包-<日期>.zip` | 源码、文档、比赛材料、截图录屏、生产构建和打包脚本。解压后先看根目录的《打包说明.md》 |

同网段手机走 `http://<局域网IP>:4173/`，不是安全上下文，**Service Worker 不注册、手机端不能离线**；
要离线或发给别人用，把 `app/` 部署到 HTTPS 静态托管。说明见包内 `使用说明.md` §2。

---

## 3. 数字口径（以代码与实测为准）

| 指标 | 值 | 来源 |
|---|---|---|
| 章节 | 5（A 记谱 / B 节奏 / C 音程 / D 和弦 / E 调式） | `theory/chapters.ts` |
| 知识点 / 关卡 | 40（每章 8） | `THEORY_LEVELS.length` |
| 题量 | 200（每关 5） | `levels.ts` |
| 模拟卷 | 40 题，每个知识点抽 1 题，`MOCK_TOTAL = min(40, 关卡×2)` | `mock.ts` |
| 掌握度阈值 | ≥90% 记为已掌握 | `MASTERED_PERCENT` |
| 星级 | 100%→3 星，≥80%→2，≥60%→1 | `scoring.ts` |
| 谱例 | 12 张 SVG | `public/theory/` |
| 声音示范 | 40 组 A / B，共 80 段短示范，不另算题量 | [离线试玩](../v1/tools/ferry-preview/README.md) |
| 单测/集成 | 403（契约 23 + 数据 94 + 闯关 91 + 应用 195） | `npm test`，2027-01-02 复跑通过 |
| E2E | 192（业务 12、模考复盘 5、查找 3、琴房 10、换课 2、答疑 4、小票 2、配乐 4、来信 3、听辨 5、琴键 3、排练 4、听鼓接力 4、回顾 4、练习单 2、掌握度 3、导入 3、谱例 7、修订 5、续答 2、结算 2、备份 5、视唱练耳 10、输入 10、输出 8、播放 8、浮光 2、双端 8、无障碍 8、窄屏 20、离线与手机模式 23、视唱地图 1） | `npm run test:e2e`，2027-01-02 复跑通过 |
| 首屏 JS | 133.63 kB gzip（含预加载，2027-01-02，checkEntry） | `npm run build` |
| 本地存储键 | `solfege.theory.v1` / `.custom.v1` / `.mock.v1` / `.mock.draft.v1` / `.level.draft.v1`；演示身份 `.demo.identity.v1` | `ARCHITECTURE.md` §4 |

> 数字变了，按 [`VERIFY.md`](ai/VERIFY.md) 的「数字自检」一次改全：`README.md`、本页、`STATUS.md`、`TASKS.md`、比赛材料。

---

## 4. 现在最该知道的五件事

1. **题库完成两轮内部修订，仍待教师签核。**
   见[题库审计](../v1/docs/reviews/theory-bank-audit.md)的 12 月 17 日和 24 日记录。不要宣称已经专业认证或有提分效果。
2. **U1 海洋主题已确认双端视觉效果并通过自动化验证。**
   两份压缩包都含已确认的主题和素材。双端预览见本页第 6 节，分支和提交记录见[任务板](ai/TASKS.md)。
3. **宣传链路还没闭环。**
   国内访问/备案未定、抖音内能否打开未实测、没有统计，无法算「看了视频 → 打开 → 完成第一关」。方案见 `marketing/douyin-plan.md` §0。
4. **没有真实试用数据。**
   BP、Q&A、演示脚本里的数字是模板或示例；对外只能说「计划试用」，不能说已有效果数据。
5. **v1.0 范围与外宣口径要对齐。**
   乐理是本期主线；视唱练耳是「已有能力复用」，原生开发在 v1.1；教师端、支付、小程序不做。

---

## 5. 宣传资料

- [`docs/marketing/douyin-plan.md`](marketing/douyin-plan.md)：抖音账号定位、4 类内容、发布节奏、投放、合规红线、待拍板事项、素材清单。
- 产品卖点与边界：[`one-pager.md`](../v1/docs/competition/one-pager.md)。
- 3 分钟长视频结构：[`demo-script.md`](../v1/docs/competition/demo-script.md)（可裁成 15–30 秒）。
- 对外绝对不能说：保过/提分承诺、极限词、「10 万考生在用」、未授权真题、真实学生信息。

---

## 6. 素材地图

| 类别 | 位置 | 说明 |
|---|---|---|
| 海洋主题双端预览 | [手机首页](../v1/docs/reviews/sea-ui/home-390.png) · [手机答题](../v1/docs/reviews/sea-ui/quiz-390.png) · [电脑首页](../v1/docs/reviews/sea-ui/home-1366.png) · [电脑答题](../v1/docs/reviews/sea-ui/quiz-1366.png) | 2026-12-14 生产包，Chromium 模拟 390×844 和 1366×768 |
| 历史双端截图 | [`v1/tests/screenshots/`](../v1/tests/screenshots/) | 60 个文件；重点 `home-1366/390`、`quiz-1366`、`mock-1366`、`report-1366`、`rhythm-*`、`pelagia-*` |
| 比赛用截图 | [`v1/docs/competition/screenshots/`](../v1/docs/competition/screenshots/) | 9 张副本 |
| 产品画面 | [本版双端画册](screens/README.md) · [演示录制脚本](../v1/scripts/record-demo.mjs) | 视频在本地生成。在 `v1/` 运行 `node scripts/record-demo.mjs` |
| 节奏录屏 | [`v1/docs/competition/rhythm-demo.mp4`](../v1/docs/competition/rhythm-demo.mp4) | 约 9 秒，含鼓声 |
| 乐理谱例 | [`v1/apps/web/public/theory/`](../v1/apps/web/public/theory/) | 12 张 SVG，随 PWA 预缓存 |
| 海洋主题素材 | [`v1/apps/web/public/ocean/`](../v1/apps/web/public/ocean/) | 3 个 WebP 文件，已随 U1 提交 |
| v0.7 旧版截图 | 根目录 `preview-*.png` | 13 个文件（含 1 个 gif），对应根 README 的旧版章节；未纳入 git |
| v0.7 旧版源码 | 根目录 `index.html` + `src/` + `vendor/` | 只读保留，经 `public/legacy/` 挂 `/ear`、`/practice` |

---

## 7. 文档体检记录（2026-12-14）

### 已修正

| 问题 | 处理 |
|---|---|
| 资料分散在根目录、`docs/`、`v1/docs/`，没有统一入口 | 新增本页；AGENTS / README 增加索引链接；新增抖音方案 |
| `docs/ai/TASKS.md` 指向编排任务板的相对链接少一层（`../v1`） | 改为 `../../v1/docs/ai/TASKS.md` |
| 多份文档把比赛材料写成 `docs/competition/`（实际在 `v1/docs/`） | 统一改为 `v1/docs/competition/` |
| `ARCHITECTURE.md` 仍写 20 关、编号到 E-04、模拟卷每关抽 2 题 | 改为 40 关、A-01…E-08、每知识点抽 1 题；补全存储键 |
| `CONVENTIONS.md` 示例文案「5 章 · 20 个知识点」 | 改为 40 |
| `one-pager.md` 写「不做视唱练耳」，与 ADR-012 冲突 | 改为「乐理主线，视唱练耳复用已有能力，原生开发放 v1.1」 |
| `QUALITY.md` 的 269 + 15 与现行门槛不符 | 加口径提示，指向 `VERIFY.md` |
| `HANDOFF.md` 是 12-12 快照，易被当成最新状态 | 文首加状态提示；修正比赛材料路径 |
| `CODEX_C1_SPEC.md` 无历史标记 | 加「历史文档」标头 |

### 已核对，未改正文

- `STATUS.md` 的包体 `135.69 kB` 是 12-13 基线；2026-12-14 含 U1 改动实测 136.53 kB，属正常浮动。离线缓存基线 22 项，含 U1 海洋素材时 26 项。

### 仍待确认

- `v1/docs/ai/FEATURE-PARITY.md` 提到「deploy 于 `:8446`」：当前没有部署地址，属旧记录。
- 根 README 的 v0.7 章节有个别测试数前后不一致（40/41 条）：不影响 v1，未改。
- 比赛截止日、评分表、提交清单：等官方通知，`competition/README.md` 已列为缺口。

---

## 8. 维护规则

1. 新增文档先在本页登记「文件 / 内容 / 状态」，再写正文；历史文档加文首标头。
2. 产品数字只认代码与实测：改内容后跑 `npm test`，动页面再跑 `npm run test:e2e`。
3. 文档里的相对链接必须能点开；提交前用 §9 的命令扫一遍。
4. 比赛/宣传材料与产品文档同步改，避免「对内 40 关、对外 20 关」。
5. 不删除历史资料；用标头 + 本页索引区分「现行 / 历史」。

## 9. 链接与数字自检

```bash
# 相对链接是否可打开（忽略 http）
python3 - <<'PY'
import os,re,glob
files=[f for f in glob.glob('**/*.md',recursive=True) if 'node_modules' not in f and not f.startswith('.git')]
for f in files:
    txt=open(f,encoding='utf-8').read()
    for m in re.finditer(r'\[[^\]]*\]\(([^)]+)\)',txt):
        link=m.group(1).split('#')[0].strip()
        if not link or link.startswith(('http','mailto:')): continue
        if not os.path.exists(os.path.normpath(os.path.join(os.path.dirname(f),link))):
            print(f"{f}:{txt[:m.start()].count(chr(10))+1} -> {link}")
PY

# 过期数字
rg -n -g '*.md' '20 ?个知识点|50 ?道题|20 ?题模拟|269 ?项|242 ?项' .
```
