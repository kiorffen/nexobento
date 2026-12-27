use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use parking_lot::Mutex;
use serde_json::Value;
use sysinfo::{Networks, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind, Users};

use crate::disks::DiskCollector;
use crate::docker::fetch_docker_snapshot;
use crate::gpu::read_gpu_info;
use crate::models::{
    AppSettings, CpuInfo, DiskVolume, DockerSnapshot, GpuInfo, MemoryInfo, NetworkInfo,
    PortBinding, ProcessItem, SystemSnapshot,
};
use crate::ports::collect_ports;

pub struct AppState {
    sys: Mutex<System>,
    networks: Mutex<Networks>,
    users: Mutex<Users>,
    last_net_tick: Mutex<Instant>,
    pub disks: DiskCollector,
    pub docker_cache: Mutex<DockerSnapshot>,
    last_docker_stats_at: Mutex<Option<Instant>>,
    last_docker_meta_at: Mutex<Option<Instant>>,
    gpu_cache: Mutex<Option<(Instant, GpuInfo)>>,
    disks_cache: Mutex<Option<(Instant, Vec<DiskVolume>)>>,
    ports_cache: Mutex<Option<(Instant, Vec<PortBinding>, HashMap<u32, Vec<String>>)>>,
    pkg_name_cache: Mutex<HashMap<String, Option<String>>>,
}

impl AppState {
    pub fn new() -> Self {
        let mut sys = System::new_all();
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let networks = Networks::new_with_refreshed_list();
        let users = Users::new_with_refreshed_list();

        Self {
            sys: Mutex::new(sys),
            networks: Mutex::new(networks),
            users: Mutex::new(users),
            last_net_tick: Mutex::new(Instant::now()),
            disks: DiskCollector::new(),
            docker_cache: Mutex::new(DockerSnapshot::default()),
            last_docker_stats_at: Mutex::new(None),
            last_docker_meta_at: Mutex::new(None),
            gpu_cache: Mutex::new(None),
            disks_cache: Mutex::new(None),
            ports_cache: Mutex::new(None),
            pkg_name_cache: Mutex::new(HashMap::new()),
        }
    }

