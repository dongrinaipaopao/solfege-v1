#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."

TSC_BIN="${TSC_BIN:-}"
if [ -z "$TSC_BIN" ]; then
  for candidate in ./node_modules/.bin/tsc ./tests/app/node_modules/.bin/tsc; do
    if [ -x "$candidate" ]; then
      TSC_BIN="$candidate"
      break
    fi
  done
fi
if [ -z "$TSC_BIN" ] || [ ! -x "$TSC_BIN" ]; then
  echo "找不到 TypeScript（${TSC_BIN:-未设置}）。请先在 v1 安装依赖。" >&2
  exit 1
fi

for dep in jsdom fake-indexeddb; do
  if ! (cd tests/app && node --input-type=module -e "await import('$dep')" >/dev/null 2>&1); then
    echo "找不到 $dep。请在 v1 执行：npm install --prefix tests/app --no-audit --no-fund" >&2
    exit 1
  fi
done

"$TSC_BIN" -p tests/app/tsconfig.json
mkdir -p tests/app/.build
printf '%s\n' '{"type":"module"}' > tests/app/.build/package.json

node --import ./tests/app/support/register.mjs --test tests/app/*.test.mjs
