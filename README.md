<p align="center">
  <img src="./public/logo.png" width="110" height="110" alt="NexoBento Logo" />
</p>

<h1 align="center">NexoBento</h1>

<p align="center">
  <strong>A featherweight, matte-modern macOS process, port, hardware &amp; Docker manager.</strong>
</p>

<p align="center">
  Built with <strong>Tauri v2 (Rust)</strong> · <strong>React 19</strong> · <strong>TypeScript</strong> · <strong>Tailwind CSS v4</strong>
</p>

<p align="center">
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/kiorffen/nexobento/releases"><img src="https://img.shields.io/github/v/release/kiorffen/nexobento?style=flat-square&color=38bdf8" alt="Release" /></a>
  <img src="https://img.shields.io/badge/macOS%20DMG-1.92%20MiB-34d399?style=flat-square" alt="Bundle Size" />
  <img src="https://img.shields.io/badge/Zero--Sudo-Apple%20Silicon%20GPU-2dd4bf?style=flat-square" alt="Zero-Sudo GPU" />
  <img src="https://img.shields.io/badge/Docker-Native%20UDS-a78bfa?style=flat-square" alt="Docker UDS" />
  <img src="https://img.shields.io/badge/Tauri%20v2-Rust-f97316?style=flat-square" alt="Tauri v2" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-a78bfa?style=flat-square" alt="MIT License" /></a>
</p>

---

## Why NexoBento?

macOS Activity Monitor hides listening ports, opaque `node` processes all look identical, Docker ports show up only as `com.docker.backend`, and typical Electron-based system/Docker dashboards consume **150–300+ MiB** just to sit open.

**NexoBento** brings together **Hardware Telemetry + Process Management + Port Inspection + Internal/External Disk Overview + Docker Container & Image Management** inside a single **1.92 MiB** Rust-powered matte workspace — engineered with strict tab-aware sampling and background eco-sleep so monitoring your Mac never taxes it.

### Resource Efficiency vs. Typical Electron Dashboards

| Metric | **NexoBento (Tauri v2 + Rust)** | Typical Electron System / Docker Dashboards |
| :--- | :--- | :--- |
| **macOS DMG Installer** | **~1.92 MiB** (`.app` ~3.51 MiB) | ~120 – 250+ MiB |
| **Idle CPU (Unfocused)** | **~0.0%** (Auto Eco-Sleep) | ~2% – 10%+ continuous polling |
| **Apple Silicon GPU** | Zero-`sudo` native IOKit (`IOAccelerator`) | Requires `sudo powermetrics` or unsupported |
| **Docker Engine Link** | Native async Rust Unix Domain Socket | Repeated CLI spawning (`docker stats`) |
| **APFS & External Disks** | Deduplicated APFS container + External SSD eject | Raw `df` duplicate volumes |

---

## Quick Install (macOS Apple Silicon)

### Option 1: One-Line Installer (Recommended — No Gatekeeper Warning)
Automatically downloads the latest DMG from GitHub Releases, installs `NexoBento.app` to `/Applications`, and clears the macOS download quarantine flag:

```bash
curl -fsSL https://raw.githubusercontent.com/kiorffen/nexobento/main/install.sh | bash
```

