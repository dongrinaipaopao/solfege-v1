# P3 · 窄屏回归测试（R1）

- 新增 20 条 Playwright 用例，复用现有 Vite dev 服务（127.0.0.1:5174），320×700 和 390×844 各跑 10 页。
- 每页顶层文档的 `scrollWidth - clientWidth` 均为 0，且只有 1 个 `main`，没有 `main main`。
- 破坏实验在 320×700 首页先通过，再临时把 `body` 宽度设为 400px。该用例失败，预期 0px，实测 80px。移除注入后同一用例全量复跑通过。
- `npm test` 共 273/273（23 + 94 + 91 + 65），失败 0。jsdom 提示未实现 `window.scrollTo`。
- `npx playwright test` 共 36/36（原有 16 + 新增 20），失败 0。
- `npm run build` 退出码 0，转换 129 个模块，入口 JS gzip 127.80 kB。
- `node scripts/check-offline.mjs` 退出码 0，缓存 21 项，断网首页、关卡题图可见，谱例解码 12/12。
