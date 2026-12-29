# C1–C3 集成记录

**结论：C1 脚手架 + C2 账号/数据 + C3 闯关/结算已在 `gpt-lead` 合流，应用可从登录页走到闯关地图并把选关结果交到练习页。真实 Supabase、真实录唱与浏览器端 E2E 仍属 C4/C5 范围，未验证。**

## 1. 合入内容

| 来源 | 提交 | 内容 |
| --- | --- | --- |
| `fix/c2-auth-session` | `6553da0`（9 个提交） | RLS 撤权、数据库归属字段、会话绑定 provider、auth 事件订阅、离线演示入口、94 项测试 |
| `fix/c3-settlement` | `3413258` | 会话/报告绑定、结算生命周期、重试、非法输入拦截、91 项测试 |
| 主控接线 | 本提交 | `App.tsx` 路由与会话接线、`@supabase/supabase-js` 依赖、集成冒烟测试、npm/CI 测试脚本 |

两份修复分支与主线均无冲突（合并前 `git merge-tree` 预演为 0 冲突）。

## 2. 接线方式

- **云端可选**：`createOptionalCloudAuth({ env: import.meta.env, ... })`。没有 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` 时只提供本机演示，不请求网络；配了变量但初始化失败时页头给出提示并回退演示。
- **会话作用域**：`createSessionDataScope(session)` 产生的 `key`（`cloud:<id>` / `local:<id>`）作为 `DataProviderScope` 的 React `key`。换号或退出会强制卸载旧页面，旧账号的列表与在途视图不会留在屏幕上。
- **闯关路由**：`createChallengeSession(sessionScopeKey(session), session.userId)` 作为页面会话；`location.state.handoff` 按不可信输入交给 `ChallengePage` 解析，消费后立刻 `navigate(..., { state: null })`，刷新或后退不能重复结算。
- **练习交接**：地图的 `onStartPractice` 跳到 `/practice`，携带 `PracticeSelection`（含一次性 `attemptId`）。练习页当前只显示待接入状态，**不伪造成绩**；真实录音与评分接入后复用该 `attemptId`，重试不会重复写入。
- **角色路由**：`/classes` 仅教师；`/practice`、`/challenge`、`/profile` 学生/教师均可。守卫只是 UX，数据隔离仍由 RLS + provider 身份绑定负责。
- **包入口**：`@solfege/core/practice` 已由主控导出，web 工作区声明依赖；构建走真实导入路径，不再依赖测试别名。

## 3. 验证证据（本机，Node 26.14.0 / npm 11.21.3）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 + 生产构建 | `cd v1 && npm run build` | 通过，101 个模块，JS 554 kB（gzip 159 kB） |
| 契约回归 | `npm run test:contract` | 23/23 |
| C2 账号/数据 | `npm run test:data` | 94/94（PGlite 执行真实迁移与 seed） |
| C3 闯关/结算 | `npm run test:challenge` | 91/91（jsdom + React 19 真实挂载） |
| 集成冒烟 | `npm run test:app` | 1/1，见下 |

集成冒烟（`v1/tests/app/app.test.mjs`）不 mock 业务模块，直接挂真实 `App`：无云端配置 → 只显示本机演示 → 进入演示 → 首页四入口 → 闯关地图渲染 20 关 → 点第一关 → 练习页拿到关卡信息与已生成的 `attemptId`。运行前需 `npm run setup:tests` 安装三套测试依赖。

CI（`.github/workflows/v1.yml`）已改为：`npm ci` → `npm run build` → `npm run setup:tests` → v0.7 旧测试 → `npm test`。

## 4. 已知风险与未验证项

1. **真实 Supabase 未联调**：登录、刷新 token、跨标签页事件、真实 RLS 只在 fake/PGlite 上验证；上线前必须在真实项目执行 C2 评审列出的跨账号/跨班用例。
2. **浏览器 E2E 未跑**：本机冒烟使用 jsdom；真实 IndexedDB 配额、Safari 隐私模式、手机窄屏与键盘流程留给 C5 的 Playwright。
3. **练习模块未接入**：`/practice` 是诚实的占位页，真实录唱、评分、错题回练尚未实现（任务书 R3 的错题粒度仍需先定契约）。
4. **角色徽标刷新**：教师被降级后服务端权限立即收回，但页面上的角色徽标要等下一次会话恢复或重新进入才更新（C2 已知项，不泄露数据）。
5. **包体**：`@supabase/supabase-js` 静态引入使 gzip 从 83 kB 增至 159 kB。若首屏预算紧张，可在 C5 改为按配置动态加载云端入口。
6. **v0.7 旧 demo 未动**：`src/` 与 `test/` 保持原样，v1 是独立工作区。

## 5. 下一步

C4 教师端（建班、加入码、作业、班级报告）→ C5 组件测试 + Playwright E2E + 截图 → 发布前用真实 Supabase 跑一遍授权与换号场景。
