# T2 谱例题面补齐

- 优先级：P1 · 量级：M（1–2 天）· 状态：待验收
- 在原有 6 张 SVG 的基础上新增 6 张。每张新谱各用于一张概念卡和一道题，沿用原有关卡、题号和答案位置。

## 目标

1. 给“必须看谱才能答”的题目配图，至少覆盖：时值、拍号、音程转位、七和弦、调号、五声调式。
2. 谱面准确（音高、符干、加线、调号位置），与题干一致。
3. 谱例进 SW 预缓存列表，离线可见。

## 非目标

- 不做音频播放；不做自动生成题目图谱（继续用固定 SVG）。

## 涉及文件

- `v1/tools/theory-scores/generate.py`（`SPECS` 增加条目：MusicXML → SVG）
- `v1/tools/theory-scores/crop_svg.py`（沿用）
- `v1/apps/web/public/theory/*.svg`（产物）
- `v1/apps/web/src/theory/levels.ts`（给对应题目/概念卡加 `image`）
- `v1/apps/web/public/sw.js`（`IMAGES` 预缓存列表）
- `v1/tests/app/theory.test.mjs`（现有校验只检查文件名格式，必要时加“文件存在”断言）

## 流水线

```bash
cd v1/tools/theory-scores
python3 generate.py     # 需要 /Applications/MuseScore 4.app
python3 crop_svg.py     # 裁切 → ../../apps/web/public/theory/*.svg
```

- 改谱只改 `generate.py` 的 `SPECS`，重跑两步
- 依赖：MuseScore 4、`rsvg-convert`、Pillow；机器上没有 MuseScore 时，找用户要环境，不要手画近似谱

## 已配谱例

| 用于 | 内容 |
|---|---|
| A-02 时值 | 4/4 一小节，附点二分音符加四分音符，对应原题的三拍时值 |
| B-01 拍号 | 6/8 与 3/4 各一小节，八分音符按 3+3 和 2+2+2 连杠，每组起音有重音记号 |
| C-02 转位 | C–E 与 E–C 对照（同一谱表两小节） |
| D-02 七和弦 | C 大调 G7 原位 + 一转位 |
| E-02 调号 | 三个升号（A 大调）与两个降号（降 B 大调）谱号行 |
| E-03 五声 | C 宫五声调式音阶 |

## 验收标准

- [x] 六张新谱均为白底黑谱。390px 断网逐页核对概念页与对应题目，均可完整显示。
- [ ] 至少一位音乐专业同学复核谱面与题干（音名、八度、升降号、节拍分组）。
- [x] `levels.ts` 里引用的谱例均有对应文件，242 项单测/集成与 16 项 E2E 通过。
- [x] `sw.js` 预缓存新图。离线检查实测缓存 19 项，全部 12 张 SVG 成功解码。
- [x] 390px 截图已更新：[C-02 概念页](../../../v1/tests/screenshots/theory-score-concept.png)、[C-02 读谱题](../../../v1/tests/screenshots/theory-score-question.png)。

## 验证命令

```bash
cd v1
npm test
npx playwright test
npm run build
node scripts/check-offline.mjs
node scripts/screenshots.mjs
```

## 风险

- MuseScore 导出尺寸/留白不稳定：裁切脚本要复查边界
- 谱例错一个升降号就是教学事故：宁可不上图，也不上“大概对”的谱
