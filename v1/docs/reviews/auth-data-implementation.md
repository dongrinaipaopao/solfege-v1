# C2 账号与数据实现评审 · ef258f9

**合并结论：暂缓合并。** 现有 65 项测试全部通过。阻塞项是两处数据库授权撤销缺口，以及云端会话变更后页面仍可能保留原账号的数据视图。目录、seed 和常规固定 UUID 重试均通过本地核对。

评审对象为 `ff3f043..ef258f9` 的完整 C2 交付，依据为 `v1/docs/api.md` 第 7、9、11、15 行。以下路径相对 `v1/`。表中“schema”和“RLS”分别指 [建表迁移](../../supabase/migrations/20250101000000_c2_schema.sql) 和 [授权迁移](../../supabase/migrations/20250101000100_c2_rls.sql)。以下问题来自静态审查。

## 高严重度 · 合并阻塞项

| 问题与影响 | 代码证据 | 修复验收条件 |
|---|---|---|
| 学生退班后，原教师仍能读此前共享的报告和作业提交。 | RLS 71–102、290–292、361–363 按提交、作业和班主任判定；没有核对提交人当前在该作业所属班级。RLS 330–332 允许移除成员，schema 119–127 的提交记录不依赖成员关系。现有教师读取用例仅覆盖在班、外班和自由练习（`tests/data/integration/rls.test.ts:111`）。 | 对同一份已共享报告，覆盖移除成员前后的教师读取。退班后教师读不到报告和提交，学生仍能读自己的报告。同一学生在该教师的另一个班就读也不能替代原班成员关系。 |
| 教师角色撤销后，保留的班主任关联仍授予教师权限。 | RLS 14–25、135–137 在建班时读取受控角色。RLS 27–40、55–102 的后续读取只认 `teacher_id`；311–318、330–354 的管理策略也只认归属。schema 83–89 仅把班主任外键连到 profile ID，角色变更不会清除关联。原教师因此仍可读学生资料、共享报告及管理原班作业。 | 保留班级历史关联，执行可信端降级后，验证该账号立即失去教师专属读写权，同时保留本人学习记录的访问权。 |
| SDK 会话变化与页面身份脱节。另一标签页退出后，本页已加载的数据不会随之清除。账号从 A 切换到 B 时，在途报告也可能记到 B 名下。 | `apps/web/src/auth/cloudAuth.ts:23–35,125–130,153–160` 只发布控制器自身的事件；`AuthContext.tsx:41–64` 仅在挂载时恢复。`auth/INTEGRATION.md:72–96` 复用一个云端 provider。`data/supabaseProvider.ts:272–310` 先取用户，再用共享 client 写入，最后才核对记录的所有者；此时抛错无法撤销已提交的行。另在 `cloudAuth.ts:232–261`，云端登出等待网络返回才清视图，若 SDK 在失败后仍保留会话，刷新可恢复旧身份。 | 退出或换号时清空旧视图，令在途读写与发起操作的身份绑定。覆盖跨标签页退出、保存中换号、退出网络失败后刷新；旧请求不得把报告写到新用户名下，迟到的云端结果也不得覆盖显式选择的本机身份。 |

## 中严重度 · 数据完整性与交付接线

| 问题 | 代码证据与修复方向 |
|---|---|
| 服务端字段仍受客户端控制。 | ① 报告时间只有 `default now()`（schema 61–74）；RLS 294–296 只校验所有者，414 授予整表 INSERT。当前 provider 省略 `created_at`，但数据库仍接受调用方指定的时间，影响报告排序。② 提交状态只在 UPDATE 时保护（RLS 224–243），首次写入的策略和授权没有保护 `status`（365–377、418），因此初始状态可以偏离“已提交”。③ 作业首次写入校验 `created_by`，后续 UPDATE 只校验班级并获整表授权（343–350、417），创建人归属可被改写。应分别固定数据库时钟、初始提交状态与不可变的作业创建人，并覆盖首次写入和后续更新。 |
| 合法 UUID 的文本大小写破坏重试一致性。 | `apps/web/src/data/validation.ts:4–5,27–32,125–138` 接受大小写，但保留输入原样并逐字符串比较。PostgreSQL 的 UUID 回读为小写，含大写字母的同一 attempt ID 重试可能在 `supabaseProvider.ts:314–323` 被误报冲突；IndexedDB 又以原始字符串为键（`localProvider.ts:128–145,203–205`），两种大小写可形成两条记录。应在两端查目录、写入和比较前统一 UUID 表示。 |
| 存储层舍入会吞掉内容冲突，也会改变临界分数的星数。 | 两个 provider 都调用 `apps/web/src/data/validation.ts:94–104`，先把报告数字舍入至两位，再保存、比较。两份不同的原始输入可能被当作同一份；低于 60 的分数也可能存为 60，影响 `packages/core/src/practice.ts:50–57` 的星级。现有测试明确断言舍入（`tests/data/unit/validation.test.ts:30`），API 契约仅限制取值范围。应按契约保留评分引擎产出的数值，确保重试与展示使用一致精度。 |
| 交付的接线示例给离线入口引入云端配置依赖。 | `apps/web/src/auth/INTEGRATION.md:67–78,117–125` 在挂载登录页前就用环境变量创建云端客户端；`cloudAuth.ts:58–68,121–123` 也要求注入云端 auth。按该示例，在未配置 Supabase 的本机无法进入可独立工作的 IndexedDB 演示。主控接线应允许先进入本机模式，仅在配置可用时初始化云端登录。 |

