# legacy/ —— v0.7 视唱练耳 Demo（随包发布的静态资源）

`index.html` 是 v0.7 单文件 Demo，由 `/ear`、`/practice` 通过同源 iframe 挂载。
**不要改这里的 `index.html`**：它按相对路径引用子资源，路径一旦变化谱面引擎就会静默降级。

v1 通过 `../../vite.config.mjs` 从此模板和 `../../ear/` 组装开发与生产页面，URL 仍为 `/legacy/index.html`。节奏舞台、鼓组、试听和双端布局改动在 `ear/` 下维护。替换原始 Demo 时需检查组装标记和 iframe 测试，部署使用 Vite 生成的 `dist/`。

## vendor/verovio/

| 项 | 值 |
|---|---|
| 文件 | `vendor/verovio/verovio-toolkit-wasm.js` |
| 来源 | 仓库根 `vendor/verovio/verovio-toolkit-wasm.js`（v0.7 Demo 自带，baseline 提交 `dd3ba50`） |
| 字节数 | 7 426 207 |
| SHA-256 | `682b0917fa3b1a4977ed69cc19615816c21a95a71334be261e64d0aa5fa8a584` |
| 版本 | **Verovio 6.4.1-fbe8f46**（由运行时 `getVersion()` 输出到 SVG 页脚 "Engraved by Verovio 6.4.1-fbe8f46" 读得；文件内没有同名可读字面量，sha256 同时作为版本锚点） |

- 只发布运行必需的单个 `.js`：Verovio 的 wasm 二进制以字面量内嵌在这个文件里，**不需要**额外的 `.wasm` 文件，
  也不做网络加载，因此整份 `vendor/verovio/` 只有一个文件。
- `index.html` 里是 `src="vendor/verovio/verovio-toolkit-wasm.js"`（相对 `/legacy/` 解析），
  所以本文件必须位于 `public/legacy/vendor/verovio/`；Vite 会把 `public/` 原样复制到 `dist/`，
  产物路径为 `dist/legacy/vendor/verovio/verovio-toolkit-wasm.js`。
- 该文件缺失时不会报错，只会退化成 canvas 备用谱面（`#practiceStaff`），与乐理页 SVG 谱例观感不一致。
- `public/sw.js` 的安装阶段会预缓存这个 URL；更新这里时如果换了文件名或哈希，记得同步 `sw.js` 的 `SCORE_ENGINE`。
