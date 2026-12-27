<p align="center">
  <img src="./public/logo.png" width="110" height="110" alt="NexoBento Logo" />
</p>

<h1 align="center">NexoBento</h1>

<p align="center">
  <strong>轻量、哑光现代的 macOS 进程、端口、硬件资源与 Docker 一体化管理工具</strong>
</p>

<p align="center">
  基于 <strong>Tauri v2 (Rust)</strong> · <strong>React 19</strong> · <strong>TypeScript</strong> · <strong>Tailwind CSS v4</strong> 构建
</p>

<p align="center">
  <a href="./README.md">English</a> | <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://github.com/kiorffen/nexobento/releases"><img src="https://img.shields.io/github/v/release/kiorffen/nexobento?style=flat-square&color=38bdf8" alt="Release" /></a>
  <img src="https://img.shields.io/badge/macOS%20DMG-1.92%20MiB-34d399?style=flat-square" alt="Bundle Size" />
  <img src="https://img.shields.io/badge/%E9%9B%B6%20sudo-Apple%20Silicon%20GPU-2dd4bf?style=flat-square" alt="Zero-Sudo GPU" />
  <img src="https://img.shields.io/badge/Docker-%E5%8E%9F%E7%94%9F%20Socket%20%E7%9B%B4%E8%BF%9E-a78bfa?style=flat-square" alt="Docker UDS" />
  <img src="https://img.shields.io/badge/Tauri%20v2-Rust-f97316?style=flat-square" alt="Tauri v2" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-a78bfa?style=flat-square" alt="MIT License" /></a>
</p>

---

## 为什么做 NexoBento？

macOS 自带的活动监视器看不到监听端口、一堆 `node` 进程根本分不清各自跑的哪个项目、Docker 暴露的端口在宿主机里只显示模糊的 `com.docker.backend`；而常见基于 Electron 的监控/容器面板动辄 **150–250+ MiB** 安装包、开着不动就吃掉几百兆内存。

**NexoBento** 将 **硬件资源总览 + 进程监控管理 + 端口穿透排查 + 主盘/外接硬盘管理 + Docker 容器与镜像管理** 融为一体，打包后 DMG 仅 **1.92 MiB**，并内置按页按需采样与后台失焦自动休眠引擎，让你随时看清电脑状态却几乎零资源负担。

| 对比维度 | **NexoBento (Tauri v2 + Rust)** | 常见 Electron 监控 / 容器面板 |
| :--- | :--- | :--- |
| **安装包体积 (macOS DMG)** | **~1.92 MiB**（`.app` 约 **3.51 MiB**） | ~120 – 250+ MiB |
| **后台失焦 CPU 占用** | **~0.0%**（自动休眠零轮询） | ~2% – 10%+ 持续空转 |
| **Apple Silicon GPU 监控** | 零 `sudo` 原生 IOKit (`IOAccelerator`) | 需 `sudo powermetrics` 或不支持 |
| **Docker 引擎通信** | Rust 原生异步 Unix Socket 直连 | 频繁派生 `docker` CLI 子进程 |
| **APFS 与外接硬盘** | 自动合并 APFS 容器去重 + 外接盘安全推出 | 原始 `df` 重复列出系统分卷 |

---

## 快速安装（macOS Apple Silicon）

### 方式一：一行命令自动安装 / 升级（推荐，彻底免“已损坏”弹窗）
自动拉取 GitHub 最新 Release DMG、安装至 `/Applications` 并移除 macOS 浏览器下载隔离标记：

```bash
curl -fsSL https://raw.githubusercontent.com/kiorffen/nexobento/main/install.sh | bash
```

