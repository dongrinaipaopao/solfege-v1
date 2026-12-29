# C3 闯关测试

## 运行

```sh
cd v1
npm install                                        # C1 脚手架依赖（react / react-dom / typescript）
npm install --prefix tests/challenge --no-audit --no-fund   # 测试专用 jsdom
./tests/challenge/run-tests.sh
```

脚本先用 `tsc -p tests/challenge/tsconfig.json` 做严格类型检查并把 TS/TSX 编到
`tests/challenge/.build/`，再用 Node 测试运行器执行全部 `.test.mjs`。

- 已验证：Node 26.14.0（`module.registerHooks` 同步 hook）与 Node 20.19.0（`module.register` 回退），
  TypeScript 7.0.2，macOS arm64。两个版本都是 90 项通过、0 失败。
- 若依赖不在 `v1/node_modules`，可设置 `TSC_BIN`。jsdom 只需装在 `tests/challenge`（测试依赖，不进应用依赖图）；
  `react` / `react-dom` 仍按 Node 解析规则从 `v1/node_modules` 读取。
- loader 只做两件事：把 `@solfege/core/practice` 映射到编译后的契约文件（主控合并 C1 时加真正的 package export），
  以及给 tsc 产出的无扩展名相对导入补 `.js`。`support/register.mjs` 用命名空间探测
  `module.registerHooks` / `module.register`，不再静态导入缺失的绑定。

## 真实 DOM 时序测试

`settlement-flow.test.mjs`、`session.test.mjs`、`page.test.mjs` 不再用 `renderToStaticMarkup`：
它们通过 `support/dom.mjs`（jsdom）与 `support/react.mjs`（`createRoot` + React 19 `act`）真实挂载组件，
执行 effect、点击按钮，并用可控 deferred 决定 provider 的完成顺序。断言覆盖的时序包括：

- 第二份报告先存完、第一份后到（成功/失败两种），界面始终是当前报告；
- 保存失败后宿主用同一 id 换掉指标再重试，实际发送的仍是失败时的快照；
- 保存中「返回关卡地图」：保存继续、地图显示在途横幅，完成后自动解锁下一关；失败后可从地图重试/丢弃；
- 会话切换（换号、退出、云端→本地）：旧读取不覆盖、旧结算消失、旧交接被拒、在途保存不计入新身份；
- 非法报告（缺字段、错类型、越界、与关卡不一致）：错误可见、可返回、保存调用为零；
- 重练在当前会话重新判断解锁并生成新 UUID。

面板样式仍是纯渲染断言（`settlement.test.mjs`、`map.test.mjs`），脚本与契约规则的用例
（`attempt / save / data / progress / loader`）为纯单元测试。

## 覆盖（90 项）

- `attempt.test.mjs`：百分值/可空指标/缺字段/错类型、UUID 校验、运行期解析与快照复制、
  关卡一致性、练习结果转换、独立练习、曲目不匹配、一次性 id。
- `save.test.mjs`：原样保存、只比同关历史、规范化分数决定星数、越界分数→星数未知、
  失败重试同 id、同 id 同内容幂等/异内容冲突、按学习者隔离、历史读取失败→最高星未知、非法输入不触达 provider。
- `data.test.mjs`：真实 provider 读取、null profile → 登录提示（含 attempts 被拒的并行读）、
  有 profile 时读失败可重试、不注入默认数据。
- `progress.test.mjs`：分章排序、逐关解锁、两星目标、最高星不回退、独立练习隔离、
  锁定/缺失拒绝、`attemptId` 每次新建、id 生成失败为显式错误。
- `map.test.mjs`：20 关/4 章、锁定禁用、最高星/重练、待接入、拒绝提示、深链高亮、空数据、
  在途保存横幅、地图与结算共用星数规则。
- `settlement.test.mjs`：保存中/失败/已保存/进度警告/独立练习、非法态先显示错误且无重试/重练、
  作废态、未知历史不宣称最高、不可信输入不崩溃。
- `page.test.mjs`：加载态、报告到达即切结算、返回后不重复结算。
- `settlement-flow.test.mjs`：早报告晚到、晚到失败、重试快照、保存中离开、离开后失败可恢复、
  丢弃在途成绩、报告与关卡不一致、缺字段交接、独立结算页非法输入、重复 begin。
- `session.test.mjs`：换号/退出/慢读取/晚到读取、在途保存跨会话、learner 不匹配、交接消费、
  重练守卫与锁定拒绝、独立练习不提供重练、深链守卫。
- `loader.test.mjs`：Node 20.19 与 22.15+ 的 loader 选择。

## 测试替身契约

`support/fixtures.mjs` 的 `MemoryProvider` 按 C2 契约实现：读写都按当前 `profile.id` 过滤，
未登录读写报错，储存分数会规范化（默认两位小数），同 id 同内容幂等返回原记录、异内容报冲突，
并可用 `gateFor(id)` 控制单个保存的完成时机。它仍不是 Supabase：RLS、网络断线和云端写入语义需要另验。

## 限制

- 没有 Playwright 截图：正式菜单级 E2E 与真实首关录唱由主控在集成后补。
- 未连接云端 provider；本次未执行 Supabase 写入或跨设备会话。
