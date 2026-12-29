> **历史文档（v1.0 旧计划，勿据此开发）**：当前唯一事实来源是根目录 `AGENTS.md`、
> `HANDOFF.md` 和 `docs/ai/`。本文件仅作背景资料保留。

# Codex 任务书（v1.0）

> 前置：读完 `V1_PLAN.md`；只在指定 worktree/分支工作；不改 `packages/core` 算法；不改 RLS 不评审。

## C1 脚手架（分支 `feat/scaffold`）
- 在 `v1/` 建立 npm 工作区，使用 Vite、React、TypeScript、Tailwind 和 React Router。
- 目录：`apps/web`、`packages/core`、`packages/ui`、`supabase`、`tests`。
- 复制 v0.7 设计 token（配色、字号、圆角）到 Tailwind theme。
- 在 `v1/` 运行 `npm ci`，以 `npm run dev` 启动首页，检查“练习/闯关/班级/我的”四个入口。`npm run build` 须通过类型检查并生成生产包。

## C2 账号与数据（分支 `feat/auth-data`）
- Supabase schema + RLS + seed：profiles/songs/levels/attempts/classes/class_members/assignments。
- 登录/登出/角色守卫；学生只能看自己，教师只能看自己班级。
- `DataProvider` 接口 + Supabase 实现 + Local 实现（IndexedDB）。
- 验收：两个角色登录；越权查询被 RLS 拒绝；本地模式可跑。

## C3 闯关 UI（分支 `feat/challenge-ui`）
- 关卡地图（20 关，章节分组）、三星、解锁、结算页。
- 只消费 `levels` 和 `attempts`，不写评分规则；评分调用 `packages/core`。
- 验收：20 关可点、未解锁不可进、结算写 attempt。

## C4 教师端（分支 `feat/teacher`）
- 建班/加入码/班级列表/布置作业/班级报告。
- 只读聚合查询；不改 schema。
- 验收：教师建班 → 学生加入 → 布置 → 看到提交。

## C5 测试（分支 `feat/tests`）
- 组件测试 + Playwright E2E：登录、练习、闯关、教师端。
- 截图输出 `tests/screenshots/`。
- 验收：CI 全绿；0 console error。

## 交付格式
每个 PR：改了什么、怎么测、截图、风险；不要顺手改无关文件。
