# T4 首屏拆包：把 supabase 移出主包

- 优先级：P0 · 量级：S（半天）· 状态：已完成（ede983f）
- 拆包前：主包 gzip 185.67 kB，其中 `@supabase/supabase-js` 占大头，乐理路线完全用不到。

## 目标

1. 乐理首屏（`/`、`/theory/*`）不再加载 supabase 代码。
2. 首屏 JS gzip < 120KB（以 vite 构建输出为准）。
3. 旧版登录/闯关流程仍可用（它们才需要 supabase）。

## 非目标

- 不删旧版功能，不改认证契约；不动 UI。

## 涉及文件

- `v1/apps/web/src/App.tsx`（顶层 `createClient` 与 `authEntry` 初始化）
- `v1/apps/web/src/auth/*`（如需把云端初始化改成惰性）
- 可能新增 `v1/apps/web/src/auth/cloudClient.ts`（动态 import 包装）
- `v1/tests/integration/*`、`v1/tests/app/app.test.mjs`（若初始化时序变化）

## 实现要点（任选，按影响小优先）

1. **路由级懒加载**：用 `React.lazy` 包住旧版会话壳（`SessionScope` + `/challenge` 等），
   supabase 相关模块只在进入这些路由时 import。
2. **惰性客户端**：把 `createOptionalCloudAuth` 改成“先判断 env 是否齐全，进旧版路由时再 `await import('@supabase/supabase-js')` 创建 client”，
   用一个 Promise 缓存，避免重复初始化。
3. 两种都做也可以，但保持 `AuthProvider` 的对外接口不变。

注意：`import.meta.env` 判断要在模块顶层完成，不要在 render 里做副作用；SSR 不考虑（纯 SPA）。

## 验收标准

- [x] `npm run build` 输出中，乐理入口 chunk 不含 supabase；主 chunk gzip < 120KB
- [x] 首页/关卡/模拟卷/报告无行为变化（E2E 全绿）
- [x] 旧版 `/login`（有 Supabase env 时）仍能初始化；无 env 时仍回退本机演示
- [x] 离线脚本通过（SW 缓存的是新 chunk 文件名）
- [x] 构建告警消失或明确记录剩余大小

## 验证命令

```bash
cd v1
npm run build            # 看 dist/assets 体积
npm test
npx playwright test
node scripts/check-offline.mjs
```

## 风险

- 懒加载会引入 loading 态：给旧版路由一个极简 fallback，别把首屏也包进去
- 别用 `manualChunks` 硬拆同一依赖图里的模块，容易造成循环 chunk
- 改动涉及 auth 初始化，合并前请人工点一遍 `/login`（有/无 env 两种情况）

T4 构建（kB，原始 / gzip）：入口 JS 645.87 / 185.67 → 353.59 / 110.09，旧路由 JS 按需加载 294.10 / 77.20，CSS 17.91 / 4.38，HTML 1.04 / 0.57。后续加入视唱入口后实测入口 JS 354.90 / 110.44。