## 已验证的契约行为

- **角色与常规班级边界。** 注册触发器固定创建学生；云端按用户 ID 加载 profile，并校验返回 ID。现有用例覆盖注册自报角色、客户端改角色、无关教师读班级、学生直接写成员关系及跨用户写报告。固定 seed 中，教师只读到本班学生已交作业的报告，读不到该生的自由练习。见 schema 161–188、194–225，`apps/web/src/auth/cloudAuth.ts:140–145,218–229` 和 `tests/data/integration/rls.test.ts`。
- **本人聚合与显式离线。** 云端 `listAttempts` 按当前用户过滤并检查返回行；本机按 `by_user` 索引读取。顺序执行登录、显式演示、登出时分别选择云端、IndexedDB 和空 provider；新建本机 provider 可读取同一数据库的历史报告。见 `apps/web/src/data/supabaseProvider.ts:248–265`、`localProvider.ts:89–106`、`apps/web/src/auth/sessionDataProvider.ts:16–29`。
- **报告保存与重试。** 常规小写固定 UUID 在 IndexedDB 的同一读写事务内比较，事务提交后才返回。云端 provider 对主键冲突读回记录，核对所有者和内容；相同输入返回原时间，明显不同的内容或不可见记录报冲突。数据库实际执行了主键和关卡/曲目复合外键，单曲允许空关卡。见 `localProvider.ts:109–155,173–178`、`supabaseProvider.ts:268–325`、schema 61–75。练习开始时分配 UUID、结算页保存失败后保留输入，属于 API 第 15 行的调用方职责，本次验证止于 provider。
- **目录与授权来源。** 生成器直接导入离线目录（`supabase/scripts/generate-seed.mjs:20,46–76`）。另用现有 PGlite helper 加载仓库 seed，逐行比较 29 首曲目的 ID、授权类型、授权说明和来源，以及按 index 排序的全部 20 条关卡记录，均与 TypeScript 目录一致。关卡序号连续 1–20，各关目标一星。重复执行 seed 后，现有测试覆盖的十张表行数稳定。核对的是目录中记录的来源与说明。

## 本地验证记录

从工作树根目录执行，Node `v26.14.0`，npm `11.21.3`。依赖取自本机缓存，仅使用仓库 fixture 和 seed。

| 验证命令 | 本次结果 |
|---|---|
| `npm --prefix v1/tests/data install --offline --no-save --package-lock=false --ignore-scripts --no-audit --no-fund` | 安装成功 |
| `npm --prefix v1/tests/data test` | 65/65 通过，0 跳过；45 项单元测试、20 项本地集成测试 |
| `npm --prefix v1/tests/data run typecheck` | 退出码 0；范围见 `tests/data/tsconfig.json`，未包含 React 页面 |
| `npm --prefix v1/tests/data run seed:check` | seed 无漂移，29 首、20 关 |

**验证边界。** PGlite 在本机执行仓库的迁移、RLS、约束与 seed；`tests/data/helpers/pglite.ts:15–65,76–100,113–120` 自建 Auth 表、角色及密码函数，并用会话设置模拟 JWT。可信端角色判断只读取 `request.jwt.claim.role`（schema 201、RLS 232）；测试与 seed 显式填入该值，不能据此确认实际 PostgREST 的 claim 传递。云端 provider 的错误码和读回流程使用 fake 客户端，离线持久化使用 fake-indexeddb。此次未连接或启动真实 Supabase，也未运行浏览器；GoTrue 登录、PostgREST 请求及真实浏览器跨标签页行为均未实测。
