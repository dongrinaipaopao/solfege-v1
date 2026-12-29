> **历史文档（v1.0 旧计划，勿据此开发）**：当前唯一事实来源是根目录 `AGENTS.md`、
> `HANDOFF.md` 和 `docs/ai/`。本文只记录 C1 脚手架任务，已被后续实现取代。

# C1 任务：v1.0 前端脚手架（只做 C1）

先读仓库根目录的 `V1_PLAN.md` 和 `CODEX_TASKS.md`，只执行 C1，不要做 C2–C5。

## 目标
在仓库根目录新建 `v1/`，搭出可运行的 Web 前端脚手架：
- Vite + React + TypeScript + Tailwind + React Router
- 目录：
  - `v1/apps/web`
  - `v1/packages/core`（先放类型/空实现，不迁算法）
  - `v1/packages/ui`
  - `v1/tests`
- 页面壳：练习 / 闯关 / 班级 / 我的 四个路由，移动端优先。
- 设计 token 从 `src/template.html` 提取：深蓝底、蓝色主色、圆角、字号；不要重做视觉方向。
- 首页显示“v1.0 脚手架”和四个入口即可，不接真实数据。

## 约束
- 不改 `index.html`、`src/app.js`、`src/rhythm*.js`、`src/pitch.js`、`src/align.js`；v0.7 保持可运行。
- 不写 Supabase/账号/教师端逻辑（C2/C4 才做）。
- 不引入支付、地图、图表等无关依赖。
- 使用 `v1/` 自己的 `package.json`；可以用 npm/pnpm，锁文件一起提交。
- 所有中文文案用简体中文。

## 验收
1. 在 `v1/` 下安装依赖并成功 build；
2. 四个路由可点，移动端 390px 宽不横向溢出；
3. 提交一个 git commit；
4. 汇报：改了哪些文件、安装/构建命令、build 结果、遗留问题。

## 交付格式
PR/分支说明 + 命令输出 + 截图（如能）。
不要顺手改无关文件。
