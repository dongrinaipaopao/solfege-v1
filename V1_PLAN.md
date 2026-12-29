> **历史文档（v1.0 旧计划，勿据此开发）**：当前唯一事实来源是根目录 `AGENTS.md`、
> `HANDOFF.md` 和 `docs/ai/`。本文件仅作背景资料保留。

# 视唱练耳 AI 陪练 · v1.0 规划（Web/PWA）

> 协作：GPT/Codex（主控/实现）+ DSH（接口/集成）+ Claude Code（独立评审/UX/E2E，**仅在用户完成 claude 登录后启用**）

> 前提：这里的“v1.0 模型”按**产品版本**理解，不是训练一个新的 AI 模型。  
> 如果你指的是“训练一个 AI 模型”，路线不同（数据标注、微调、评测），需要另开方案。  
> v1.0 不做支付、不做微信小程序；小程序放 v1.1。

---

## 1. 现状（v0.7）

- 纯前端单文件：`index.html`（约 556KB），`src/` 拆分，`build.mjs` 内联构建。
- 原生 HTML/CSS/JS，无 React/Vue；WebAudio + Canvas；YIN/CMNDF 音高检测；localStorage。
- 34 首曲目、12 张节奏谱面、135 项单测、64 项端到端。
- 没有 git 仓库；没有账号、后端、教师端；支付未开通。

## 2. v1.0 范围

### Must（必须做）

1. **账号体系**：学生/教师两种角色，登录、登出、个人资料。
2. **湖南本地题库**：100 首（公版/自录/授权），按考情分类、难度、调号、音域。
3. **闯关模式 v1**：20 关，三星评价、解锁、错题回练。
4. **报告上云**：练习记录、音准/完整度/时值、薄弱音，学生可查，教师可看。
5. **教师端**：建班级、加学生、布置作业/关卡、查看班级报告。
6. **移动端适配 + PWA**：手机浏览器可用，可添加到主屏。
7. **演示模式**：无登录/无网络也能走通“唱—判—报”，保住现场演示。

### Should（尽量做）

- 真人陪练预约（先做“提交需求 + 教师/助教联系”，不做支付）。
- 管理后台：题库导入、用户/班级查询。
- 数据看板：练习次数、完成率、平均分。

### Won't（v1.0 不做）

- 支付/订阅/结算（支付未开通，避免合规与退款问题）。
- 微信小程序（v1.1）。
- 实时音视频陪练（v1.2）。
- AI 生成曲目/自动作曲。

## 3. 技术架构

```
apps/web        Vite + React + TypeScript + Tailwind
packages/core   pitch / align / rhythm / theory（纯 TS，可单测）
packages/ui     设计系统（按钮、卡片、五线谱容器）
supabase/       migrations + seed + RLS
tests/          unit + e2e + a11y
docs/           接口/数据模型/部署
```

- **前端**：Vite + React + TS；路由 React Router；状态 Zustand（只放会话/播放状态）。
- **音频核心**：把 `pitch.js` / `align.js` / `rhythm.js` 迁移为 TS，保持算法与测试不变。
- **数据**：Supabase（Postgres + Auth + Storage + RLS）；`DataProvider` 抽象：
  - `SupabaseProvider`（线上）
  - `LocalProvider`（IndexedDB，演示/离线）
- **部署**：Cloudflare Pages（前端）+ Supabase（后端）；国内访问若不稳定，保留本地演示模式/视频。
- **不引入**：大模型推理、支付 SDK、复杂状态机库。

## 4. 数据模型（最小集）

| 表 | 关键字段 |
|---|---|
| `profiles` | id, role(student/teacher), name, school, grade |
| `songs` | id, title, category, difficulty, key, range, musicxml, license |
| `levels` | id, chapter, index, song_id, target_stars, config |
| `attempts` | id, user_id, song_id, mode, score, pitch_pct, completeness, rhythm_pct, cents, created_at |
| `classes` | id, teacher_id, name, join_code |
| `class_members` | class_id, student_id |
| `assignments` | id, class_id, song_id/level_id, due_at, created_by |
| `assignment_submissions` | assignment_id, student_id, attempt_id, status |
| `practice_requests` | id, student_id, note, status, created_at |

RLS：学生只能读写自己的 attempts/submissions；教师只能看自己班级；题库公开只读。

## 5. 分工（我 + Codex）

| 工作流 | 我（lead） | Codex |
|---|---|---|
| 仓库/架构 | 初始化 git、monorepo、CI、接口契约 | 按契约实现，不擅自改 schema |
| 音频/练习 | 迁移 pitch/align/rhythm，保证 135 项测试 | 不碰 DSP，只对接 UI |
| 闯关 | 关卡规则、评分、解锁逻辑 | 关卡地图/结算页/动画 |
| 账号/数据 | 代码评审、RLS 审核、集成 | Supabase schema/auth/RLS/seed |
| 教师端 | 验收、联调 | 班级/作业/报告页面 |
| 测试/部署 | E2E、性能、上线 | 单测、组件测试、截图 |

**原则**：Codex 不改 `packages/core` 的算法；我不在 Codex 的分支上直接改代码；所有跨模块改动先改契约。

## 5.1 加 Claude 后的三代理分工

