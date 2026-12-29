# 乐理闯关打包手册

试用时下载**软件包**，解压后按[使用说明](local/使用说明.md)启动。交接代码、比赛资料或重建软件时用**资料包**。

| 产物 | 内容 | 来源 |
|---|---|---|
| `乐理闯关-软件-<日期>.zip` | 可运行的 `app/`、使用说明、电脑与手机版启动器 | [build-software-zip.sh](build-software-zip.sh) 组装 `v1/apps/web/dist/` 和 [local/](local/) |
| `乐理闯关-资料包-<日期>.zip` | 工作区源码、文档、比赛材料、截图录屏、生产构建、打包工具、打包说明和文件清单 | [build-materials-zip.py](build-materials-zip.py) 从工作区复制，含未提交的主题文件和工具 |

## 生成两份包

在项目根目录执行。软件包脚本使用 Bash、bsdtar、unzip 和 shasum 或 sha256sum。资料包脚本使用 Python 3 标准库。首次构建先在 `v1/` 执行 `npm ci`。

```bash
./v1/packaging/build-software-zip.sh && SKIP_BUILD=1 python3 v1/packaging/build-materials-zip.py
```

两个脚本默认各自运行 `npm run build`。上面的组合只构建一次，让两份包使用同一个 `dist/`。从资料包解压后，也可直接执行 `SKIP_BUILD=1 ./v1/packaging/build-software-zip.sh` 生成软件包。

输出在根目录的 `release/` 下。每个脚本校验后会替换同名目录和 ZIP，修改请在仓库源文件中进行。可用 `STAMP=2026-12-14` 指定日期。资料包跳过依赖、测试报告、浏览器缓存和 Git 历史，保留测试录屏和旧版素材。发给别人前先核对包内的 `文件清单.txt`。

## 本机与手机模式

在软件包解压目录中运行。电脑默认只监听本机，端口从 4173 开始，已占用会顺延。请以终端显示的地址为准。

| 用法 | Python 3 | Node.js 备选 |
|---|---|---|
| 只在本机打开 | `python3 serve.py` | `node serve.mjs` |
| 同一 Wi-Fi 下手机打开 | `python3 serve.py --lan` | `node serve.mjs --lan` |

- 手机模式监听所有 IPv4 接口，请只在可信局域网使用。Mac 或 Linux 上的 Python 启动器可利用 `qr.py` 显示二维码。Windows、Node.js 或终端不支持时，直接输入手机地址。
- 手机访问局域网 HTTP 地址时，电脑须保持唤醒并运行服务，手机无法使用离线缓存。需要离线练习时，将 `app/` 部署到 HTTPS 站点，首次在线打开并等待离线准备完成。
- 进度按浏览器、协议、主机和端口分别保存。换设备前可在「学习报告 → 学习记录备份」导出 JSON，换设备后再导入。草稿仅保存在当前标签页。

## 验证压缩包

macOS 上可在根目录执行以下命令，日期改为实际打包日期。

```bash
stamp=2026-12-14
check_dir="$(mktemp -d)"
for kind in 软件 资料包; do
  name="乐理闯关-$kind-$stamp"
  unzip -q "release/$name.zip" -d "$check_dir" || break
  (cd "$check_dir/$name" && shasum -a 256 -c 校验.sha256) || break
done
```

校验文件覆盖包内除它自身外的所有文件。两包解压后，资料包的 `v1/apps/web/dist/` 与软件包的 `app/` 应逐文件一致。
