# C2 本地验证记录

## 环境（本机）

- macOS、Node `v26.14.0`、npm `11.21.3`
- `@electric-sql/pglite` `0.6.3`（WASM Postgres，真实执行迁移/RLS/seed）
- `fake-indexeddb` `6.2.9`（规格实现的 IndexedDB，用于离线持久化）
- TypeScript `7.0.2`（严格模式类型检查）
- **没有** Docker daemon、Supabase CLI、云项目或真实浏览器会话参与
- 测试只使用本地隔离数据：每个集成测试新建一个空的 PGlite 实例，再执行仓库内 migrations + `seed.sql`；无网络请求、无真实用户数据

## 命令与结果

```bash
cd v1/tests/data
npm install --offline --no-save --package-lock=false --ignore-scripts --no-audit --no-fund
npm test
```

结果：

```
ℹ tests 94
ℹ pass 94
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
```

其中：

- 单元测试 67：catalog 6、validation 8、localProvider 11、supabaseProvider 19、auth 11、authSession 8、authEntry 4
- 集成测试 27：RLS/租户隔离 16、授权收回与字段完整性 7、seed 4

```bash
npm run seed:check
# seed.sql 已是最新（29 首歌曲 / 20 关）

npm run typecheck   # tsc -p tsconfig.json，exit 0
```

> `tests/data/tsconfig.json` 用 `paths` 把 `@solfege/core/practice` 指到 `packages/core/src/practice.ts`，
> 测试依赖独立安装，不依赖主应用 node_modules。类型检查覆盖数据层与全部账号逻辑
> （`session` / `authIntent` / `cloudAuth` / `localAuth` / `entry` / `sessionDataProvider`）及全部测试；
> **React 组件不在其中**，见文末“未验证项”。

## 证据对应