| 工作 | 我（lead） | Codex | Claude Code |
|---|---|---|---|
| 架构/契约/CI | 制定并最终拍板 | 按契约实现 | 只读评审，提风险 |
| 核心算法（pitch/align/rhythm） | 迁移+保测试 | 不碰 | 不碰 |
| 账号/DB/RLS | 评审+集成 | 实现 schema/auth | 做威胁模型/越权审查（不改 SQL） |
| 练习/闯关 UI | 验收 | 实现页面/交互 | UX/可访问性评审 + E2E |
| 教师端 | 验收 | 实现 | 可用性评审 + 表格/权限测试 |
| 文案/演示 | 定稿 | 提供页面文案 | 打磨对外表述、答辩口径 |
| 测试/上线 | 最终门禁 | 单测/组件测试 | 独立 E2E/回归/Lighthouse |

### 三人协作规则（防冲突）

1. **一个文件同一时间只有一个 owner**：Codex 写 `feat/*`，Claude 只写 `review/*` 或 `tests/e2e-claude/*`，我写 `feat/core`。
2. **Claude 不改** `packages/core`、`supabase/migrations`、支付/隐私配置；发现问题写 review 报告或提 issue。
3. **Codex 不评审自己的 PR**；Claude 先审，我再终审合并。
4. **契约先行**：类型、SQL、API 文档先合并；三人都以此为准，避免各写一套。
5. **每个 PR ≤ 400 行**；超过先拆；必须带测试命令和截图。
6. **每日一次 10 分钟同步**：昨天/今天/阻塞；冲突我来裁。
7. **Claude 的价值是“挑错/体验/测试”，不是第三个实现者**；不要让它和 Codex 同时改同一页面。

## 6. 里程碑（4 周 + 1 周缓冲）

| 阶段 | 时间 | 交付 | 验收 |
|---|---|---|---|
| M0 基线 | Day 1–2 | git 仓库、monorepo、接口契约、Supabase 项目、设计稿 | `main` 可跑；CI 通过 |
| M1 账号+练习 | Week 1 | 登录、角色、练习页迁移、报告上云；Claude 审 UX/越权 | 学生能登录练完一首并看到云端报告；Claude 评审通过 |
| M2 题库+闯关 | Week 2 | 100 首 seed、20 关、三星/解锁/错题；Claude 写闯关 E2E | 20 关可通、E2E 全绿 |
| M3 教师端 | Week 3 | 班级、加入码、布置作业、班级报告；Claude 审权限/可用性 | 教师能建班、学生加入、看到提交；越权测试通过 |
| M4 陪练+上线 | Week 4 | 预约表单、后台、PWA、部署、E2E；Claude 发布评审 | 手机可装、Lighthouse ≥ 85、0 报错、Claude 签字 |
| Buffer | Week 5 | 真机内测 30–50 人、修 bug、录演示 | 内测反馈闭环 |

## 7. Git / Codex 协作协议

1. **先 `git init`**，把 v0.7 作为 baseline commit；`demo_solfege/` 冻结，不再直接改。
2. 新代码放 `solfege-v1/`；Codex 用独立 worktree：
   - `feat/auth-data`（Codex）
   - `feat/challenge-ui`（Codex）
   - `feat/teacher`（Codex）
   - `feat/core-migration`（我）
3. 分支从 `main` 切；PR 必须包含：改动说明、测试命令、截图/录屏、迁移文件。
4. 契约先行：`packages/core/src/types.ts`、`supabase/migrations/*.sql`、`docs/api.md` 先合并，再并行开发。
5. 每日一次 10 分钟同步：昨天/今天/阻塞；冲突由我合并，Codex 不 rebase 别人的分支。
6. 合并顺序：core → auth/data → practice → challenge → teacher → deploy。
7. 禁止：Codex 改支付/隐私/RLS 策略而不评审；禁止把密钥写进前端。

## 8. v1.0 验收标准

- 学生：注册/登录 → 选 100 首之一 → 跟唱/连唱 → 报告保存 → 闯关 20 关 → 历史记录。
- 教师：建班 → 学生用加入码进班 → 布置一首/一关 → 看班级报告。
- 演示：无网络/无登录时，本地演示模式可走通；P5 视频仍可兜底。
- 质量：单测 ≥ 135 项全过；E2E 覆盖登录/练习/闯关/教师端；手机 Chrome/Safari 各测 1 台。
- 合规：曲目有授权台账；未成年人信息最小化；支付仍未开通（不写“已收费”）。
- 性能：首屏 < 3s（4G），练习页交互 < 100ms。

## 9. 风险

| 风险 | 应对 |
|---|---|
| Supabase 国内访问慢/不稳定 | 本地演示模式；必要时换国内 VPS + Postgres |
| 100 首曲目版权 | 公版/自录/授权台账；不直接搬 commercial 教材 |
| iOS Safari 麦克风/音频限制 | 真机测试；必要时提示用 Chrome/Edge |
| 范围膨胀 | v1.0 冻结 Must；小程序/支付/实时陪练全部后置 |
| Codex 改坏核心算法 | core 目录 CODEOWNERS=我；PR 必须过 135 项测试 |
| 真实准确率被质疑 | 明确“工程测试≠真人准确率”；内测出报告 |

## 10. 需要你确认的 3 件事

1. **v1.0 先做 Web/PWA，还是直接做微信小程序？** 我建议 Web/PWA 先上线，小程序 v1.1。
2. **后端用 Supabase，还是国内 VPS？** 我建议 Supabase + 本地演示兜底；如果现场网络差，再换国内。
3. **100 首曲目来源？** 我建议公版 + 自录 + 授权，先 30 首上线、每周补 10 首，不一次性堆 100 首。

确认后我就 `git init`、建 M0 基线，把 Codex 的任务书写好，开始并行。
