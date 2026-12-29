#!/bin/bash
# Linux 下双击或在终端执行 ./启动-乐理闯关（Linux）.sh
cd "$(dirname "$0")" || exit 1

if command -v python3 >/dev/null 2>&1; then
  exec python3 serve.py
fi

if command -v node >/dev/null 2>&1; then
  exec node serve.mjs
fi

echo "未找到 Python 3 或 Node.js，请先安装其一（如 sudo apt install python3）。"
read -r -p "按回车键退出" _