    /// 按当前页面按需采集系统快照，大幅降低 CPU、子进程与 IPC 序列化开销
    pub fn collect_snapshot(&self, active_tab: &str) -> SystemSnapshot {
        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;

        let need_full_procs = active_tab == "processes" || active_tab == "ports" || active_tab == "all";
        let need_any_procs = need_full_procs || active_tab == "overview";

        let (cpu, memory, mut all_processes, total_process_count, os_version, host_name, uptime_secs) = {
            let mut sys = self.sys.lock();
            sys.refresh_cpu_usage();
            sys.refresh_memory();

            if need_any_procs {
                // 仅刷新真正需要的字段（去掉高开销的 environ / root / disk_usage）
                sys.refresh_processes_specifics(
                    ProcessesToUpdate::All,
                    true,
                    ProcessRefreshKind::nothing()
                        .with_cpu()
                        .with_memory()
                        .with_user(UpdateKind::OnlyIfNotSet)
                        .with_cmd(UpdateKind::OnlyIfNotSet)
                        .with_exe(UpdateKind::OnlyIfNotSet)
                        .with_cwd(UpdateKind::OnlyIfNotSet),
                );
            }

            let users = self.users.lock();

            let brand = sys
                .cpus()
                .first()
                .map(|c| c.brand().trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Apple Silicon".to_string());

            let per_core_usage: Vec<f32> = sys.cpus().iter().map(|c| c.cpu_usage()).collect();
            let load = System::load_average();
            let cpu = CpuInfo {
                brand,
                usage_percent: sys.global_cpu_usage(),
                physical_cores: sys.physical_core_count().unwrap_or(per_core_usage.len()),
                logical_cores: per_core_usage.len(),
                per_core_usage,
                load_avg: [load.one, load.five, load.fifteen],
            };

            let total_mem = sys.total_memory();
            let used_mem = sys.used_memory();
            let available_mem = sys.available_memory();
            let free_mem = sys.free_memory();
            let memory = MemoryInfo {
                total_bytes: total_mem,
                used_bytes: used_mem,
                available_bytes: available_mem,
                free_bytes: free_mem,
                swap_total_bytes: sys.total_swap(),
                swap_used_bytes: sys.used_swap(),
                usage_percent: if total_mem > 0 {
                    ((used_mem as f64 / total_mem as f64) * 100.0) as f32
                } else {
                    0.0
                },
            };

            let total_proc_count = sys.processes().len();
            let procs: Vec<ProcessItem> = if need_any_procs {
                sys.processes()
                    .iter()
                    .map(|(pid, proc_)| {
                        let user_name = proc_
                            .user_id()
                            .and_then(|uid| users.get_user_by_id(uid))
                            .map(|u| u.name().to_string())
                            .unwrap_or_else(|| "system".to_string());
                        let raw_args: Vec<String> = proc_
                            .cmd()
                            .iter()
                            .map(|s| s.to_string_lossy().to_string())
                            .collect();
                        let cmd = raw_args.join(" ");
                        let exe = proc_
                            .exe()
                            .map(|p| p.display().to_string())
                            .unwrap_or_default();
                        let cwd = proc_
                            .cwd()
                            .map(|p| p.display().to_string())
                            .unwrap_or_default();
                        let proc_name = proc_.name().to_string_lossy().to_string();
                        let service_label =
                            self.infer_service_label(&proc_name, &raw_args, &cwd);

                        ProcessItem {
                            pid: pid.as_u32(),
                            parent_pid: proc_.parent().map(|p| p.as_u32()),
                            name: proc_name,
                            cmd: if cmd.is_empty() { exe.clone() } else { cmd },
                            exe,
                            cwd,
                            service_label,
                            user: user_name,
                            status: format!("{:?}", proc_.status()),
                            cpu_percent: proc_.cpu_usage(),
                            memory_bytes: proc_.memory(),
                            virtual_memory_bytes: proc_.virtual_memory(),
                            ports: Vec::new(),
                            start_time: proc_.start_time(),
                        }
                    })
                    .collect()
            } else {
                Vec::new()
            };

            let os_version = format!(
                "macOS {}",
                System::os_version().unwrap_or_else(|| "15".to_string())
            );
            let host_name = System::host_name().unwrap_or_else(|| "Mac".to_string());
            let uptime_secs = System::uptime();

            (cpu, memory, procs, total_proc_count, os_version, host_name, uptime_secs)
        };

        // 实时网络速率计算
        let network = {
            let mut nets = self.networks.lock();
            let mut last_tick = self.last_net_tick.lock();
            let elapsed = last_tick.elapsed().as_secs_f64().max(0.2);
            nets.refresh(true);
            *last_tick = Instant::now();

            let mut rx_delta = 0u64;
            let mut tx_delta = 0u64;
            let mut total_rx = 0u64;
            let mut total_tx = 0u64;
            let mut best_iface = String::from("en0");
            let mut best_traffic = 0u64;

            for (name, data) in nets.iter() {
                if name.starts_with("lo") {
                    continue;
                }
                let r = data.received();
                let t = data.transmitted();
                rx_delta = rx_delta.saturating_add(r);
                tx_delta = tx_delta.saturating_add(t);
                total_rx = total_rx.saturating_add(data.total_received());
                total_tx = total_tx.saturating_add(data.total_transmitted());

                let active = r.saturating_add(t);
                if active > best_traffic || (best_traffic == 0 && name == "en0") {
                    best_traffic = active;
                    best_iface = name.clone();
                }
            }

            NetworkInfo {
                rx_bytes_per_sec: (rx_delta as f64 / elapsed) as u64,
                tx_bytes_per_sec: (tx_delta as f64 / elapsed) as u64,
                total_rx_bytes: total_rx,
                total_tx_bytes: total_tx,
                primary_interface: best_iface,
            }
        };

        // GPU 缓存（总览页 3s TTL，其他页 8s TTL，减少 ioreg 调用）
        let gpu_ttl = if active_tab == "overview" {
            Duration::from_secs(3)
        } else {
            Duration::from_secs(8)
        };
        let gpu = {
            let mut cache = self.gpu_cache.lock();
            if let Some((at, ref g)) = *cache {
                if at.elapsed() < gpu_ttl {
                    g.clone()
                } else {
                    let fresh = read_gpu_info();
                    *cache = Some((Instant::now(), fresh.clone()));
                    fresh
                }
            } else {
                let fresh = read_gpu_info();
                *cache = Some((Instant::now(), fresh.clone()));
                fresh
            }
        };

        // 硬盘缓存（磁盘页 4s TTL，其他页 15s TTL，避免每次刷新 fork df）
        let disk_ttl = if active_tab == "disks" {
            Duration::from_secs(4)
        } else {
            Duration::from_secs(15)
        };
        let disks = {
            let mut cache = self.disks_cache.lock();
            if let Some((at, ref d)) = *cache {
                if at.elapsed() < disk_ttl {
                    d.clone()
                } else {
                    let fresh = self.disks.read_disks();
                    *cache = Some((Instant::now(), fresh.clone()));
                    fresh
                }
            } else {
                let fresh = self.disks.read_disks();
                *cache = Some((Instant::now(), fresh.clone()));
                fresh
            }
        };

        let mut docker = self.docker_cache.lock().clone();
        // 非 Docker 页且非全量搜索时，不重复传输 100+ 镜像数组，大幅压缩 IPC 体积
        if active_tab != "docker" && active_tab != "all" {
            docker.images.clear();
        }

        // 端口缓存（端口/进程页 4s TTL，其他页 15s TTL，避免频繁 fork lsof）
        let port_ttl = if active_tab == "ports" || active_tab == "all" {
            Duration::from_secs(3)
        } else if active_tab == "processes" {
            Duration::from_secs(6)
        } else {
            Duration::from_secs(15)
        };

        let (ports, pid_ports) = {
            let mut cache = self.ports_cache.lock();
            let valid = cache
                .as_ref()
                .map(|(at, _, _)| at.elapsed() < port_ttl)
                .unwrap_or(false);
            if valid {
                let (_, ref p, ref m) = cache.as_ref().unwrap();
                (p.clone(), m.clone())
            } else if need_any_procs || cache.is_none() {
                let (p, m) = collect_ports(&all_processes, &docker);
                *cache = Some((Instant::now(), p.clone(), m.clone()));
                (p, m)
            } else {
                let (_, ref p, ref m) = cache.as_ref().unwrap();
                (p.clone(), m.clone())
            }
        };

        // 回填端口芯片，并按当前视图裁剪进程列表体积
        let processes = if active_tab == "overview" {
            // 总览页仅需 CPU Top 12 + 内存 Top 12（去重约 20 条，IPC 体积缩减 95%）
            let mut by_cpu = all_processes.clone();
            by_cpu.sort_by(|a, b| b.cpu_percent.total_cmp(&a.cpu_percent));
            let mut by_mem = all_processes;
            by_mem.sort_by(|a, b| b.memory_bytes.cmp(&a.memory_bytes));

            let mut keep_pids = HashSet::new();
            let mut compact = Vec::with_capacity(24);
            for mut p in by_cpu.into_iter().take(12).chain(by_mem.into_iter().take(12)) {
                if keep_pids.insert(p.pid) {
                    if let Some(list) = pid_ports.get(&p.pid) {
                        p.ports = list.clone();
                    }
                    compact.push(p);
                }
            }
            compact
        } else if need_full_procs {
            for p in &mut all_processes {
                if let Some(list) = pid_ports.get(&p.pid) {
                    p.ports = list.clone();
                }
            }
            all_processes
        } else {
            Vec::new()
        };

        SystemSnapshot {
            timestamp_ms,
            os_version,
            host_name,
            uptime_secs,
            total_process_count,
            cpu,
            gpu,
            memory,
            network,
            disks,
            processes,
            ports,
            docker,
        }
    }

    pub fn invalidate_disk_and_port_cache(&self) {
        *self.disks_cache.lock() = None;
        *self.ports_cache.lock() = None;
    }

    /// 按需刷新 Docker：根据页面控制是否拉取 22 路并发 stats 与镜像列表
    pub async fn maybe_refresh_docker(&self, active_tab: &str, include_images: bool) {
        let now = Instant::now();
        if active_tab == "docker" {
            let need_stats = self
                .last_docker_stats_at
                .lock()
                .map(|t| t.elapsed() >= Duration::from_secs(5))
                .unwrap_or(true);
            if need_stats {
                let prev_imgs = self.docker_cache.lock().images.clone();
                let should_fetch_imgs = include_images || prev_imgs.is_empty();
                let snap = fetch_docker_snapshot(
                    true,
                    should_fetch_imgs,
                    if should_fetch_imgs { None } else { Some(&prev_imgs) },
                )
                .await;
                *self.docker_cache.lock() = snap;
                *self.last_docker_stats_at.lock() = Some(now);
                *self.last_docker_meta_at.lock() = Some(now);
            }
        } else {
            // 非 Docker 页仅每 25 秒做一次轻量容器列表探测（零 stats 并发开销）
            let need_meta = self
                .last_docker_meta_at
                .lock()
                .map(|t| t.elapsed() >= Duration::from_secs(25))
                .unwrap_or(true);
            if need_meta {
                let prev_imgs = self.docker_cache.lock().images.clone();
                let snap = fetch_docker_snapshot(false, false, Some(&prev_imgs)).await;
                *self.docker_cache.lock() = snap;
                *self.last_docker_meta_at.lock() = Some(now);
            }
        }
    }

    pub async fn refresh_docker_now(&self) -> DockerSnapshot {
        let snap = fetch_docker_snapshot(true, true, None).await;
        *self.docker_cache.lock() = snap.clone();
        let now = Instant::now();
        *self.last_docker_stats_at.lock() = Some(now);
        *self.last_docker_meta_at.lock() = Some(now);
        *self.ports_cache.lock() = None;
        snap
    }

    /// 针对 node / python / bun / deno / java / ruby / npm 等运行时进程，结合 cwd、package.json 与启动参数提炼可读服务名
    fn infer_service_label(&self, proc_name: &str, args: &[String], cwd: &str) -> Option<String> {
        let lower = proc_name.to_lowercase();
        let is_runtime = matches!(
            lower.as_str(),
            "node"
                | "nodejs"
                | "bun"
                | "deno"
                | "npm"
                | "pnpm"
                | "yarn"
                | "npx"
                | "tsx"
                | "python"
                | "python3"
                | "uvicorn"
                | "gunicorn"
                | "java"
                | "ruby"
                | "php"
                | "go"
                | "cargo"
        ) || lower.starts_with("python3.")
            || lower.starts_with("npm ");

        if !is_runtime {
            return None;
        }

        // 1. 解析项目名：优先从 cwd/package.json 或 cwd 文件夹名获取，其次从参数中的 node_modules 父目录推断
        let mut project = self.project_name_from_cwd(cwd);
        if project.is_none() {
            project = extract_project_from_args(args);
        }

        // 2. 解析入口脚本或 CLI 工具名（如 vite preview / jianying-mcp / server/index.ts / src/index.js）
        let entry = extract_entry_from_args(args);

        match (project, entry) {
            (Some(p), Some(e)) => {
                if p.eq_ignore_ascii_case(&e) || e.to_lowercase().contains(&p.to_lowercase()) {
                    Some(e)
                } else {
                    Some(format!("{} · {}", p, e))
                }
            }
            (Some(p), None) => Some(p),
            (None, Some(e)) => Some(e),
            (None, None) => None,
        }
    }

    fn project_name_from_cwd(&self, cwd: &str) -> Option<String> {
        if cwd.is_empty() || cwd == "/" {
            return None;
        }
        let home_str = dirs::home_dir()
            .map(|h| h.display().to_string())
            .unwrap_or_default();
        if !home_str.is_empty() && cwd == home_str {
            return None;
        }

        {
            let cache = self.pkg_name_cache.lock();
            if let Some(cached) = cache.get(cwd) {
                return cached.clone();
            }
        }

        let path = Path::new(cwd);
        let mut found: Option<String> = None;

        // 读取 package.json 的 name 字段（如存在）
        let pkg_path = path.join("package.json");
        if let Ok(content) = fs::read_to_string(&pkg_path) {
            if let Ok(val) = serde_json::from_str::<Value>(&content) {
                if let Some(n) = val.get("name").and_then(|v| v.as_str()) {
                    let trimmed = n.trim();
                    if !trimmed.is_empty() {
                        found = Some(trimmed.to_string());
                    }
                }
            }
        }

        // 若无 package.json，退回到目录名
        if found.is_none() {
            if let Some(dir_name) = path.file_name().and_then(|s| s.to_str()) {
                if !is_generic_dir(dir_name) {
                    found = Some(dir_name.to_string());
                }
            }
        }

        self.pkg_name_cache
            .lock()
            .insert(cwd.to_string(), found.clone());
        found
    }
}

fn is_generic_dir(name: &str) -> bool {
    matches!(
        name,
        "" | "/"
            | "."
            | ".."
            | "src"
            | "dist"
            | "build"
            | "bin"
            | "lib"
            | "app"
            | "server"
            | "node_modules"
            | ".bin"
            | "_npx"
            | ".cache"
            | "Users"
            | "Volumes"
            | "tmp"
            | "var"
    )
}

fn extract_project_from_args(args: &[String]) -> Option<String> {
    // 优先识别形如 /path/to/<project>/node_modules/... 的路径
    for arg in args.iter().skip(1) {
        let cleaned = arg.strip_prefix("file://").unwrap_or(arg);
        if let Some((before_nm, _)) = cleaned.split_once("/node_modules/") {
            if let Some(parent) = Path::new(before_nm).file_name().and_then(|s| s.to_str()) {
                if !is_generic_dir(parent) && parent.len() < 48 && !parent.starts_with("bridge-deps") {
                    // 过滤 npx hash 目录（例如 b3e1f21a040364de）
                    let looks_hex_hash =
                        parent.len() >= 12 && parent.chars().all(|c| c.is_ascii_hexdigit());
                    if !looks_hex_hash {
                        return Some(parent.to_string());
                    }
                }
            }
        }
    }

    // 若参数里有 --cwd <path>
    let mut iter = args.iter().skip(1);
    while let Some(arg) = iter.next() {
        if arg == "--cwd" {
            if let Some(dir) = iter.next() {
                if let Some(base) = Path::new(dir).file_name().and_then(|s| s.to_str()) {
                    if !is_generic_dir(base) {
                        return Some(base.to_string());
                    }
                }
            }
        }
    }

    None
}

fn extract_entry_from_args(args: &[String]) -> Option<String> {
    if args.len() <= 1 {
        return None;
    }

    let mut i = 1;
    let mut bin_tool: Option<String> = None;
    let mut script_candidate: Option<String> = None;

    while i < args.len() {
        let arg = &args[i];
        // 跳过常见的带值选项
        if matches!(
            arg.as_str(),
            "-r" | "--require"
                | "--import"
                | "--loader"
                | "--experimental-loader"
                | "--cwd"
                | "--port"
                | "-p"
                | "--host"
                | "-H"
                | "--config"
                | "-c"
                | "-e"
                | "--eval"
        ) {
            i += 2;
            continue;
        }
        if arg == "-m" || arg == "-jar" {
            if let Some(val) = args.get(i + 1) {
                let base = Path::new(val)
                    .file_name()
                    .and_then(|s| s.to_str())
                    .unwrap_or(val);
                return Some(base.to_string());
            }
            i += 2;
            continue;
        }
        if arg.starts_with('-') {
            i += 1;
            continue;
        }

        // 识别 node_modules/.bin/<tool> 或常见包装器 (tsx/dist/cli.mjs 等)
        if let Some((_, bin_name)) = arg.split_once("/node_modules/.bin/") {
            let tool = bin_name.to_string();
            let sub = args
                .get(i + 1)
                .filter(|s| !s.starts_with('-') && !s.contains('/') && s.len() <= 16);
            bin_tool = Some(match sub {
                Some(s) => format!("{} {}", tool, s),
                None => tool,
            });
            i += 1;
            continue;
        }

        // 跳过 tsx/dist/cli.mjs 这类运行器本身，继续往后找真正的业务入口脚本
        if arg.contains("/tsx/dist/cli.") || arg.contains("/ts-node/dist/bin.") {
            i += 1;
            continue;
        }

        // 识别形如 /node_modules/<pkg>/dist/.../foo.js 的包名
        if let Some((_, after_nm)) = arg.split_once("/node_modules/") {
            let mut segs = after_nm.split('/');
            let first = segs.next().unwrap_or("");
            let pkg = if first.starts_with('@') {
                let second = segs.next().unwrap_or("");
                format!("{}/{}", first, second)
            } else {
                first.to_string()
            };
            if !pkg.is_empty() && script_candidate.is_none() {
                script_candidate = Some(pkg);
            }
            i += 1;
            continue;
        }

        // 普通业务脚本路径：保留最有信息量的最后 1~2 段（如 src/index.js、server/index.ts）
        let compact = compact_script_path(arg);
        if !compact.is_empty() {
            script_candidate = Some(compact);
            break;
        }
        i += 1;
    }

    bin_tool.or(script_candidate)
}

fn compact_script_path(raw: &str) -> String {
    let cleaned = raw.strip_prefix("file://").unwrap_or(raw);
    let parts: Vec<&str> = cleaned.split('/').filter(|s| !s.is_empty()).collect();
    match parts.len() {
        0 => String::new(),
        1 => parts[0].to_string(),
        _ => {
            let last = parts[parts.len() - 1];
            let prev = parts[parts.len() - 2];
            if matches!(prev, "src" | "server" | "app" | "api" | "scripts" | "dist" | "bin") {
                format!("{}/{}", prev, last)
            } else {
                last.to_string()
            }
        }
    }
}

pub fn kill_process_by_pid(pid: u32, force: bool) -> Result<(), String> {
    if pid <= 1 {
        return Err("禁止终止核心系统进程 (PID <= 1)".to_string());
    }
    let sig = if force { libc::SIGKILL } else { libc::SIGTERM };
    let ret = unsafe { libc::kill(pid as libc::pid_t, sig) };
    if ret == 0 {
        Ok(())
    } else {
        let err = std::io::Error::last_os_error();
        if err.raw_os_error() == Some(libc::EPERM) {
            Err(format!("权限不足，无法终止 PID {}（可能属于 root 或系统保护进程）", pid))
        } else if err.raw_os_error() == Some(libc::ESRCH) {
            Err(format!("进程 PID {} 已退出", pid))
        } else {
            Err(format!("终止进程失败: {}", err))
        }
    }
}

fn settings_file_path() -> Option<PathBuf> {
    dirs::config_dir().map(|d| d.join("nexobento").join("settings.json"))
}

pub fn load_settings() -> AppSettings {
    let Some(path) = settings_file_path() else {
        return AppSettings::default();
    };
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<AppSettings>(&s).ok())
        .unwrap_or_default()
}

pub fn save_settings(settings: &AppSettings) -> Result<(), String> {
    let path = settings_file_path().ok_or_else(|| "无法定位配置目录".to_string())?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建配置目录失败: {}", e))?;
    }
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    fs::write(&tmp, json).map_err(|e| format!("写入临时配置失败: {}", e))?;
    fs::rename(&tmp, &path).map_err(|e| format!("替换配置文件失败: {}", e))?;
    Ok(())
}
