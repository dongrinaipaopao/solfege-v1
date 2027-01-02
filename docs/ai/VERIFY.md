# 验证手册

> 从仓库根目录开始。测试、构建命令在 `v1/` 内运行，独立脚本也可从仓库根目录运行。

## 1. 一次性准备

```bash
cd v1
npm ci
npm run setup:tests
npx playwright install chromium webkit
```

前置：Node ≥ 22（当前 26.14.0）。数据、闯关和应用测试各有独立依赖，由 `npm run setup:tests` 安装。

## 2. 必跑门槛

```bash
cd v1
npm test
```

期望尾部：

```text
ℹ tests 23   ℹ pass 23   ℹ fail 0     # 契约
ℹ tests 94   ℹ pass 94   ℹ fail 0     # 数据
ℹ tests 91   ℹ pass 91   ℹ fail 0     # 闯关
ℹ tests 195  ℹ pass 195   ℹ fail 0     # 应用（乐理）
```

```bash
npx playwright test
```

期望：`192 passed`（业务 12、模考复盘 5、查找 3、琴房 10、换课 2、答疑 4、小票 2、配乐 4、来信 3、听辨 5、琴键 3、排练 4、听鼓接力 4、回顾 4、练习单 2、掌握度 3、导入 3、谱例 7、修订 5、续答 2、结算 2、备份 5、视唱练耳 10、输入 10、输出 8、播放 8、浮光 2、双端 8、无障碍 8、窄屏 20、离线与手机模式 23、视唱地图 1）。首次会自动起 dev server（127.0.0.1:5174）。

```bash
npm run build
```

期望：`tsc` 无输出 + `✓ built in …`。乐理首屏 JS gzip 应不超过 140 kB（ADR-014）。

视唱练耳可单跑 `npx playwright test ear.spec.ts`。核对 320px、1366px 同屏操作、切谱停音、触屏和键盘跟打、连发过滤、长音提前松开、单次结算与音频渲染。手动试听可打开 `/ear#rhythm`，点鼓试音，再播放示范或开始。

## 3. 离线/PWA 验证

复盘专项可运行 `npx playwright test e2e/mock-study.spec.ts`。用已知答卷核查不同屏宽的按章复盘、缺图保护、键盘重练、换题、答题前撤销换卷和跨标签页的练习单保护。成绩与重练分开核对。

在 `v1/` 运行 `npx playwright test e2e/offline.spec.ts` 可单独复跑 23 条离线与手机模式用例。它们自动构建生产包并在本机空闲端口启动预览，等 SW 接管、激活且首屏资源写入缓存后断网重载，检查首页、知识点树、音程题谱例、订正后的来信和配乐、浮光与 `/ear` 的 Verovio 引擎。另测分包清单、缺资源重试、更新中断、隔天回顾、听辨、纪念卡与普通 HTTP 备份恢复。

```bash
node v1/scripts/check-offline.mjs
```

脚本启动独立的生产预览，等离线准备完成后断开网络。检查首页、关卡题面、所有谱例和场景图。首次进入琴房后，预览海港音乐厅、安排特别课并刷新。最后分别直达报告、错题本、题库导入和模拟卷。

```text
offline scores: 12/12
offline quiz image: true
offline atlas images: 12/12
offline ocean images: 3/3
offline studio images: 18/18
offline studio: portrait and saved lesson
offline ferry: both endings and reveal
offline theory pages: 4/4
```

缓存条目数随构建分包变化，按实际文件能否解码与页面能否使用判断。刚构建完成可加 `--skip-build` 复用本次产物。

排查失败时可以按下列顺序检查。

- `sw: none` → 用了 dev server 或没重新 build；SW 只在生产注册
- 首页空白但 HTML 返回 200 → 静态资源没进缓存，检查 SW 的 `verify-offline`、`cache-urls` 消息与 `ignoreVary`
- 琴房离线回归包括 18 张 WebP 解码、海港音乐厅预览、特别课排课和刷新。
- 某张谱例无法离线解码时，核对 `sw.js` 里的文件名和发布目录中的 SVG。

### 看谱、修订与换课

- 在 `v1/` 执行 `npm run test:e2e -- e2e/notation.spec.ts e2e/score-repair.spec.ts e2e/reschedule.spec.ts`。手动断网前先完成生产缓存，检查闯关、复习、模拟卷和答疑的大图。方向键、Home、End 移动画面，0 还原，Esc 返回原题。
- 用单独的临时浏览器测试旧自编题。题图未加载时字母键不作答。已失效的文件名不发起网络请求，按题选图、预览和另存。关卡有两道错题且只有一道缺图时，另一道可以订正。
- 先排特别课，再从另一标签页移除对应自编关卡。换课前撤销删除应恢复原课。确认换课后再恢复原关，不改当天已确认的新课。原单达标时仍能交付，交付后回执金额固定。