### 方式二：手动下载 DMG 安装包
1. 前往 [GitHub Releases](https://github.com/kiorffen/nexobento/releases/latest) 下载最新的 `NexoBento_*_aarch64.dmg`，将 **NexoBento** 拖入右侧 **Applications（应用程序）** 文件夹。
2. **如首次打开提示「“NexoBento”已损坏，无法打开」**：开源免费软件未购买苹果付费公证证书会触发 macOS 下载隔离机制（Gatekeeper），打开终端执行一次即可永久解决：
   ```bash
   xattr -cr /Applications/NexoBento.app
   ```

---

## 核心特性

### 1. 硬件与网络实时总览
- **CPU**：支持多核柱状负载条、实时趋势折线、芯片型号、物理/逻辑核心数与系统 Load。
- **零 `sudo` GPU 监控**：针对 Apple Silicon 直接通过 `IOAccelerator` 读取设备 / 渲染 / 分块利用率与统一显存占用，无需提权密码。
- **统一内存与 Swap**：实时已用 / 可用 / 压缩比例与 Swap 占用趋势。
- **实时网络速率**：主网卡下行 (`↓`) / 上行 (`↑`) 实时速率与双色趋势折线。
- **Top 5 快捷定位**：概览页直接展示 CPU Top 5 与内存 Top 5，点击即可跳入进程详情抽屉。

### 2. 进程监控与 `node` 等服务智能识别
- **CPU / 内存 / PID / 名称自由正倒排**：一键切换升序（`↑`）与降序（`↓`），支持按「占端口」「高占用」快速筛选。
- **运行时具体服务识别**：针对 `node` / `python` / `bun` / `deno` / `tsx` / `npm` / `uvicorn` / `java` 等进程，自动结合 `cwd`、`package.json` 项目名、`node_modules` 父目录与启动入口提炼可读服务名（如 **`assistant-words-api · src/index.js`**、**`interview-hub · vite preview`**），不再满屏只见 `node`。
- **独立「操作」列防遮挡**：右侧单独开辟固定宽度操作列，悬停与二次确认（`退出 SIGTERM` / `强杀 SIGKILL`）绝不遮挡内存数值。
- **右侧详情抽屉**：点击任意进程查看完整命令行、可执行文件路径、工作目录（支持一键 **Finder 打开** 或复制）及监听端口。

### 3. 端口映射与 Docker 穿透
- **宿主机 + Docker 统一视图**：合并展示本机监听端口与 Docker 容器暴露端口，支持按端口号、服务名、项目目录秒搜。
- **穿透 `com.docker.backend` 屏蔽层**：直接标明宿主机外部端口究竟映射给了哪一个 Docker 容器与镜像（`外部 → 容器内部`）。
- **一键复制与释放**：独立操作列支持一键复制 `http://127.0.0.1:端口` 或安全释放端口（停止容器 / 结束占用进程）。

### 4. 主硬盘与外接硬盘管理
- **APFS 容器自动去重**：合并 macOS 根卷与 Data / VM 等共享分卷，真实反映主硬盘整体已用与剩余容量。
- **外接硬盘完整支持**：自动识别外接 SSD / 移动硬盘（接口协议、文件系统、固态标识、可用空间），支持一键在 Finder 中打开与**安全推出**。

### 5. Docker 容器与镜像深度管理
- **原生异步 Socket 直连**：自动探测 Docker Desktop、OrbStack、Colima、Rancher Desktop 与 `DOCKER_HOST`，无视 macOS GUI 应用 `$PATH` 缺失问题。
- **清晰区分外部与内部端口**：表头显式标注 **`端口映射（外部 → 内部）`**，高亮突出宿主机外部端口（`外:18804 → 内:80`），悬停可见完整绑定 IP，点击即复制访问地址。
- **完整生命周期操作**：支持按 CPU / 内存正倒排、一键启动/停止/重启/删除容器、在右侧抽屉查看实时日志、一键呼出终端执行 `docker exec -it` Shell，以及查看镜像体积与**一键清理悬空镜像**。

### 6. 极低资源开销设计 + Nexo 哑光美学
- **按页按需采样**：不看 Docker 页时不触发多容器并发 `stats` 采样；不看进程页时跳过 500+ 进程全量扫描；总览页仅传输 Top 进程，大幅降低自身与系统开销。
- **灵活采样周期 + 失焦自动休眠**：支持 **`2s / 5s（默认）/ 10s / 30s / 60s / 仅手动`**，窗口切到后台自动休眠（接近 `0%` CPU），切回前台瞬间自动补刷。
- **7 套 Nexo 哑光主题 + `⌘K` 全局速搜**：内置 **Midnight Aurora**、**Obsidian Emerald**、**Tokyo Night**、**Catppuccin Mocha**、**Solarized Dark**、**Nord Frost**、**Daylight Paper**，顶栏纯图标极简克制。

---

## 界面预览

### 硬件资源、实时网络与主盘 / 外接硬盘总览（`Midnight Aurora`）
<p align="center">
  <img src="./docs/screenshots/overview-dashboard.png" alt="NexoBento 系统与硬盘总览" width="92%" />
</p>

### 进程监控（CPU / 内存正倒排 · `node` / `python` 服务智能识别 · 独立操作列）
<p align="center">
  <img src="./docs/screenshots/processes-monitor.png" alt="NexoBento 进程监控" width="92%" />
</p>

### 端口映射穿透排查与右侧详情抽屉（完整命令行 & CWD 一键定位）
<p align="center">
  <img src="./docs/screenshots/ports-inspector.png" alt="NexoBento 端口映射与进程详情" width="92%" />
</p>

### Docker 容器管理（清晰标示「外部 → 内部」端口映射 & 实时日志 · `Solarized Dark`）
<p align="center">
  <img src="./docs/screenshots/docker-manager.png" alt="NexoBento Docker 容器管理" width="92%" />
</p>

---

## 快捷键一览

| 操作 | macOS |
| :--- | :--- |
| 打开全局速搜（端口 / 容器 / 进程） | `⌘ K` |
| 打开外观与节能设置 | `⌘ ,` |
| 关闭详情抽屉 / 弹窗 | `Esc` |

---

## 本地开发与构建

```bash
git clone https://github.com/kiorffen/nexobento.git
cd nexobento
npm install
npm run tauri:dev      # 启动开发调试窗口
npm run tauri:build    # 构建 macOS .app 与 .dmg 安装包
```

## Nexo 开发者套件

- **[NexoTerm](https://github.com/kiorffen/nexoterm)** — 轻量、现代、内置 20 合 1 工具箱与 Sublime 风格热恢复编辑器的跨平台终端。
- **NexoBento** — macOS 进程、端口、硬件资源与 Docker 一体化管理工具（本仓库）。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
