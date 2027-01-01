#!/usr/bin/env bash
# 把构建产物和启动脚本打成一个「双击就能跑」的软件包。
#
#   ./v1/packaging/build-software-zip.sh            # 先构建，再打包
#   SKIP_BUILD=1 ./v1/packaging/build-software-zip.sh   # 用现有 dist 直接打包
#   STAMP=2026-12-15 ./v1/packaging/build-software-zip.sh
#
# 产出：release/乐理闯关-软件-<日期>/ 和同名 .zip（含 校验.sha256）。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
V1="$ROOT/v1"
DIST="$V1/apps/web/dist"
STAMP="${STAMP:-$(date +%F)}"
[[ "$STAMP" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "STAMP 应为 YYYY-MM-DD" >&2; exit 1; }
NAME="乐理闯关-软件-$STAMP"
OUT="$ROOT/release"

if [ "${SKIP_BUILD:-0}" != "1" ]; then
  echo "== 构建 =="
  ( cd "$V1" && npm run build )
fi

if [ ! -f "$DIST/index.html" ]; then
  echo "缺少构建产物：$DIST" >&2
  exit 1
fi

echo "== 组装 $NAME =="
mkdir -p "$OUT"
WORK="$(mktemp -d "$OUT/.software.XXXXXXXX")"
trap 'rm -rf "$WORK"' EXIT
STAGE="$WORK/$NAME"
ZIP="$WORK/$NAME.zip"
mkdir -p "$STAGE"
cp -R "$DIST" "$STAGE/app"
cp -R "$V1/packaging/local/." "$STAGE/"
cp "$ROOT/LICENSE" "$STAGE/LICENSE"
test -s "$STAGE/app/THIRD-PARTY.md" || { echo "构建缺少依赖许可清单，请重新运行 npm run build"; exit 1; }
find "$STAGE" \( -name "__pycache__" -o -name ".DS_Store" \) -prune -exec rm -rf {} +

chmod 755 "$STAGE/serve.py" "$STAGE/serve.mjs" "$STAGE"/*.command "$STAGE"/*.sh
chmod 644 "$STAGE"/*.bat "$STAGE/qr.py" "$STAGE/使用说明.md"
sed "s/2026-12-14/$STAMP/g" "$V1/packaging/local/使用说明.md" > "$STAGE/使用说明.md"

echo "== 生成校验 =="
if command -v shasum >/dev/null 2>&1; then
  SUM="shasum -a 256"
else
  SUM="sha256sum"
fi
( cd "$STAGE" && find . -type f ! -name "校验.sha256" -print0 | sort -z | xargs -0 $SUM > 校验.sha256 )

echo "== 打包 =="
( cd "$WORK" && COPYFILE_DISABLE=1 bsdtar -a -cf "$NAME.zip" "$NAME" )

echo "== 复验 =="
unzip -tq "$ZIP" >/dev/null
mkdir "$WORK/check"
( cd "$WORK/check" && unzip -q "$ZIP" && cd "$NAME" && $SUM -c 校验.sha256 >/dev/null )
echo "解压与校验通过"

if [ -d "$OUT/$NAME" ]; then mv "$OUT/$NAME" "$WORK/previous"; fi
mv "$STAGE" "$OUT/$NAME"
mv "$ZIP" "$OUT/$NAME.zip"
ls -lh "$OUT/$NAME.zip"
$SUM "$OUT/$NAME.zip"
