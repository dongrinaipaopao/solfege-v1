#!/usr/bin/env python3
"""乐理闯关 · 本地启动器（Python 版）。

默认只监听 127.0.0.1：只有本机浏览器能打开。
加 --lan 后监听局域网：同一个 Wi-Fi 下的手机、平板直接打开，
终端里会把手机地址画成二维码，扫一下就能进。
不联网、不上传数据，全部内容都在 app/ 目录里。
"""

from __future__ import annotations

import argparse
import http.server
import os
import socket
import socketserver
import sys
import threading
import webbrowser
from functools import partial
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent / "app"
PORT_START = 4173
PORT_TRIES = 20


class LocalServer(socketserver.ThreadingTCPServer):
    # 保持本机启动不依赖反向 DNS 查询。
    allow_reuse_address = True
    daemon_threads = True
    # 首访时页面、离线预缓存和资源复查可能同时发起请求。
    request_queue_size = 64


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    # 单页应用：/theory、/report 这类没有扩展名的路径都回退到 index.html，
    # 这样刷新页面或从收藏夹直接打开也不会 404。
    def send_head(self):  # noqa: N802 (标准库命名)
        path = unquote(urlsplit(self.path).path)
        parts = Path(path).parts
        if ".." not in parts:
            target = ROOT / path.lstrip("/")
            # /theory 既是前端路由又是谱例资源目录：目录里没有 index.html 时
            # 交给单页应用处理，避免落到目录列表页。
            if target.is_dir():
                if not (target / "index.html").exists():
                    self.path = "/index.html"
            elif not target.exists() and "." not in Path(path).name:
                self.path = "/index.html"
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def pick_port(host: str, start: int) -> int:
    if not 1 <= start <= 65535:
        raise SystemExit("端口号应在 1 到 65535 之间。")
    end = min(start + PORT_TRIES - 1, 65535)
    for port in range(start, end + 1):
        # macOS 允许 127.0.0.1 和 0.0.0.0 分别绑定同一端口。切换模式时避开旧服务。
        if sys.platform == "darwin":
            with socket.socket() as local:
                local.settimeout(0.25)
                if local.connect_ex(("127.0.0.1", port)) == 0:
                    continue
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                probe.bind((host, port))
            except OSError:
                continue
            return port
    raise SystemExit(f"端口 {start}-{end} 都被占用，请关掉占用程序后重试。")


def lan_address() -> str | None:
    """取本机在局域网里的 IPv4 地址。UDP connect 只选路不发包，离线也能用。"""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("192.0.2.1", 9))  # TEST-NET-1，仅用于让系统选出口网卡
            address = probe.getsockname()[0]
        if address and not address.startswith("127."):
            return address
    except OSError:
        pass
    try:
        address = socket.gethostbyname(socket.gethostname())
        if address and not address.startswith("127."):
            return address
    except OSError:
        pass
    return None


def qr_block(text: str) -> str | None:
    """手机地址的二维码；画不出来就返回 None，调用方只打印文字。"""
    if os.name == "nt":
        return None  # Windows 控制台对 ANSI 颜色支持不一致，退回纯文字
    try:
        from qr import matrix, render_terminal
    except Exception:
        return None
    try:
        modules = matrix(text)
        block = render_terminal(modules) if modules else None
    except Exception:
        return None
    if not block:
        return None
    try:
        block.encode(sys.stdout.encoding or "utf-8")
    except (UnicodeEncodeError, LookupError):
        return None
    return block


def main() -> int:
    parser = argparse.ArgumentParser(description="乐理闯关 · 本地版")
    parser.add_argument("--lan", action="store_true", help="监听局域网，手机连同一 Wi-Fi 即可打开")
    parser.add_argument("--port", type=int, default=0, help="起始端口，默认 4173")
    parser.add_argument("--no-open", action="store_true", help="不自动打开浏览器")
    parser.add_argument("--no-qr", action="store_true", help="不打印二维码")
    args = parser.parse_args()

    if os.environ.get("SOLFEGE_LAN") == "1":
        args.lan = True
    if os.environ.get("SOLFEGE_NO_OPEN") == "1":
        args.no_open = True

    if not (ROOT / "index.html").exists():
        print("找不到 app/index.html，请确认压缩包解压完整。")
        return 1

    Handler.extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
    }
    host = "0.0.0.0" if args.lan else "127.0.0.1"
    start = args.port or int(os.environ.get("SOLFEGE_PORT") or PORT_START)
    port = pick_port(host, start)
    local_url = f"http://127.0.0.1:{port}/"
    phone_url = None
    if args.lan:
        address = lan_address()
        phone_url = f"http://{address}:{port}/" if address else None

    handler = partial(Handler, directory=str(ROOT))

    print("乐理闯关 · 本地版")
    print(f"电脑：{local_url}")
    if args.lan:
        if phone_url:
            print(f"手机：{phone_url}")
            print("      手机和电脑连同一个 Wi-Fi，用手机浏览器打开上面这个地址。")
            if not args.no_qr:
                block = qr_block(phone_url)
                if block:
                    print("\n手机扫码直达（相机 / 微信扫一扫都行）：")
                    print(block)
        else:
            print("手机：没识别到局域网地址。请在「系统设置 → 网络」里查看本机 IP，")
            print(f"      再用手机访问 http://<本机IP>:{port}/")
        print("      请保持电脑和终端运行。若浏览器提供「添加到主屏幕」，可保存访问入口。")
        print("      首次启动若系统询问「是否允许接受传入的网络连接」，要选「允许」。")
    else:
        mobile = {
            "darwin": "启动-乐理闯关（手机版·Mac）.command",
            "win32": "启动-乐理闯关（手机版·Windows）.bat",
        }.get(sys.platform, "启动-乐理闯关（手机版·Linux）.sh")
        print(f"想让手机打开：双击「{mobile}」。")
    print("\n保持此窗口打开；关闭窗口或按 Ctrl+C 退出。\n")

    if not args.no_open:
        threading.Timer(0.6, lambda: webbrowser.open(local_url)).start()
    try:
        with LocalServer((host, port), handler) as httpd:
            httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已退出。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
