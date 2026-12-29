#!/bin/bash
# 双击本文件即可启动「乐理闯关」。窗口保持打开时软件可用。
cd "$(dirname "$0")" || exit 1

if command -v python3 >/dev/null 2>&1; then
  exec python3 serve.py
fi

if command -v node >/dev/null 2>&1; then
  exec node serve.mjs
fi

echo "未找到 Python 3 或 Node.js。"
echo "安装 Python 3（https://www.python.org/downloads/）后重试，"
echo "或在终端执行：xcode-select --install"
read -r -p "按回车键退出" _