### Option 2: Manual DMG Download
1. Download the latest `NexoBento_*_aarch64.dmg` from [GitHub Releases](https://github.com/kiorffen/nexobento/releases/latest) and drag **NexoBento** into **Applications**.
2. Because this open-source build is not notarized with a paid Apple Developer ID, macOS may show **"NexoBento is damaged and can't be opened"** when downloaded via a browser. Run once in Terminal to remove the quarantine attribute permanently:
   ```bash
   xattr -cr /Applications/NexoBento.app
   ```

---

## Key Highlights

### 1. Real-Time Hardware & Network Overview
- **CPU**: Per-core live load bars, sparkline trend, physical/logical core count, chip model (`Apple M4`, etc.), and 1/5/15-min load averages.
- **Zero-`sudo` Apple Silicon GPU**: Reads `Device / Renderer / Tiler Utilization %` and unified GPU memory usage directly via macOS `IOAccelerator` — no root password required.
- **Unified Memory & Swap**: Live usage ratio, sparkline, and swap pressure readout.
- **Live Network Throughput**: Real-time download (`↓`) and upload (`↑`) byte rates with dual sparklines and active interface detection.
- **Top 5 Quick Jump**: Instant CPU Top 5 and Memory Top 5 cards that jump straight into the full sorted Process view or Detail Drawer.

### 2. Process Monitor with Smart Runtime Service Detection
- **Ascending & Descending Sorting**: Sort cleanly by **CPU %**, **Memory**, **PID**, or **Name** (ascending `↑` / descending `↓`) with one click.
- **Smart `node` / `python` / Runtime Identification**: Automatically inspects process `cwd`, `package.json` `"name"`, `node_modules` parent directory, and entry arguments — turning opaque `node` rows into readable badges like **`assistant-words-api · src/index.js`** or **`interview-hub · vite preview`**.
- **Dedicated Action Column**: Fixed-width right-hand `Actions` column keeps memory numbers 100% visible at all times, with safe inline confirmation for graceful exit (`SIGTERM`) or force kill (`SIGKILL`).
- **Right-Side Detail Drawer**: Click any process to inspect its full command line, executable path, working directory (`CWD` with one-click **Open in Finder**), and bound ports.

### 3. Port Inspector with Docker Penetration
- **Unified Listening View**: Combines host TCP listeners (`lsof`) and Docker exposed ports in a single searchable table.
- **Penetrates `com.docker.backend`**: Instead of hiding behind Docker Desktop's host proxy process, every Docker-mapped port displays the exact **container name**, **image**, and **`External → Internal`** port mapping.
- **Instant Service Context & Actions**: Shows resolved runtime service names + `cwd` for `node`/dev servers, with one-click **Copy `http://127.0.0.1:<port>`** and **Release Port** (stop container or terminate process).

### 4. Internal & External Disk Manager
- **APFS Container Deduplication**: Automatically merges macOS APFS system/Data/VM shared volumes into a single accurate primary volume (`Macintosh HD`) without double-counting.
- **Full External Drive Support**: Detects mounted external SSDs / USB / Thunderbolt / PCIe drives (with protocol, filesystem, SSD/HDD badge, and used/available space), plus **Open in Finder** and **Safe Eject** (`diskutil eject`).

### 5. Native Docker Container & Image Manager
- **Direct Async Unix Socket Client**: Auto-discovers Docker Desktop, OrbStack, Colima, Rancher Desktop, and `DOCKER_HOST` sockets without relying on GUI `$PATH`.
- **Crystal-Clear Port Semantics**: Explicitly labels **`External → Internal`** (`外:18804 → 内:80`) with full host binding IP tooltip and one-click URL copy.
- **Full Lifecycle Control**: Sort containers by CPU or Memory, Start / Stop / Restart / Delete containers, stream tail logs right inside the Detail Drawer, open an interactive Terminal Shell (`docker exec -it`), and inspect or one-click prune dangling images.

### 6. Engineered for Ultra-Low Overhead
- **Tab-Aware On-Demand Sampling**: Skips 20+ concurrent Docker `/stats` calls when you aren't viewing Docker; skips full 500-process scans on Disk/Docker tabs; sends only Top processes to the Overview tab.
- **Flexible Refresh Cadence**: Choose **`2s / 5s (Default) / 10s / 30s / 60s / Manual Only`**.
- **Auto Eco-Sleep on Unfocus**: Automatically pauses polling when NexoBento moves to the background and refreshes immediately when you focus back.
- **7 Matte Nexo Themes + `⌘K` Quick Search**: Ships with **Midnight Aurora**, **Obsidian Emerald**, **Tokyo Night**, **Catppuccin Mocha**, **Solarized Dark**, **Nord Frost**, and **Daylight Paper**.

---

## Screenshots

### Real-Time Hardware, Network & Disk Overview (`Midnight Aurora`)
<p align="center">
  <img src="./docs/screenshots/overview-dashboard.png" alt="NexoBento Hardware & Disk Overview" width="92%" />
</p>

### Process Monitor with Smart `node` / `python` Service Detection & Dedicated Actions
<p align="center">
  <img src="./docs/screenshots/processes-monitor.png" alt="NexoBento Process Monitor" width="92%" />
</p>

### Port Inspector with Docker Penetration & Process Detail Drawer
<p align="center">
  <img src="./docs/screenshots/ports-inspector.png" alt="NexoBento Port Inspector & Detail Drawer" width="92%" />
</p>

### Native Docker Manager (`External → Internal` Ports & Live Logs · `Solarized Dark`)
<p align="center">
  <img src="./docs/screenshots/docker-manager.png" alt="NexoBento Docker Container Manager" width="92%" />
</p>

---

## Keyboard Shortcuts

| Action | macOS |
| :--- | :--- |
| Global Search (Ports / Containers / Processes) | `⌘ K` |
| Appearance & Power Settings | `⌘ ,` |
| Close Detail Drawer / Modal | `Esc` |

---

## Development & Build

### Prerequisites
- **Node.js** 20+
- **Rust** (stable toolchain via `rustup`)
- **macOS** 13+ (Apple Silicon recommended)

### Run Locally
```bash
git clone https://github.com/kiorffen/nexobento.git
cd nexobento
npm install
npm run tauri:dev
```

### Build Production Bundle
```bash
npm run tauri:build
```
Outputs `.app` and `.dmg` bundles under `src-tauri/target/release/bundle/`.

---

## Tech Stack

- **Shell & Native Engine**: [Tauri v2](https://v2.tauri.app/) + Rust (`sysinfo`, `tokio`, `parking_lot`, `libc`, `serde`, native Unix Domain Socket Docker HTTP/1.1 client, macOS `IOAccelerator` & `diskutil`)
- **Frontend**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Zustand + Lucide Icons

## Nexo Developer Suite

- **[NexoTerm](https://github.com/kiorffen/nexoterm)** — Featherweight, extensible modern terminal with a built-in 20-in-1 developer toolbox & Hot-Exit editor.
- **NexoBento** — macOS process, port, hardware resource & Docker manager (this repository).

## License

[MIT](./LICENSE) © 2026 NexoBento Contributors
