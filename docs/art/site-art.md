# 海边练习室美术记录

[电脑首页](../../v1/tests/screenshots/home-1366.png) · [手机首页](../../v1/tests/screenshots/home-390.png) · [关卡谱例](../../v1/tests/screenshots/theory-score-concept.png) · [视唱](../../v1/tests/screenshots/ear-practice-390.png) · [报告](../../v1/tests/screenshots/report-1366.png)

## 图形与署名

U2 试玩使用内置 imagegen 生成的插画，网页内使用 WebP。以下是按成图整理的提示摘要。音乐符号、五线谱与选项仍由教材数据、谱例文件或排谱引擎提供。背景中的装饰图案不承担教学含义。

所有文件在 [v1/apps/web/public/atlas/](../../v1/apps/web/public/atlas/)。共 12 个文件，合计约 2.02 MB。网页直接排版中文标题、进度、按钮和标签。

| 文件 | 像素 | 用途与画面 |
|---|---|---|
| `voyage.webp` | 1872 × 624 | 今日一练。白鲸穿出海面，金色音符、帆船和海岸通向远处，左侧留深色天空。 |
| `notation.webp` | 1440 × 555 | A 章记谱。晴日海岬与灯塔。 |
| `rhythm.webp` | 1440 × 555 | B 章节奏。黄昏海港的金色钟楼。 |
| `interval.webp` | 1440 × 555 | C 章音程。悬桥跨过淡紫色的海湾。 |
| `chord.webp` | 1440 × 555 | D 章和弦。玫瑰色晚霞和三角钢琴。 |
| `mode.webp` | 1440 × 555 | E 章调式。极光与海边观星台。 |
| `exam.webp` | 1440 × 480 | 模拟卷。拱廊里的白色钢琴。 |
| `review.webp` | 1440 × 480 | 错题本。窗边的小猫趴在乐谱上。 |
| `report.webp` | 1440 × 480 | 学习报告。星空下的黄铜望远镜。 |
| `tokens-0.webp` 到 `tokens-2.webp` | 各 480 × 480 | 每张有 4 × 4 个透明图标。前 40 格按 A 至 E 章排列，最后 8 格用作通用图标。 |

小汐、琴房和学员的来源另见[琴房美术记录](studio-art.md)。当前画面用于试玩，尚未接入同学的作品。同学的[约稿单](README.md)只涉及原创人物。

## 替换与检查

- 背景采用横向构图。标题位于左边，主要物体放在中间偏右。需要检查手机裁切、文字对比度和窄屏全名显示。
- [关卡图标](../../v1/apps/web/src/theory/AtlasArt.tsx)按章节与章内序号取图，每格 120 像素。自编题始终使用书包。更换时保持格线与透明边距，缩小后检查相邻格是否露出。
- 资源路径在 `public/sw.js` 中登记。更新后运行[离线与全部关卡巡检](../ai/VERIFY.md)，并用 `v1/scripts/screenshots.mjs` 刷新截图。
