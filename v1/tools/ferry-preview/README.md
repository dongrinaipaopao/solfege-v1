# 海边琴房与小汐来信 · 单文件试玩

解压后用电脑浏览器打开 HTML，允许 JavaScript。无需安装、登录或联网。两版共用主应用的内置题库、关卡、错题本与配乐。试玩与正式学习记录分开，页面刷新或关闭时丢弃进度。想保留作品，请先下载文件。聊天软件的文件预览可能无法执行脚本。

| 版本 | 初始状态 | 建议先试 |
|---|---|---|
| 海边琴房（`--studio`） | 空进度，按需载入示例 | 选关、听辨、备课交付、纪念卡、回顾、报告、模拟卷 |
| 小汐来信（默认） | 一道 D-01 示例错题 | 订正后读信、对比两个结尾、改编、下载 WAV、换一题 |

## 海边琴房

- 进「我的琴房」，找一位学员，点「去备课」。概念卡可「听示范」。同一天答对至少 4/5 后回琴房交付，核对课后小票、生成纪念卡并保存 PNG。试玩纪念卡带标记。
- 从试玩首页点「听辨三轮」。可按章听，听完再选，结束后还能重听。听辨不录音，不影响成绩或订单。
- 需要查看隔天回顾时，在试玩首页点「载入示例进度」。已有试玩进度时会提示替换。示例含两次闯关和一次订正，今天可回顾一题音程，另有一道三和弦错题可触发来信。点「重置试玩」并确认或刷新，回到空进度。

## 小汐来信

1. 点「从错题开始」，在错题本点「只练错题」。答对后完成复习。没答对可回列表再练。
2. 小汐来信可以跳过，也可以从「去听两个结尾」进入《末班渡轮》。主动播放才会响。可选听完整的 12 秒短片。
3. 选喜欢的结尾，试着改一个音。可以试听、撤销、导出 WAV、请同伴盲听或换一组音再试。首答和提示后订正只在当前委托里显示。
4. 顶部「选关」可进全部 40 关，点「重置示例」或刷新会恢复初始状态。

## 构建与验证

在仓库根目录执行，依赖沿用项目的 Vite、React 与 Playwright。检查需要 Chromium 和 WebKit。

```bash
node v1/tools/ferry-preview/build.mjs
node v1/tools/ferry-preview/check.mjs
node v1/tools/ferry-preview/build.mjs --studio
node v1/tools/ferry-preview/check.mjs --studio

# 全关模式对照应用测试刚编译的题库
(cd v1 && npm run test:app)
node v1/tools/ferry-preview/check.mjs --all-levels
node v1/tools/ferry-preview/check.mjs --studio --all-levels
```

默认输出到 `release/小汐来信-离线试玩.html` 或 `release/海边琴房-离线试玩.html`。两个脚本都接受自定义 HTML 路径，指定相同的模式和路径即可。基础模式禁网并拦截浏览器存储访问，检查两条主流程、下载及刷新重置。全关模式另在两个引擎中分别走遍 40 关，核对 200 个登记答案、谱例、反馈和结算。音乐与题目正确性仍需教师复核，见[内部校对稿](../content-review/README.md)。

## 与完整软件包的区别

- 要长期保存进度、备份、导入题库、使用视唱练耳和浮光，请用完整软件包。单文件的报告不提供导入备份或清空真实记录的入口。
- 构建时把学习记录和草稿指向内存，使用 MemoryRouter，资源内嵌，不请求外部 API，不注册 Service Worker。原应用不引用试玩入口。
- 这两份文件预先展示角色和委托。测量能否自行发现入口时，请使用约定的固定版本和空白浏览器，避免提前展示这两份文件。

## 组内试玩包与画册

在仓库根目录执行。将地址换成已启动的本机生产包。Python 3 只用标准库。可按上述步骤先对两份文件运行 `check.mjs --all-levels`，综合版加 `--studio`。

```bash
OUT="release/本地预览"
node v1/tools/ferry-preview/build.mjs --studio "$OUT/01 海边琴房-打开即玩.html"
node v1/tools/ferry-preview/build.mjs "$OUT/02 小汐来信-打开即玩.html"
node v1/scripts/capture-study.mjs http://127.0.0.1:5374 "$OUT/界面预览"
python3 v1/tools/ferry-preview/pack.py "$OUT" "release/组内试玩.zip"
node v1/tools/ferry-preview/check-gallery.mjs "$OUT"
```

`pack.py` 把封面和图标内嵌进「00 从这里开始.html」，只打包入口、说明、两份试玩和 26 张截图。内部复核页含答案，排除在组内包之外。解压后也请将 `check-gallery.mjs` 的参数改为解压得到的「海边琴房」目录再检查一次。画册可左右翻页、按主题跳转、点图放大，在小屏幕切换手机和电脑图。不要单独移动 00 文件，01 和 02 可以各自独立使用。
