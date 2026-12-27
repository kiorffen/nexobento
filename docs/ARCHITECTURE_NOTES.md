# NexoBento Architecture & Design Decisions

记录 **NexoBento** 演进过程中的核心产品决策、视觉约定与后端采集原则，确保与 NexoTerm / NexoDisk 家族长期一致。

---

## ADR-001 · 品牌命名与 Logo（方案 4 · Bento Core）

- **状态**：已确认并落地（`v0.1.0`）
- **命名**：`NexoBento`，归属 Nexo 开发者桌面套件（与 `NexoTerm`、`NexoDisk` 同级）。
- **Logo**：采用「方案 4 · 分区监控矩阵（Bento Core）」，零反光哑光圆角矢量风格：左侧资源环形仪表 + 右上进程/端口排序条 + 右下 Docker 容器积木，直观表达三合一核心能力。

---

## ADR-002 · 交互架构（方案 A · Nexo 旗舰工作台）

- **状态**：已确认并落地（`v0.1.0`）
- **布局**：
  1. 沉浸式原生顶栏（`titleBarStyle: "Overlay"`），居中展示常驻资源微胶囊（CPU / GPU / 内存 / 网络 / 磁盘），右侧提供刷新频率控制、`⌘K` 全局命令面板与主题设置入口。
  2. 左侧 180px 哑光导航栏，直达「系统总览 / 进程监控 / 端口映射 / 主盘与外接盘 / Docker 管理」。
  3. 右侧按需滑出 340px 详情抽屉，点击任意进程、端口或 Docker 容器即可查看完整命令行、映射关系、容器最新日志并执行优雅退出、强制结束、启停/重启、在终端打开 Shell 等快捷操作。
- **视觉基线**：全域磨砂平面哑光风格、零原生亮面 `<select>`、固定行高 + 悬停绝对定位操作防抖、极细暗色滚动条。

---

## ADR-003 · Docker 端口映射语义明确化

- **状态**：已确认并落地（`v0.1.0`）
- **约定**：在列表表头明确标注「端口映射（外部 → 内部）」，每条映射以高亮标签突出**宿主机外部端口**（如 `外 :18804`），以弱化标签附注容器内部端口（`→ 内 80/tcp`），并支持悬浮查看完整绑定地址（`0.0.0.0:18804` vs `127.0.0.1:18804`）与一键复制访问地址。

---

## ADR-004 · 零 sudo 原生采集架构

- **状态**：已确认并落地（`v0.1.0`）
- **硬件与进程**：Rust `sysinfo` 轮询 CPU、内存、网络实时速率与进程列表；Apple Silicon GPU 通过 `/usr/sbin/ioreg -r -d 1 -w 0 -c IOAccelerator` 零 sudo 读取。
- **存储卷去重**：自动合并 macOS APFS 共享容器（`/` 与 `/System/Volumes/Data` 等），避免重复累加，同时通过 `/usr/sbin/diskutil info` 精准区分内置盘与外接盘（含协议、固态状态与安全推出能力）。
- **Docker 引擎直连**：Rust 原生异步 Unix Domain Socket HTTP/1.1 客户端，自动探测 Docker Desktop / OrbStack / Colima / Podman / `DOCKER_HOST` Socket，后台并行采样容器实时 CPU/内存/网络 I/O，彻底避开 GUI 应用 `$PATH` 缺失与 CLI 轮询卡顿。
