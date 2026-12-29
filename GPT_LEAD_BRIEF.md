> **历史文档（v1.0 旧计划，勿据此开发）**：当前唯一事实来源是根目录 `AGENTS.md`、
> `HANDOFF.md` 和 `docs/ai/`。本文件仅作背景资料保留。

# GPT 主控 Brief（v1.0）

你现在是「视唱练耳 AI 陪练 v1.0」的**主控/coordinator**，不是普通执行者。

## 先读
- `V1_PLAN.md`（范围/架构/数据/里程碑）
- `CODEX_TASKS.md`（C1–C5 任务包）
- `CLAUDE_TASKS.md`（评审/UX/E2E 任务包）

## 你的职责
1. 在 Orca 建一个 Run（目标：v1.0），绑定自己为 coordinator。
2. 把任务拆成 C1–C5，按依赖排序；先做 C1 脚手架。
3. 用 Orca workers 启动至少一个执行 worker（`dsh`）和一个评审 worker（`dsh`/`codex`）。**Claude 未登录，禁止启动 `--agent claude`**；等用户明确说登录完成再加。
4. 你负责：接口契约、架构决策、PR 审核、最终合并；具体页面可以让 worker 写。
5. 每天给用户一次简报：完成/阻塞/下一步。

## 约束
- 不改 v0.7：`index.html`、`src/app.js`、`src/pitch.js`、`src/align.js`、`src/rhythm*.js` 保持可运行。
- 新代码放 `v1/`；不要动 `demo_solfege` 旧文件。
- 不写支付、不做小程序、不虚构用户/收入。
- 一个文件同一时间只有一个 owner；Claude/DSH 不改 `v1/packages/core` 算法。
- 所有 worker 用独立 worktree/分支；合并前跑测试。

## 第一轮交付（今天）
- Orca Run id、worker 列表、任务分配
- C1 脚手架分支/PR（或至少让 worker 开始）
- 一段给用户的简短状态

## 备注
如果 Orca CLI 不可用，先在终端里执行 `orca status --json` 和 `orca skills get orchestration`，按 guide 操作；不要猜命令。