### 进度、答疑与声音中断

- 在 `v1/` 执行 `npx playwright test e2e/settlement.spec.ts e2e/recovery.spec.ts e2e/mastery.spec.ts`。核对复制标签页结算、模考重存、预览合并、跨页清空，以及 26/29 与 27/30 的掌握边界。
- 执行 `npx playwright test e2e/finder.spec.ts e2e/worksheet.spec.ts e2e/keys.spec.ts e2e/after-class.spec.ts`。检查查找与返回、下载题面不带答案、缺谱禁用输出、琴键补三音和交付后答疑。课堂中按 Escape 先退出声音示范，再按一次回到学员卡。
- 执行 `npx playwright test e2e/input.spec.ts e2e/output.spec.ts e2e/playback.spec.ts`。模拟输入与受控时钟用于检查迟到授权、中断释放、设备无响应和重试。需要实机复核首次发声、麦克风授权与节奏手感。测试不取用真实录音。

### 备课和配乐回归

- 新存档只打开首页时不写课表。点今日一练，确认学员姓名与交付条件，答两题返回再续答。整关 4/5 可以回店交付，刷新后不能重复领取。已有课表、特别课不能改排，专项订正不抵订单。
- 从琴房打开《末班渡轮》。中途停止不算听完，连听后才可投票。降低 E 试听，变更到 G 后检查只变动一个音。两版 WAV 应为 12 秒双声道，前 9 秒相同，末 3 秒不同。回店时核对订单与进度。
- 在正式构建完成首次缓存后断网，首次进入委托，勾选「只听末 3 秒」连听并揭晓。

### 小汐来信回归

- 用空白测试存档练 D-01，第一题选错，其余答对。去错题本，点「只练错题」，订正后点「完成复习」。确认只显示一封，不自动播放。只订正增三和弦或转位时不应出现。
- 通过来信进入，默认只听结尾，可切回全片。主动连听、投票、改编、试一题。首次答对与看过提示后答对要区分，返回原学习区域后核对存档没有额外变化。
- 整关重练可触发短笺，跳过后键盘焦点移到下一关。若有关联订单，优先显示交付。回店后只可交付一次。
- 在 `v1/` 执行 `npm run test:e2e -- e2e/ferry-letter.spec.ts e2e/offline.spec.ts`。单文件另按[试玩验证说明](../../v1/tools/ferry-preview/README.md)检查，示例成绩随页面重置。

### 小汐表情回归

- 进入新琴房，点小汐连续聊天。五种表情应依次可见，帽子、发夹和手记保持原位。摸猫时她应开心，交互不写入进度。
- 排特别课后刷新应保持专注。整关未达标回店时，她会陪学员找难点。有其他订单可交时优先提示交付。
- 首次交付同时得到手记礼物和来信，先显示开心和礼物。下一次只收到信时显示惊喜。
- 离线端到端测试模拟 Pages 的 HTML 地址跳转。缓存准备好后断网首次进入琴房、报告、浮光和视唱练耳，均应显示对应内容。

### 解压后实测和离线材料

用 `bash v1/packaging/build-software-zip.sh` 打包，解压后从软件目录运行 `python3 -B serve.py --no-open --port 5374`。另开终端在仓库根目录执行。切换到 `node serve.mjs --no-open --port 5375` 时相应调整端口。

```bash
node v1/scripts/check-installed.mjs http://127.0.0.1:5374
node v1/scripts/capture-study.mjs http://127.0.0.1:5374 "release/本地预览/界面预览"
node v1/scripts/capture-study.mjs http://127.0.0.1:5374 docs/screens --github
```

