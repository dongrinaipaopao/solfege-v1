# C2 Supabase：schema / RLS / 可重复 seed

## 文件

```
supabase/
├── migrations/
│   ├── 20250101000000_c2_schema.sql          # 表、约束、注册触发器、角色保护
│   ├── 20250101000100_c2_rls.sql             # helper、RPC、RLS、权限
│   └── 20250101000200_c2_authz_hardening.sql # 授权收回 + 服务端字段加固（前向迁移）
├── seed.sql                           # 生成文件：29 首 + 20 关 + 演示账号/班级/报告
└── scripts/generate-seed.mjs          # catalog.ts → seed.sql（--check 校验漂移）
```

`seed.sql` 不要手改；改 `apps/web/src/data/catalog.ts` 后：

```bash
node supabase/scripts/generate-seed.mjs
node supabase/scripts/generate-seed.mjs --check
```

## 迁移与兼容性（本仓库状态）

C2 尚未合并、也没有部署到任何云端项目，因此修复采用**前向迁移**而不是改写历史迁移：

- `20250101000200_c2_authz_hardening.sql` 只做 `create or replace function`、
  `drop policy if exists ... / create policy`、`drop trigger if exists ... / create trigger`，
  可重复执行；不改动前两个迁移，已应用过它们的本地库只需再应用这一个文件。
- 新库按 000000 → 000100 → 000200 顺序执行即可（`supabase db reset` 会全量重跑）。
- 唯一的重命名：`teacher_can_read_submission(uuid)` 被删除并替换为
  `teacher_can_read_submission(uuid, uuid)`（旧签名无法核对提交人当前是否在班）。
  旧策略在同一条迁移里先被删除，因此不存在悬空依赖。若某个环境已经有自定义调用方
  直接使用一参数版本，需要同步改为两参数版本。
- 本分支只能保证“迁移 + seed 在空库上可执行、可重复”；真实 Supabase 项目上的
  `db push` 仍需评审后执行（本任务不部署云端）。

## 本地运行

要求本机有 Docker + Supabase CLI（当前执行环境没有 Docker daemon，本分支未实际启动 Supabase）：

```bash
cd v1
supabase init          # 若 v1/supabase/config.toml 尚不存在；保留默认 db.seed 配置
supabase start
supabase db reset      # 依次执行 migrations + seed.sql
```

演示账号（`seed.sql`，密码统一 `demo1234`）：

| 账号 | 角色 | 说明 |
|---|---|---|
| `teacher@demo.local` | 教师 | 演示班（湖南艺考）班主任 |
| `student@demo.local` | 学生 | 在演示班内，有 2 条报告，其中 1 条已提交作业 |
| `other@demo.local` | 学生 | 不在班内，用于越权/隔离验证 |

`seed.sql` 只用于本地；生产不要执行。所有写入带稳定主键/`on conflict`，可重复运行。

## 数据模型

| 表 | 关键点 |
|---|---|
| `profiles` | `role` 只能由 service_role 变更；`id` 不可变；注册触发器固定建学生 |
| `songs` | 题库；`license` / `license_note` / `source_ref` 记录授权来源 |
| `levels` | `"index"` 唯一且限定 1–20；`(id, song_id)` 唯一供复合外键 |
| `attempts` | `user_id default auth.uid()`；`created_at` 由数据库时钟写入（客户端值被忽略，service_role 可回填）；`level_id` 可空；`(level_id, song_id)` 复合外键保证匹配；无 update/delete 授权 |
| `classes` | 教师自有；`join_code` 6 位、唯一 |
| `class_members` | 只能通过 `join_class` RPC 写入，防止知道 class_id 就绕过加入码 |
| `assignments` | 班级作业，可指关卡（同时校验 song）或单曲；`created_by` 首次写入后不可变 |
| `assignment_submissions` | 每人每作业一条；只能提交自己的 attempt；初始 `status` 固定 `submitted`，之后客户端只读 |

## RLS 矩阵

| 表 | anon | 学生 | 教师 |
|---|---|---|---|
| `songs` / `levels` | 只读 | 只读 | 只读 |
| `profiles` | — | 读/改本人；插入本人且只能 student | 读本人 + **当前**本班学生 |
| `attempts` | — | 读/插入本人 | 读本人 + 本班学生**已提交作业且当前仍在班**的报告 |
| `classes` | — | 读已加入班级 | 读/建/改/删本人班级 |
| `class_members` | — | 读本人成员关系 | 读/删本班成员；写入只能 RPC |
| `assignments` | — | 读本班作业 | 读/建/改/删本班作业 |
| `assignment_submissions` | — | 读/插入/更新本人提交 | 读本班提交（提交人当前仍在班） |

所有教师侧策略都以 `is_teacher()` 为前提：**角色被可信端降级后，历史 `classes.teacher_id`
保留但立即失去全部教师读写权**；学生退班后，教师也立即读不到此前共享的报告与提交。
判定是逐次查询的（helper 为 `stable` 函数），因此权限收回在下一个语句就生效。

辅助函数均为 `security definer` + 固定 `search_path`，避免 RLS 递归。关键 RPC：

- `create_class(p_name)`：教师建班并生成 6 位加入码。
- `join_class(p_code)`：学生凭加入码加入，幂等；教师/匿名拒绝。
- `rotate_join_code(p_class)`：仅本班教师可轮换。

## 角色提升（可信服务端）

普通注册永远只建学生；教师提升需要 service_role：

```sql
-- 方式 A：service_role key 调 PostgREST（推荐；JWT 自带 service_role）
update public.profiles set role = 'teacher' where id = '<user-uuid>';

-- 方式 B：SQL 编辑器（postgres 会话）显式声明一次 service_role claim
select set_config('request.jwt.claim.role', 'service_role', false);
update public.profiles set role = 'teacher' where id = '<user-uuid>';
select set_config('request.jwt.claim.role', '', false);
```

`service_role` key 绝不能进入前端。

## 未验证项

- 本分支**没有连接任何 Supabase 项目**，没有运行 `supabase start` / `db reset` / `db push`，也没有在真实 GoTrue + PostgREST 上验证 JWT、邮箱验证、刷新 token。
- 迁移与 seed 只用本地 PGlite（WASM Postgres）执行；PGlite 补了 `auth` schema/角色/`pgcrypto` 函数签名，SQL 文件本身未改动。
- 真实 Supabase 的 `auth.users` / `auth.identities` 列随 CLI 版本可能变化，`seed.sql` 的演示账号插入需在本地 `supabase db reset` 时再确认。
- 云端 RLS 需主控/评审在真实项目上复跑 `v1/tests/data/integration/rls.test.ts` 的等价场景；禁止未经评审直接 `supabase db push`。