| 要求 | 测试 | 证明了什么 |
|---|---|---|
| **退班后收回教师可见性** | `integration/authorization.test.ts` | 学生退班后，教师立即读不到此前共享的报告、提交记录与该生资料；学生仍读得到本人报告；历史提交行仍在库中；学生重新加入后教师恢复读取。同一教师在另一个班教同一学生，**不能**替代原班成员关系。 |
| **角色撤销后收回教师权限** | `integration/authorization.test.ts` | 可信端把教师降级为学生后，`classes.teacher_id` 历史关联保留，但该账号立即读不到班级/作业/学生资料/提交，`create_class` 与 `rotate_join_code` 被拒，删成员与改作业影响 0 行；本人练习记录与本人资料仍可读写。 |
| **服务端字段完整性** | `integration/authorization.test.ts` | `attempts.created_at` 由数据库时钟写入（客户端传 `2000-01-01` 被忽略），service_role 仍可回填历史时间；提交初始 `status` 固定 `submitted`（客户端传 `graded` 被忽略），之后只有可信端能改；`assignments.created_by` 首次写入受 RLS 归属校验，后续 UPDATE 改写抛 `42501`。 |
| **UUID 规范形式** | `unit/validation.test.ts`、`unit/localProvider.test.ts`、`unit/supabaseProvider.test.ts` | 大小写混用的同一 attempt ID 被规范化成小写：IndexedDB 只有一条记录、固定 UUID 重试返回原记录（含原 `createdAt`）；云端 insert payload / 关卡查询 / 冲突读回都用小写；`sameAttemptContent` 对大小写不敏感。 |
| **分数精度** | `unit/validation.test.ts`、`unit/localProvider.test.ts`、`unit/supabaseProvider.test.ts` | 不再把数值舍入到两位小数：`82.126/86.004/99.999/-12.444` 原样保存；两份不同原始分数（59.6 vs 59.61）判为冲突而不是“同一份”；`59.6`/`59.999` 仍是 0 星，不会被抬到 60 变一星。 |
| **换号 / 在途请求 / 跨标签页** | `unit/authSession.test.ts`、`unit/supabaseProvider.test.ts`、`unit/auth.test.ts` | SDK `SIGNED_OUT` 事件立即清空本页视图；换号时先清成 `signed-out`、再加载并发布新身份；本机演示优先，迟到的云端事件不覆盖；登录在途时切演示 → 抛 `superseded` 并尽力登出；云端 provider 绑定会话 `userId`，换号后抛 `SessionChangedError` 并永久 fail-closed（不再发任何读写）；列表按绑定 id 过滤，读不到新账号数据；保存期间换号会检测到归属不符而不是当成成功；两账号切换后新 provider 只读自己的行、旧 provider 同时失效且不再发 insert。 |
| **失败后刷新** | `unit/authSession.test.ts` | 登出网络失败时先清视图并落盘退出标记；用同一存储新建控制器（模拟刷新）时 `restore()` 直接返回 `signed-out`、不读云端会话（`getSession` 调用 0 次）并尽力让 SDK 登出；登录成功清除标记，之后刷新可正常恢复。 |
| **离线 / 无云配置入口** | `unit/authEntry.test.ts` | `createAuthEntry()` 无云端时给出 `cloudAvailable: false` 的控制器：`restore()` 为 `signed-out`、`signIn` 抛 `cloud-unavailable`、`enterLocalDemo()` 可用、`signOut()` 清空。`resolveCloudConfig` 对缺变量/非法 URL/`service_role` key 一律返回 `null`；`createOptionalCloudAuth` 在 `createClient` 抛错时返回可显示的错误而不是崩溃。 |
| **会话 → 数据视图作用域** | `unit/authEntry.test.ts`、`unit/auth.test.ts` | `createSessionDataScope` 的 `key` 随 `userId` 变化（`cloud:A` ≠ `cloud:B`），`signed-out` 返回 `null` provider 且不回落本机演示数据。 |
| **班级/角色 RLS 基础边界** | `integration/rls.test.ts` | 学生报告与 profile 隔离；教师只看本班；跨用户 insert、越权作业、直接写成员表、角色自升级、注册 metadata 冒充教师全部被拒；8 张表启用 RLS。 |
| **固定 UUID 重试 / 数据库约束** | `integration/rls.test.ts`、`unit/*Provider.test.ts` | 主键冲突 `23505`；复合外键拒绝关卡/曲目不匹配；provider 读回比较返回原记录、内容不同报冲突。 |
| **迁移可重复执行** | `integration/authorization.test.ts` | 在已应用迁移的库上再次执行加固迁移不报错、不改行为（触发器/策略幂等），退班后权限仍然收回。 |
| **可重复 seed / 目录一致** | `integration/seed.test.ts`、`unit/catalog.test.ts` | 生成器 `--check` 无漂移；29 首/20 关 ID 与顺序稳定；连续执行两次后 10 张表计数一致；授权来源齐全。 |

## 本地数据库替身说明

`helpers/pglite.ts` 依次执行三个迁移（`20250101000000` schema、`20250101000100` RLS、
`20250101000200` 授权/字段加固）与 `seed.sql`，只补 Supabase 自带的 `auth` schema、
`anon/authenticated` 角色、`auth.uid()` 以及 `extensions.crypt/gen_salt` 函数签名；
**迁移与 `seed.sql` 原样执行**，没有为测试改写 SQL。`auth.uid()` 从 `request.jwt.claim.sub`
读取，测试用 `set role authenticated` + `set_config` 模拟 PostgREST 的请求身份；
`asTrusted()` 用 `service_role` claim 模拟可信服务端（含 seed 的写入路径）。

## 评审项 → 修复位置

对应 `v1/docs/reviews/auth-data-implementation.md` 的高/中项（该评审文件本身未改动）：