- 两种浏览器使用临时上下文，只访问首页后等离线准备完成，再模拟断网。依次检查视唱地图、练习重载、练耳、浮光、听辨、节奏排练、五位题码听写、纪念卡、模考续答及备份合并。脚本只接受本机地址。截图脚本模拟两天练习，传目录时生成 26 个场景的两套截图，不传目录时更新 `v1/tests/screenshots/` 中 8 张重点图。
- `--github` 把 390 × 844 和 1366 × 850 视口的截图直接写成 JPEG，供 [GitHub 画册](../screens/README.md)和试玩包使用。省略此参数时按 390 × 844 和 1366 × 768 输出 PNG。画册、首页和更新日志中的进度均为临时样例。
- 测试听鼓接力时，在「我的琴房 → 节奏排练 → 听鼓接力」点「输入题码」。示例 `2-058-1` 对应先停再敲、敲一下、均分两下、均分两下。可分别试一次中途停止、完整听题和只看文字，核对错处与第一稿回听。单测遍历 891 种卡片组合与 40,095 种单个数字替换。
- 单独按[试玩构建与验收](../../v1/tools/ferry-preview/README.md)检查两个单文件、解压后的试玩包与画册，按[内容复核](../../v1/tools/content-review/README.md)检查校对页。这些检查不计入常规 E2E 数。
- 真机仍需相同 Wi-Fi 下扫码，用系统浏览器试听首次发声、慢放、耳机延迟、锁屏与切后台停声，并测试 PNG、WAV、备份下载和重新导入。手机访问局域网 HTTP 时保持电脑运行。

## 4. 截图刷新

```bash
node v1/scripts/screenshots.mjs
# 仅重拍小汐来信和换题的四张截图
node v1/scripts/screenshots.mjs --ferry-only
```

脚本默认使用或启动端口 5177 上的开发服务器。也可以传入已经运行的开发或预览地址。共重拍 26 张图，包括首页、知识点树、琴房、小汐来信与换题、谱例、错题、模考、报告、视唱与节奏游戏。带有作答记录的截图标注示例数据。比赛材料的同名图片取自 `v1/tests/screenshots/`。

### 全关卡布局巡检

保持生产预览运行，在 `v1/` 执行下面的命令。将 4173 换成实际预览端口。

```bash
node scripts/check-theory-layout.mjs http://127.0.0.1:4173 chromium --all
node scripts/check-theory-layout.mjs http://127.0.0.1:4173 webkit --all
```

脚本使用独立浏览器上下文，分别以 320×700、390×844、1366×768 访问 40 关，检查 A / B 示范、谱例解码、按钮可点击、长文显示、选项反馈与结算。去掉 `--all` 可只跑概念和首题。浏览器模拟不能验证真机麦克风、手感或屏幕阅读器。

## 5. 手工验收（演示前 5 分钟）

1. `npm run dev`，浏览器 390×844
2. 首页 →「今日一练」→ 答 5 题（故意错一题）→ 结算看星级/练习点/解析
3. 结算点「下一关」能进下一知识点；点「错题已记录」能看到刚错的题
4. 首页「查看学习报告」→ 有掌握度、最弱建议、模拟考入口
5. `/theory/mock` 开始 → 答 2 题 → 刷新 → 看到「已恢复上次未交卷的作答」
6. `/theory/import` 粘贴模板 → 校验 → 导入 → 首页对应章节出现该关
7. `npm run build` 后用 preview 打开，复查一遍并断网试首页

## 6. 提交前检查单

- [ ] `npm test` 403 项全过
- [ ] 动过页面/路由：`npx playwright test` 192 项全过
- [ ] `npm run build` 通过
- [ ] 数字与文档一致（知识点数、题量、测试数、`MOCK_TOTAL`）
- [ ] 截图已更新（若视觉变化）
- [ ] `docs/ai/STATUS.md` 的 HEAD 与测试数已更新

## 改内容或测试后的数字自检

1. 从 `THEORY_LEVELS` 核对关卡数和各关题量，从 `mock.ts` 的 `MOCK_TOTAL` 核对卷长。单测数取 `npm test` 四组通过数之和，E2E 数取 Playwright 实际通过数。
2. 在仓库根目录运行下列命令，查找曾使用过的数字。下一轮改动时，把本轮将被替换的数字也加入搜索式。

```bash
rg -ni -g '*.{md,ts,tsx,mjs}' \
  -e '10\s*个?知识点|50\s*(道|个)?题|20\s*题模拟|模(拟卷|考).{0,8}20\s*题' \
  -e '306\s*项?单测|81\s*(项|条|passed|E2E)|300\s*项?单测|77\s*(项|条|passed|E2E)|238|239|15\s*(项|条|passed|E2E)|Playwright\D{0,8}15\b' \
  HANDOFF.md AGENTS.md README.md docs/ai v1/docs/competition v1/apps/web/src/theory v1/tests/app v1/e2e
```

3. 逐条判断数字指的是当前总量、历史验收还是本批增量。例如「新增 50 题」仍然成立。逐项核对 `HANDOFF.md` 的「一句话现状」「已经交付的东西」「第一天建议这么做」「验收口径」，再核对 README、任务板、状态页、比赛材料及页面文案。首页章节和知识点数量继续从代码计算。
