# 金种子参赛包 · 工作索引

> 截止：2026-12-31。当前版本：v1.0 试玩（40 关 / 200 题 + 40 题模拟卷 + 海边琴房（学员订单、特别课、设施布置、来信与窗边合奏） + 错题本 + 学习报告 + 题库导入）。
> 本目录是**素材与脚本**，不是最终提交件；提交前按比赛通知替换占位内容。
> 全仓库资料索引见 [`docs/README.md`](../../../docs/README.md)。

## 本地试玩补充画面（2026-12-29）

以下为生产构建在浏览器模拟视口中的截图。作答和课表均为演示记录，不用于说明实际学习效果。正式试用时请用空白浏览器和固定版本，记录使用的版本及设备。

| 场景 | 手机视口 | 电脑视口 |
|---|---|---|
| 概念卡听示范 | [手机](../../tests/screenshots/demo-390.png) | [电脑](../../tests/screenshots/demo-1366.png) |
| 三轮听辨 | [手机](../../tests/screenshots/listen-390.png) | [电脑](../../tests/screenshots/listen-1366.png) |
| 订正后回顾 | [手机](../../tests/screenshots/revisit-390.png) | [电脑](../../tests/screenshots/revisit-1366.png) |
| 交付后的小票 | [手机](../../tests/screenshots/ledger-390.png) | [电脑](../../tests/screenshots/ledger-1366.png) |

[组内离线试玩](../../tools/ferry-preview/README.md)供展示和体验，刷新重置。内部校对稿带登记答案，单独保管。新增声音、题目和教学表达均待教师复核。

## 文件

| 文件 | 用途 | 状态 |
|---|---|---|
| `demo-script.md` | 3 分钟演示视频脚本 + 分镜 | 可用 |
| `bp-outline.md` | 商业计划书 10 页大纲与内容草稿 | 可用，数据待核 |
| `one-pager.md` | 报名表/项目简介一页纸 | 可用 |
| `qa.md` | 路演答辩 Q&A | 可用 |
| `user-test-plan.md` | 10–20 人试用流程、问卷与分析口径 | 可用 |
| `pre-post-quiz.md` | A/B 平行前测后测卷（含答案） | 可用 |
| `pilot-template.csv` | 试用数据登记表 | 可用 |
| `screenshots/` | 演示截图（取自 `tests/screenshots/`） | 已有 |

## 还缺的外部输入

- [ ] 比赛通知与评分表（决定 BP 和 PPT 的权重）
- [ ] 提交清单（项目书/视频/PPT/现场答辩）
- [ ] 团队名单、指导老师、学校抬头
- [ ] 10–20 名艺考生试用数据（前后测、完成率、证言）
- [ ] 美术同学的第一版视觉（可选，不影响提交）

## 演示环境

```bash
cd v1 && npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
# 在演示电脑打开 http://127.0.0.1:4173/
```

先联网打开生产预览，等离线准备完成，再断网刷新验证。开发模式不注册离线服务。手机演示可用已部署的 HTTPS 站点，进度保存在各自浏览器。

建议用电脑演示 [首页](screenshots/home-1366.png)、[谱例与键盘作答](screenshots/quiz-1366.png)、[模拟卷答题卡](screenshots/mock-1366.png) 和 [学习报告](screenshots/report-1366.png)，再展示 [手机首页](screenshots/home-390.png) 与折叠答题卡。截图中的作答和报告数据仅为示例。

## 新版练习路径

- 从[手机主菜单](screenshots/home-390.png)查看[全部 40 关](screenshots/theory-home.png)，进入[音程概念卡](../../tests/screenshots/theory-score-concept.png)和[谱例题](screenshots/theory-score-question.png)。演示[自编题导入后按章归类](../../tests/screenshots/theory-list-imported.png)。
- 展示[电脑琴房](../../tests/screenshots/studio-1366.png)或[手机琴房](../../tests/screenshots/studio-390.png)，从学员订单进入备课。答对 4/5 后可[回店交付](../../../docs/art/ref/s3-delivery.png)，也可[预览其他房型](../../../docs/art/ref/s3-preview.png)。
- 两人演示可以从「我的琴房 → 节奏排练 → 听鼓接力」进入。[排两小节](../../../docs/screens/relay-1366.jpg)，点「传给同学」，让另一位同学听完再填。异地可[分享题卡](../../../docs/screens/relay-invite-390.jpg)。不联网、不记分。
- 在[错题本](../../tests/screenshots/theory-review.png)订正，再到[手机报告](screenshots/theory-report.png)查看七天练习情况。模拟卷可以展示[开考](../../tests/screenshots/theory-mock-intro.png)、[选答](screenshots/theory-mock-quiz.png)和[交卷复盘](../../../docs/screens/mock-study-1366.jpg)与[按章重练](../../../docs/screens/mock-retry-390.jpg)。
- [手机视唱](../../tests/screenshots/ear-practice-390.png)可以先听整条。跟随符头上的蓝色光圈和唱名练习，试听无需麦克风。

上述截图展示操作过程。练习记录与分数均为示例，角色和场景为 AI 辅助制作的试玩美术，详见[素材记录](../../../docs/art/site-art.md)。

## 已生成的演示素材

- [节奏跟打录屏（含鼓声）](rhythm-demo.mp4) 约 9 秒，浏览器自动跟打示例。分数仅展示交互，未用于用户试验。
- [电脑端节奏](../../tests/screenshots/rhythm-1366.png) · [手机端节奏](../../tests/screenshots/rhythm-390.png) · [电脑端视唱](../../tests/screenshots/ear-practice-1366.png)
- 选择「跟谱敲」，用[附点节奏](../../tests/screenshots/rhythm-dotted-1366.png)演示一拍半，用[空拍练习](../../tests/screenshots/rhythm-half-390.png)演示两拍。线尾进环时松手，再敲下一音。
- [浮光电脑端](../../tests/screenshots/pelagia-1366.png) · [浮光手机端](../../tests/screenshots/pelagia-390.png)。从首页或视唱练耳打开「浮光」，依次按 A D G H，停一秒听水母回奏。手机上可直接点琴键或在水中滑奏。
- 本机预览可打开 [节奏练习](http://127.0.0.1:4173/ear#rhythm)。先试敲鼓面，再播放示范。默认「跟谱敲」按谱面音符起点敲，热身曲的八分音符逐个敲、末尾二分音符按住两拍到线尾；切到「打拍子」则每拍敲一次（100 BPM 时每 600 毫秒一下，连敲 8 拍）。谱下和轨道用金线标出二分音符的 2 拍，附点四分音符的 1.5 拍由 1 拍金线和半拍橙线组成。

- `v1/tests/videos/theory-demo.mp4`：旧版约 40 秒的脚本录制（选关 → 答错 → 结算 → 错题本 → 琴房 → 导入）。
- 重新录制：`cd v1 && node scripts/record-demo.mjs`（会自动起 dev server，需要完整 ffmpeg 才转 mp4）。