| 评审项 | 修复位置 | 回归测试 |
|---|---|---|
| 高 1 · 学生退班后教师仍可读报告/提交 | `supabase/migrations/20250101000200_c2_authz_hardening.sql`（`teacher_can_read_attempt`、`teacher_can_read_submission(uuid,uuid)` 与教师策略要求提交人当前仍在作业所属班级） | `integration/authorization.test.ts` 前两个用例 |
| 高 2 · 角色撤销后仍保留教师权限 | 同一迁移：`teaches_student` / `teaches_class` 以 `is_teacher()` 为前提，所有教师策略随之收紧 | `integration/authorization.test.ts` 第三个用例 |
| 高 3 · SDK 会话变化与页面身份脱节 | `auth/authIntent.ts`、`auth/cloudAuth.ts`（`onAuthStateChange`、epoch、登出先清视图 + 持久标记）、`data/supabaseProvider.ts`（会话身份绑定 + 永久失效）、`auth/sessionDataProvider.ts`（作用域键） | `unit/authSession.test.ts`、`unit/authEntry.test.ts`、`unit/supabaseProvider.test.ts`、`unit/auth.test.ts` |
| 中 1 · 服务端字段受客户端控制 | 同一迁移 §B：`attempts.created_at`、提交初始 `status`、`assignments.created_by` 三个触发器 | `integration/authorization.test.ts` 后三个用例 |
| 中 2 · UUID 文本大小写 | `data/validation.ts`（`normalizeUuid` / `parseUuid` / `sameAttemptContent`）、两个 provider 的读写路径 | `unit/validation.test.ts`、`unit/localProvider.test.ts`、`unit/supabaseProvider.test.ts` |
| 中 3 · 存储层舍入 | `data/validation.ts` 去掉 `roundHundredths`，`normalizeAttemptInput` 只做校验 + UUID 规范化 | 同上，另加 `starsForScore` 临界分数断言 |
| 中 4 · 接线示例引入云端依赖 | `auth/entry.ts`（`createAuthEntry` / `createOptionalCloudAuth` / `resolveCloudConfig`）、`auth/localAuth.ts`、`LoginPage` 的 `cloudAvailable`、`auth/INTEGRATION.md` | `unit/authEntry.test.ts` |

## 未验证项（明确记录）

1. **云端 Supabase 未运行**：没有连接项目、没有 `supabase start/db reset/db push`；真实 GoTrue 登录、
   邮箱验证、JWT 刷新、PostgREST 错误码/数值序列化未验证。本任务不部署云端。
2. **真实跨标签页时序**：`onAuthStateChange` 的跨标签页行为用 fake 客户端按相同事件序列验证；
   真实浏览器广播顺序、`TOKEN_REFRESHED` 并发需要联调。
3. **React 组件类型检查**：本机离线 npm 缓存缺少 `@types/react` / `react-router-dom`，
   `AuthContext` / `LoginPage` 的改动只做了人工审读与逻辑层单测（`cloudAvailable`、`dispose`、
   `session` 作用域键都由纯 TS 模块验证）。合并后由 C1 的 `pnpm build` 与 C5 的 Playwright 覆盖。
4. **真实浏览器 IndexedDB**：只用 `fake-indexeddb` 验证了 readwrite 事务、索引与跨实例持久化；
   未验证 Safari 隐私模式、配额不足、跨标签页 `versionchange`。
5. **并发**：同一 attempt ID 并发提交依靠 IndexedDB 事务串行化与 Postgres 主键；未做多标签页压力测试。
6. **换号窗口的极小残留**：`assertIdentity()` 通过后、insert 已发出前换号，报告可能按当时的
   `auth.uid()` 落到新账号；provider 会检测到归属不符并永久失效，但已写入行的清理属于服务端策略。
7. **真实 RLS 角色链路**：PGlite 用 `set role` 模拟 `authenticated`，未经过 PostgREST 的
   JWT → `auth.uid()` 全链路；`request.jwt.claim.role` 由测试显式填入。
8. **云存储/附件**：C2 未涉及 Storage、PWA 离线缓存策略。
