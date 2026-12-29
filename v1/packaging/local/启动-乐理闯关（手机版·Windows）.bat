@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem 手机版：电脑和手机连同一个 Wi-Fi，用手机浏览器打开窗口里显示的地址。
rem Windows 控制台不保证支持二维码颜色，这里只打印文字地址。

where py >nul 2>nul
if not errorlevel 1 (
  py -3 serve.py --lan
  if errorlevel 1 pause
  exit /b
)

where python >nul 2>nul
if not errorlevel 1 (
  python serve.py --lan
  if errorlevel 1 pause
  exit /b
)

where node >nul 2>nul
if not errorlevel 1 (
  node serve.mjs --lan
  if errorlevel 1 pause
  exit /b
)

echo 未找到 Python 3 或 Node.js。
echo 请先从 https://www.python.org/downloads/ 安装 Python 3（安装时勾选 Add Python to PATH），再双击本文件。
pause
