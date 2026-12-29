# P1 离线 E2E（R1）

- 新增 2 条，单独重复 5 轮共 10/10。每条用新上下文联网首访生产预览首页。
- 取 `navigator.serviceWorker.ready` 返回的注册对象，用 `page.waitForFunction` 等待 controller 存在且 active.state 为 activated，再轮询首屏资源缓存。全程无固定等待。
- `context.setOffline(true)` 后重载由 SW 响应，首页 h1 和 `/theory` 知识点树可见，C-01 首题谱例可见且 `naturalWidth > 0`。
- 断网首次进入 `/ear`，`iframe[src="/legacy/index.html"]` 内 `#btnStart` 可见，`SolfegeScoreEngine.ready()` 为 true。
- `npm test` 273/273（23 + 94 + 91 + 65），失败 0。jsdom 提示尚未实现 `window.scrollTo`。
- `npx playwright test` 38/38（原有 16 条和已合入的 20 条窄屏测试，本次新增 2 条），失败 0。
- `npm run build` 退出码 0，转换 129 个模块，入口 JS gzip 127.80 kB。
- `node scripts/check-offline.mjs` 退出码 0，缓存 21 项，离线首页和题图正常，谱例解码 12/12。
- 另测发现只访问首页后断网首次进 `/practice` 会缺少 `LegacyRoutes` 脚本，联网访问过该页后可离线重载。本次未改生产代码。
