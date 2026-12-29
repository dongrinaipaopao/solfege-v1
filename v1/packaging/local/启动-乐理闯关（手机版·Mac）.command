#!/bin/bash
# 手机版：同一个 Wi-Fi 下，手机浏览器打开终端里显示的地址（或直接扫码）。
# 窗口保持打开时手机才能访问；按 Ctrl+C 结束。
cd "$(dirname "$0")" || exit 1

if command -v python3 >/dev/null 2>&1; then
  exec python3 serve.py --lan
fi

if command -v node >/dev/null 2>&1; then
  exec node serve.mjs --lan
fi

echo "未找到 Python 3 或 Node.js。"
echo "安装 Python 3（https://www.python.org/downloads/）后重试，"
echo "或在终端执行：xcode-select --install"
read -r -p "按回车键退出" _
