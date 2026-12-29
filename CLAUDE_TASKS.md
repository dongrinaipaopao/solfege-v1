> **历史文档（v1.0 旧计划，勿据此开发）**：当前唯一事实来源是根目录 `AGENTS.md`、
> `HANDOFF.md` 和 `docs/ai/`。本文件仅作背景资料保留。

# Claude Code 任务书（v1.0）

> 角色：独立评审 + UX/可访问性 + E2E；不是第三个功能实现者。  
> 禁止改：`packages/core` 算法、`supabase/migrations`、支付/隐私配置。  
> 输出：review 报告 / issue / `tests/e2e-claude/*` / 小型样式 PR（≤200 行）。

## R0 基线审计（只读，Day 1）
- 读 `demo_solfege/` v0.7，输出：架构风险、可访问性、移动端、演示失败点。
- 产出 `docs/reviews/baseline.md`：按 P0/P1/P2 分级，每条给证据与建议。

## R1 UX/可访问性（M1）
- 审登录/练习页：对比度、触控目标 ≥44px、焦点态、键盘操作、错误提示。
- 产出 `docs/reviews/ux-m1.md`；可提 ≤200 行样式 PR，不改逻辑。

## R2 权限/隐私威胁模型（M1–M2）
- 审 Supabase RLS：学生/教师越权、班级加入码、报告读取、未成年人信息。
- 产出 `docs/reviews/rls-threat-model.md`；只提 SQL 建议，不改 migration。

## R3 闯关 E2E（M2）
- 在 `tests/e2e-claude/` 写 Playwright：20 关解锁、三星、错题、刷新后进度保留。
- 要求：0 console error；失败截图存 `tests/screenshots/`。

## R4 教师端评审（M3）
- 建班→加入→布置→提交→班级报告全链路；检查空态/大表格/移动端。
- 产出 review + E2E；越权用例必须覆盖。

## R5 发布评审（M4）
- Lighthouse（移动端）≥85；bundle 分析；首屏 <3s；隐私文案；演示模式。
- 产出 `docs/reviews/release.md`，给“可/不可发布”结论与阻断项。

## 交付格式
每个 review：范围、证据（截图/命令）、P0/P1/P2、建议、是否阻断合并。  
每个 PR：只改一个主题，附测试命令与截图。
