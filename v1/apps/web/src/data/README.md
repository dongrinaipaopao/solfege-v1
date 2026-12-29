# 数据层（C2）

## 文件

| 文件 | 作用 |
|---|---|
| `catalog.ts` | 题库 + 20 关目录的唯一数据源；seed 与本地目录共用稳定 ID、顺序、授权来源 |
| `validation.ts` | 运行时校验、归一化、level/song 一致性、幂等比较 |
| `localProvider.ts` | IndexedDB 离线实现（本机演示身份） |
| `supabaseProvider.ts` | Supabase/PostgREST 实现 + 行映射 + 错误映射 |
| `DataProviderContext.tsx` | 会话确定后注入 provider 的 React 入口 |
| `errors.ts` | `DataValidationError` / `AuthRequiredError` / `SessionChangedError` / `DataConflictError` / `DataAccessError` |

## 行为约定（与 v1/docs/api.md 对齐）

- **身份绑定**：`SupabaseDataProvider` 构造时必须传入本次会话的 `userId`（`createSupabaseDataProvider(client, session.userId)`）。每次读写前都会核对 SDK 当前账号是否仍是它：换号/跨标签页退出后立即抛 `SessionChangedError` 并永久 fail-closed，迟到的请求不会把报告写到新账号名下，旧页面也不会读到新账号的行。保存时 payload **不包含 `user_id`**，由数据库 `auth.uid()` 默认值写入；`created_at` 由数据库时钟写入（客户端值被数据库忽略）。
- **校验**：`id/songId/levelId` 必须是 UUID（接受任意大小写，统一规范化为小写）；`mode` 只能是 `follow|continuous`；`score/pitchPct/completeness/rhythmPct` 必须是 0–100 的有限数字；`rhythmPct/avgCents` 缺失时归一化为 `null`。**数值不做舍入**：保存与重试使用评分引擎产出的原始精度，避免两份不同输入被当成同一份、或把 59.6 抬到 60 改变星数。
- **level/song**：`levelId` 可空；非空时 provider 先查目录校验，数据库再用复合外键 `(level_id, song_id) → levels(id, song_id)` 兜底。
- **重复提交**：一次练习固定一个 attempt UUID。同一 ID + 同一内容返回原记录（含原 `createdAt`）；同一 ID + 不同内容抛 `DataConflictError`。Supabase 侧靠主键 `23505` 后读回比较。UUID 大小写不影响判定（PostgreSQL 回读小写，IndexedDB 以规范化小写为键）。
- **报告不可改**：`attempts` 对学生只有 select/insert；没有 update/delete 权限。教师只读“提交到本班作业”的报告，且要求提交人**当前仍在该作业所属班级**；教师角色被撤销后立即失去这些读取权。
- **本地目录**：`CATALOG_LEVELS` 20 关，`index` 1–20；本地 provider 直接读取该目录，不联网。IndexedDB 数据库名 `solfege-local`，store `attempts`（keyPath `id`，索引 `by_user`）。

## 目录与来源

- 29 首：项目自编练习 24 首 + 公版旋律 5 首（小星星 / 两只老虎 / 欢乐颂 / 生日快乐 / 铃儿响叮当）。
- 公版旋律只保存音高序列，不含歌词、乐谱或录音；`license_note` + `source_ref` 记录来源。
- v0.7 的《小蜜蜂》来源未核实，已从 v1 目录排除（`EXCLUDED_LEGACY_SONGS`），待版权台账确认。

## 运行时依赖

本目录**不直接 import** `@supabase/supabase-js`：Supabase provider 只使用注入对象的最小表面（`auth.getUser` / `from`），便于用 fake 做单测。主控需在 `apps/web/package.json` 添加 `@supabase/supabase-js`，并在入口创建 client，见 `../auth/INTEGRATION.md`。
