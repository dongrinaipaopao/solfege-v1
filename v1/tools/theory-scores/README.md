# 乐理关卡谱面

用 MuseScore 4 排版，导出 SVG 后裁掉页边空白，发布到 `apps/web/public/theory/`。

```bash
python3 generate.py   # MusicXML -> SVG（调用 /Applications/MuseScore 4.app）
python3 crop_svg.py   # SVG 裁切 -> ../../apps/web/public/theory/*.svg
```

- 改谱：编辑 `generate.py` 里的 `SPECS`，重跑两步。
- 每张谱例须完整排在一页。生成脚本会检查 MuseScore 的导出页数，多于一页时先调整谱面布局，再裁切。
- 依赖：MuseScore 4、`rsvg-convert`、Python Pillow。
- 输出不提交中间 PNG；只保留 MusicXML、脚本和最终 SVG。
