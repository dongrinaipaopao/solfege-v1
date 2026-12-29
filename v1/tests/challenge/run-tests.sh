#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."

# TypeScript comes from the C1 scaffold (or an explicit override).
TSC_BIN="${TSC_BIN:-}"
if [ -z "$TSC_BIN" ]; then
  for candidate in ./node_modules/.bin/tsc ./tests/challenge/node_modules/.bin/tsc; do
    if [ -x "$candidate" ]; then
      TSC_BIN="$candidate"
      break
    fi
  done
fi
if [ -z "$TSC_BIN" ] || [ ! -x "$TSC_BIN" ]; then
  echo "找不到 TypeScript（${TSC_BIN:-未设置}）。请先在 v1 安装 C1 脚手架依赖，或设置 TSC_BIN。" >&2
  exit 1
fi

if ! node --input-type=module -e "await import('react'); await import('react-dom/server')" >/dev/null 2>&1; then
  echo "找不到 react / react-dom。请先在 v1 安装 C1 脚手架依赖。" >&2
  exit 1
fi

# jsdom is test-only and lives next to the tests, not in the app dependency graph.
if ! (cd tests/challenge && node --input-type=module -e "await import('jsdom')" >/dev/null 2>&1); then
  echo "找不到 jsdom（组件测试需要真实 DOM）。请在 v1 执行：" >&2
  echo "  npm install --prefix tests/challenge --no-audit --no-fund" >&2
  exit 1
fi

"$TSC_BIN" -p tests/challenge/tsconfig.json
mkdir -p tests/challenge/.build
printf '%s\n' '{"type":"module"}' > tests/challenge/.build/package.json

node --import ./tests/challenge/support/register.mjs --test tests/challenge/*.test.mjs
