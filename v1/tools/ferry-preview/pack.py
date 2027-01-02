"""将已经构建的两份单文件和界面截图装入试玩包。仅列入指定文件。"""
import argparse
import base64
import os
import re
from pathlib import Path
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parent.parent / "apps/web/public"
SCENES = ("room", "home", "offline-pack", "finder", "lesson", "reader", "demo", "after-class", "ledger", "card",
          "listen", "listen-round", "keys", "rehearsal", "relay", "relay-invite", "relay-check",
          "mock-study", "mock-retry", "sheet", "revisit", "letter", "ferry", "report", "forecast", "import")
PLAY = ("01 海边琴房-打开即玩.html", "02 小汐来信-打开即玩.html")
START = "00 从这里开始.html"
GUIDE = "先读我.txt"


def image(name, mime):
    data = base64.b64encode((PUBLIC / name).read_bytes()).decode("ascii")
    return f"data:image/{mime};base64,{data}"


def pack(folder, output):
    # 同一画册只取一套。可直接用浏览器导出的 JPEG 减少手机传输量。
    ext = "jpg" if (folder / "界面预览" / "room-390.jpg").is_file() else "png"
    shots = [f"界面预览/{name}-{width}.{ext}" for name in SCENES for width in (390, 1366)]
    for name in [*PLAY, *shots]:
        path = folder / name
        if not path.is_file() or path.is_symlink() or path.stat().st_size == 0:
            raise ValueError(f"请先生成 {name}")
    page = (HERE / "gallery.html").read_text(encoding="utf-8")
    if tuple(re.findall(r"^  \['([a-z-]+)',", page, re.MULTILINE)) != SCENES:
        raise ValueError("画册目录与截图清单不一致")
    (folder / START).write_text(page.replace("__ICON__", image("icon.svg", "svg+xml"))
                              .replace("__TOTAL__", str(len(SCENES)))
                              .replace("__SHOT_EXT__", ext)
                              .replace("__COVER__", image("studio/xiaoxi-revisit.webp", "webp")), encoding="utf-8")
    (folder / GUIDE).write_bytes((HERE / "guide.txt").read_text(encoding="utf-8").encode("utf-8-sig"))
    files = [GUIDE, START, *PLAY, *shots]
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as staging:
        archive = Path(staging) / "preview.zip"
        with ZipFile(archive, "w", ZIP_DEFLATED, compresslevel=6) as writer:
            for name in files:
                writer.write(folder / name, "海边琴房/" + name)
        with ZipFile(archive) as check:
            bad = check.testzip()
            if bad:
                raise ValueError(f"校验失败 {bad}")
        os.replace(archive, output)
    print(f"✓ {output} · {len(files)} 个文件 · {output.stat().st_size / 1048576:.2f} MiB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="含 01、02 和界面预览的目录")
    parser.add_argument("output", type=Path, help="输出的 ZIP 文件")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".zip":
        parser.error("请指定 .zip 文件名")
    pack(args.folder.resolve(), args.output.resolve())
