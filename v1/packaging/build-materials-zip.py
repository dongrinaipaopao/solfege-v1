#!/usr/bin/env python3
"""从当前工作区组装资料包。只依赖 Python 标准库，可在解压后的目录再次执行。"""
import hashlib
import os
import shutil
import subprocess
import tempfile
from datetime import date
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "release"
# 仅遍历项目资料目录，保留 dist、测试录屏、未提交的主题与打包文件。
FOLDERS = (".github/workflows", "docs", "scores", "src", "test", "tools", "v1", "vendor")
SKIP = {"node_modules", "__pycache__", "playwright-report", "test-results", "coverage", "release"}
SUFFIXES = set("""
.bat .cjs .command .css .csv .gif .html .js .json .md .mjs .mp4 .musicxml .png
.py .sh .sql .svg .ts .tsx .webm .webmanifest .webp .yml
""".split())


def sources():
    for pattern in ("*.md", "preview*.png", "preview*.gif", "index.html", "build.mjs", ".gitignore"):
        for path in ROOT.glob(pattern):
            if path.name.startswith(".") and path.name != ".gitignore":
                continue
            if path.is_file() and not path.is_symlink():
                yield path
    for folder in FOLDERS:
        base = ROOT / folder
        if not base.is_dir() or base.is_symlink():
            raise SystemExit(f"资料目录缺失或为符号链接 {base}")
        for current, dirs, files in os.walk(base):
            dirs[:] = [d for d in dirs if not d.startswith(".") and d not in SKIP]
            for name in files:
                path = Path(current) / name
                if name != ".gitignore" and (name.startswith(".") or path.suffix not in SUFFIXES):
                    continue
                if path.is_file() and not path.is_symlink():
                    yield path


def instructions(stamp):
    version = "工作区快照"
    if (ROOT / ".git").exists() and shutil.which("git"):
        rev = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, text=True)
        version += f"，基于 `{rev.strip()}`，包含本地未提交文件"
    return f"""# 乐理闯关 · 资料包

{stamp} · {version}。包内保留生产构建、源码、测试、截图、录屏和打包工具。

## 用电脑或手机试用

有同日期的《乐理闯关-软件-{stamp}.zip》时，解压软件包，按[使用说明](v1/packaging/local/使用说明.md)启动。
只有资料包时，在当前目录执行以下命令即可用已有构建生成软件包，无需重新安装项目依赖。

```bash
STAMP={stamp} SKIP_BUILD=1 ./v1/packaging/build-software-zip.sh
```

macOS 上打开 `release/乐理闯关-软件-{stamp}/`，双击「启动-乐理闯关（手机版·Mac）.command」。
手机连同一 Wi-Fi，扫码或输入终端里的手机地址。电脑须保持唤醒并运行服务。
局域网 HTTP 模式不支持手机离线练习。两端进度各自保存，在学习报告里用 JSON 备份迁移。

## 接手项目

- [资料总览](docs/README.md)列出产品数字、风险、海洋主题预览和旧版素材。
- [项目入口](AGENTS.md) → [交接单](HANDOFF.md) → [任务板](docs/ai/TASKS.md) → [验收记录](docs/ai/STATUS.md)。
- [打包手册](v1/packaging/README.md)介绍两种压缩包和校验方法。
- [比赛材料](v1/docs/competition/README.md)和[抖音推广方案](docs/marketing/douyin-plan.md)含计划和示例，不能当作真实试用结果。
- [题库初审](v1/docs/reviews/theory-bank-audit.md)列出 13 项优先修订。复核前避免用相关关卡和随机模拟卷做正式测评或宣传。

## 本地开发与验证

在解压目录执行。依赖、浏览器缓存、Git 历史及测试报告均未打入包中。

```bash
cd v1
npm ci
npm run setup:tests
npx playwright install chromium
npm test
npm run test:e2e
npm run build
node scripts/check-offline.mjs --skip-build
npm run dev
```

预览生产包可在 `v1/` 运行 `npm run preview`，用浏览器打开终端给出的本机地址。

## 核对文件

解压后先在资料包根目录运行 `shasum -a 256 -c 校验.sha256`。文件清单记录每份资料的字节数，
校验范围还包括清单本身。
"""


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    stamp = date.fromisoformat(os.environ.get("STAMP", date.today().isoformat())).isoformat()
    name = f"乐理闯关-资料包-{stamp}"
    if os.environ.get("SKIP_BUILD") != "1":
        subprocess.run(["npm", "run", "build"], cwd=ROOT / "v1", check=True)
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT, prefix=".materials.") as tmp:
        stage = Path(tmp) / name
        archive = Path(tmp) / f"{name}.zip"
        for path in sources():
            dest = stage / path.relative_to(ROOT)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)
            dest.chmod(0o755 if path.stat().st_mode & 0o111 else 0o644)
        for required in ("v1/apps/web/dist/index.html", "docs/README.md", "v1/packaging/local/qr.py",
                         "v1/packaging/build-software-zip.sh", "v1/packaging/local/使用说明.md"):
            if not (stage / required).is_file():
                raise SystemExit(f"缺少 {required}")
        (stage / "打包说明.md").write_text(instructions(stamp), encoding="utf-8")
        paths = sorted(p.relative_to(stage).as_posix() for p in stage.rglob("*") if p.is_file())
        listing = f"# 文件清单 · {len(paths)} 个文件（不含本清单与校验文件）\n# 字节数\t相对路径\n"
        listing += "".join(f"{(stage / p).stat().st_size}\t{p}\n" for p in paths)
        (stage / "文件清单.txt").write_text(listing, encoding="utf-8")
        sums = {p: digest(stage / p) for p in [*paths, "文件清单.txt"]}
        manifest = "".join(f"{sha}  ./{p}\n" for p, sha in sums.items())
        (stage / "校验.sha256").write_text(manifest, encoding="utf-8")
        sums["校验.sha256"] = digest(stage / "校验.sha256")
        with ZipFile(archive, "w", ZIP_DEFLATED) as bundle:
            for p in sums:
                bundle.write(stage / p, f"{name}/{p}")
        with ZipFile(archive) as bundle:
            for p, sha in sums.items():
                if hashlib.sha256(bundle.read(f"{name}/{p}")).hexdigest() != sha:
                    raise SystemExit(f"校验失败 {p}")
        if (OUT / name).exists():
            (OUT / name).rename(Path(tmp) / "previous")
        stage.rename(OUT / name)
        archive.replace(OUT / archive.name)
    final = OUT / archive.name
    print(f"复验通过，共 {len(sums)} 个文件")
    print(f"{digest(final)}  {final}")


if __name__ == "__main__":
    main()
