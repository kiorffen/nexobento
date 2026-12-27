use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::Value;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::UnixStream;
use tokio::time::timeout;

use crate::models::{DockerContainer, DockerImage, DockerPortMapping, DockerSnapshot};

/// 自动探测 macOS 上可用的 Docker Engine Unix Socket
/// 优先级：DOCKER_HOST -> docker context -> Docker Desktop -> OrbStack -> Colima -> /var/run/docker.sock
pub fn discover_docker_socket() -> Option<PathBuf> {
    if let Ok(host) = std::env::var("DOCKER_HOST") {
        if let Some(path) = host.strip_prefix("unix://") {
            let pb = PathBuf::from(path);
            if pb.exists() {
                return Some(pb);
            }
        }
    }

    if let Some(home) = dirs::home_dir() {
        // 检查 ~/.docker/config.json 指定的 currentContext
        let cfg_path = home.join(".docker/config.json");
        if let Ok(content) = std::fs::read_to_string(&cfg_path) {
            if let Ok(json) = serde_json::from_str::<Value>(&content) {
                if let Some(ctx) = json.get("currentContext").and_then(|v| v.as_str()) {
                    if let Some(ctx_sock) = find_context_socket(&home, ctx) {
                        if ctx_sock.exists() {
                            return Some(ctx_sock);
                        }
                    }
                }
            }
        }

        let candidates = [
            home.join(".docker/run/docker.sock"),
            home.join(".orbstack/run/docker.sock"),
            home.join(".colima/default/docker.sock"),
            home.join(".rd/docker.sock"),
            PathBuf::from("/var/run/docker.sock"),
        ];
        for p in candidates {
            if p.exists() {
                return Some(p);
            }
        }
    } else {
        let p = PathBuf::from("/var/run/docker.sock");
        if p.exists() {
            return Some(p);
        }
    }
    None
}

fn find_context_socket(home: &Path, context_name: &str) -> Option<PathBuf> {
    let meta_dir = home.join(".docker/contexts/meta");
    let entries = std::fs::read_dir(meta_dir).ok()?;
    for entry in entries.flatten() {
        let meta_file = entry.path().join("meta.json");
        if let Ok(text) = std::fs::read_to_string(&meta_file) {
            if let Ok(v) = serde_json::from_str::<Value>(&text) {
                if v.get("Name").and_then(|n| n.as_str()) == Some(context_name) {
                    if let Some(host) = v
                        .pointer("/Endpoints/docker/Host")
                        .and_then(|h| h.as_str())
                    {
                        if let Some(p) = host.strip_prefix("unix://") {
                            return Some(PathBuf::from(p));
                        }
                    }
                }
            }
        }
    }
    None
}

/// 轻量异步 HTTP/1.1 over Unix Domain Socket 请求，避免 CLI 冷启动和 GUI $PATH 丢失问题
async fn uds_http_request(
    socket_path: &Path,
    method: &str,
    path: &str,
    timeout_secs: u64,
) -> Result<(u16, Vec<u8>), String> {
    let fut = async {
        let mut stream = UnixStream::connect(socket_path)
            .await
            .map_err(|e| format!("无法连接 Docker Socket ({}): {}", socket_path.display(), e))?;

        let req = format!(
            "{} {} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nAccept: application/json\r\n\r\n",
            method, path
        );
        stream
            .write_all(req.as_bytes())
            .await
            .map_err(|e| format!("写入 Docker 请求失败: {}", e))?;

        let mut raw = Vec::with_capacity(8192);
        stream
            .read_to_end(&mut raw)
            .await
            .map_err(|e| format!("读取 Docker 响应失败: {}", e))?;

        parse_http_response(&raw)
    };

    timeout(Duration::from_secs(timeout_secs), fut)
        .await
        .map_err(|_| format!("Docker API 请求超时 ({})", path))?
}

fn parse_http_response(raw: &[u8]) -> Result<(u16, Vec<u8>), String> {
    let header_end = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or_else(|| "Docker 响应格式异常".to_string())?;

    let header_str = String::from_utf8_lossy(&raw[..header_end]);
    let mut lines = header_str.lines();
    let status_line = lines.next().unwrap_or("");
    let status = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(500);

    let is_chunked = lines.any(|l| {
        let lower = l.to_ascii_lowercase();
        lower.starts_with("transfer-encoding:") && lower.contains("chunked")
    });

    let body_raw = &raw[header_end + 4..];
    let body = if is_chunked {
        decode_chunked(body_raw)
    } else {
        body_raw.to_vec()
    };

    Ok((status, body))
}

fn decode_chunked(data: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(data.len());
    let mut i = 0;
    while i < data.len() {
        let Some(crlf_rel) = data[i..].windows(2).position(|w| w == b"\r\n") else {
            break;
        };
        let size_line = String::from_utf8_lossy(&data[i..i + crlf_rel]);
        let size_hex = size_line.split(';').next().unwrap_or("").trim();
        let Ok(chunk_size) = usize::from_str_radix(size_hex, 16) else {
            break;
        };
        i += crlf_rel + 2;
        if chunk_size == 0 {
            break;
        }
        let end = (i + chunk_size).min(data.len());
        out.extend_from_slice(&data[i..end]);
        i = (end + 2).min(data.len());
    }
    out
}

/// 采集 Docker 快照：支持按需关闭 22 路并发 stats 与全量镜像查询，极大降低空闲 CPU 开销
pub async fn fetch_docker_snapshot(
    include_stats: bool,
    include_images: bool,
    prev_images: Option<&[DockerImage]>,
) -> DockerSnapshot {
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;

    let Some(sock) = discover_docker_socket() else {
        return DockerSnapshot {
            available: false,
            error: Some("未检测到运行中的 Docker / OrbStack / Colima 服务".to_string()),
            updated_at_ms: now_ms,
            ..Default::default()
        };
    };

    let sock_str = sock.display().to_string();

    // 1. 探测引擎版本
    let version = match uds_http_request(&sock, "GET", "/version", 2).await {
        Ok((200, body)) => serde_json::from_slice::<Value>(&body)
            .ok()
            .and_then(|v| v.get("Version").and_then(|s| s.as_str()).map(|s| s.to_string()))
            .unwrap_or_else(|| "unknown".to_string()),
        Ok((code, _)) => {
            return DockerSnapshot {
                available: false,
                socket_path: sock_str,
                error: Some(format!("Docker 引擎响应异常 (HTTP {})", code)),
                updated_at_ms: now_ms,
                ..Default::default()
            };
        }
        Err(e) => {
            return DockerSnapshot {
                available: false,
                socket_path: sock_str,
                error: Some(e),
                updated_at_ms: now_ms,
                ..Default::default()
            };
        }
    };

    // 2. 拉取容器列表（镜像列表仅在需要时拉取，避免每次轮询传输 100+ 镜像 JSON）
    let containers_res = uds_http_request(&sock, "GET", "/containers/json?all=1", 4).await;
    let raw_images: Option<Vec<Value>> = if include_images {
        match uds_http_request(&sock, "GET", "/images/json", 4).await {
            Ok((200, body)) => Some(serde_json::from_slice(&body).unwrap_or_default()),
            _ => Some(Vec::new()),
        }
    } else {
        None
    };

    let raw_containers: Vec<Value> = match containers_res {
        Ok((200, body)) => serde_json::from_slice(&body).unwrap_or_default(),
        _ => Vec::new(),
    };

    let mut containers: Vec<DockerContainer> = Vec::with_capacity(raw_containers.len());
    let mut image_use_counts: HashMap<String, usize> = HashMap::new();

    for c in raw_containers {
        let id = c.get("Id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let short_id = id.chars().take(12).collect::<String>();
        let name = c
            .get("Names")
            .and_then(|v| v.as_array())
            .and_then(|arr| arr.first())
            .and_then(|v| v.as_str())
            .unwrap_or(&short_id)
            .trim_start_matches('/')
            .to_string();
        let image = c
            .get("Image")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let image_id = c
            .get("ImageID")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if !image_id.is_empty() {
            *image_use_counts.entry(image_id).or_insert(0) += 1;
        }
        let state = c
            .get("State")
            .and_then(|v| v.as_str())
            .unwrap_or("unknown")
            .to_string();
        let status = c
            .get("Status")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let created = c.get("Created").and_then(|v| v.as_i64()).unwrap_or(0);

        let ports = parse_docker_ports(c.get("Ports"));

        containers.push(DockerContainer {
            id,
            short_id,
            name,
            image,
            state,
            status,
            created,
            ports,
            cpu_percent: 0.0,
            memory_bytes: 0,
            memory_limit_bytes: 0,
            net_rx_bytes: 0,
            net_tx_bytes: 0,
            block_read_bytes: 0,
            block_write_bytes: 0,
        });
    }

    // 3. 仅在需要统计数据时并发采样容器 stats（未打开 Docker 页时不触发 22 路并发统计）
    if include_stats {
        let mut handles = Vec::new();
        for (idx, c) in containers.iter().enumerate() {
            if c.state == "running" {
                let s = sock.clone();
                let cid = c.id.clone();
                handles.push(tokio::spawn(async move {
                    let path = format!("/containers/{}/stats?stream=false&one-shot=false", cid);
                    let stat = uds_http_request(&s, "GET", &path, 5).await.ok().and_then(
                        |(code, body)| {
                            if code == 200 {
                                serde_json::from_slice::<Value>(&body).ok()
                            } else {
                                None
                            }
                        },
                    );
                    (idx, stat)
                }));
            }
        }

        for h in handles {
            if let Ok((idx, Some(stat))) = h.await {
                apply_container_stats(&mut containers[idx], &stat);
            }
        }
    }

    // 运行中优先，其次按内存降序
    containers.sort_by(|a, b| {
        let a_run = a.state == "running";
        let b_run = b.state == "running";
        b_run
            .cmp(&a_run)
            .then(b.memory_bytes.cmp(&a.memory_bytes))
            .then(a.name.cmp(&b.name))
    });

    let running_count = containers.iter().filter(|c| c.state == "running").count();
    let total_count = containers.len();

    let images: Vec<DockerImage> = if let Some(raw_imgs) = raw_images {
        let mut imgs: Vec<DockerImage> = raw_imgs
            .into_iter()
            .map(|img| {
                let id = img.get("Id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let short_id = id
                    .strip_prefix("sha256:")
                    .unwrap_or(&id)
                    .chars()
                    .take(12)
                    .collect();
                let repo_tags: Vec<String> = img
                    .get("RepoTags")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|x| x.as_str().map(|s| s.to_string()))
                            .collect()
                    })
                    .unwrap_or_default();
                let is_dangling = repo_tags.is_empty()
                    || repo_tags.iter().all(|t| t == "<none>:<none>");
                let size_bytes = img.get("Size").and_then(|v| v.as_u64()).unwrap_or(0);
                let created = img.get("Created").and_then(|v| v.as_i64()).unwrap_or(0);
                let containers_count = image_use_counts.get(&id).copied().unwrap_or(0);

                DockerImage {
                    id,
                    short_id,
                    repo_tags,
                    size_bytes,
                    created,
                    containers_count,
                    is_dangling,
                }
            })
            .collect();
        imgs.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
        imgs
    } else {
        prev_images.map(|s| s.to_vec()).unwrap_or_default()
    };

    let images_count = images.len();

    DockerSnapshot {
        available: true,
        socket_path: sock_str,
        engine_version: version,
        error: None,
        running_count,
        total_count,
        images_count,
        containers,
        images,
        updated_at_ms: now_ms,
    }
}

fn parse_docker_ports(ports_val: Option<&Value>) -> Vec<DockerPortMapping> {
    let Some(arr) = ports_val.and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    // 去重 0.0.0.0 与 :: 同一端口重复展示
    let mut seen: HashSet<(Option<u16>, u16, String)> = HashSet::new();

    for p in arr {
        let container_port = p.get("PrivatePort").and_then(|v| v.as_u64()).unwrap_or(0) as u16;
        if container_port == 0 {
            continue;
        }
        let host_port = p.get("PublicPort").and_then(|v| v.as_u64()).map(|v| v as u16);
        let host_ip = p.get("IP").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let protocol = p
            .get("Type")
            .and_then(|v| v.as_str())
            .unwrap_or("tcp")
            .to_string();

        if seen.insert((host_port, container_port, protocol.clone())) {
            out.push(DockerPortMapping {
                host_ip,
                host_port,
                container_port,
                protocol,
            });
        }
    }

    // 优先展示有宿主机外部映射的端口
    out.sort_by(|a, b| {
        b.host_port
            .is_some()
            .cmp(&a.host_port.is_some())
            .then(a.host_port.cmp(&b.host_port))
            .then(a.container_port.cmp(&b.container_port))
    });
    out
}

fn apply_container_stats(c: &mut DockerContainer, stat: &Value) {
    // 计算官方 docker stats 同款 CPU% 公式
    let cpu_total = stat
        .pointer("/cpu_stats/cpu_usage/total_usage")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let precpu_total = stat
        .pointer("/precpu_stats/cpu_usage/total_usage")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let sys_cpu = stat
        .pointer("/cpu_stats/system_cpu_usage")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let presys_cpu = stat
        .pointer("/precpu_stats/system_cpu_usage")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let online_cpus = stat
        .pointer("/cpu_stats/online_cpus")
        .and_then(|v| v.as_u64())
        .or_else(|| {
            stat.pointer("/cpu_stats/cpu_usage/percpu_usage")
                .and_then(|v| v.as_array())
                .map(|a| a.len() as u64)
        })
        .unwrap_or(1)
        .max(1);

    let cpu_delta = cpu_total.saturating_sub(precpu_total) as f64;
    let sys_delta = sys_cpu.saturating_sub(presys_cpu) as f64;
    if sys_delta > 0.0 && cpu_delta > 0.0 {
        c.cpu_percent = ((cpu_delta / sys_delta) * (online_cpus as f64) * 100.0) as f32;
    }

    // 内存：扣除 page cache（inactive_file / cache）更贴近 docker stats 读数
    let raw_mem = stat
        .pointer("/memory_stats/usage")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let cache = stat
        .pointer("/memory_stats/stats/inactive_file")
        .and_then(|v| v.as_u64())
        .or_else(|| stat.pointer("/memory_stats/stats/cache").and_then(|v| v.as_u64()))
        .unwrap_or(0);
    c.memory_bytes = raw_mem.saturating_sub(cache);
    c.memory_limit_bytes = stat
        .pointer("/memory_stats/limit")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);

    // 网络 I/O
    if let Some(nets) = stat.get("networks").and_then(|v| v.as_object()) {
        let mut rx = 0u64;
        let mut tx = 0u64;
        for (_, nv) in nets {
            rx = rx.saturating_add(nv.get("rx_bytes").and_then(|v| v.as_u64()).unwrap_or(0));
            tx = tx.saturating_add(nv.get("tx_bytes").and_then(|v| v.as_u64()).unwrap_or(0));
        }
        c.net_rx_bytes = rx;
        c.net_tx_bytes = tx;
    }

    // 块设备读写
    if let Some(entries) = stat
        .pointer("/blkio_stats/io_service_bytes_recursive")
        .and_then(|v| v.as_array())
    {
        for e in entries {
            let op = e.get("op").and_then(|v| v.as_str()).unwrap_or("");
            let val = e.get("value").and_then(|v| v.as_u64()).unwrap_or(0);
            if op.eq_ignore_ascii_case("read") {
                c.block_read_bytes = c.block_read_bytes.saturating_add(val);
            } else if op.eq_ignore_ascii_case("write") {
                c.block_write_bytes = c.block_write_bytes.saturating_add(val);
            }
        }
    }
}

pub async fn container_action(container_id: &str, action: &str) -> Result<(), String> {
    let sock = discover_docker_socket()
        .ok_or_else(|| "未检测到 Docker 服务 Socket".to_string())?;

    let (method, path) = match action {
        "start" => ("POST", format!("/containers/{}/start", container_id)),
        "stop" => ("POST", format!("/containers/{}/stop?t=5", container_id)),
        "restart" => ("POST", format!("/containers/{}/restart?t=5", container_id)),
        "remove" => ("DELETE", format!("/containers/{}?force=true", container_id)),
        _ => return Err(format!("不支持的容器操作: {}", action)),
    };

    let (code, body) = uds_http_request(&sock, method, &path, 15).await?;
    if (200..300).contains(&code) || code == 304 {
        Ok(())
    } else {
        let msg = serde_json::from_slice::<Value>(&body)
            .ok()
            .and_then(|v| v.get("message").and_then(|m| m.as_str()).map(|s| s.to_string()))
            .unwrap_or_else(|| format!("Docker 操作失败 (HTTP {})", code));
        Err(msg)
    }
}

pub async fn fetch_container_logs(container_id: &str, tail: u32) -> Result<Vec<String>, String> {
    let sock = discover_docker_socket()
        .ok_or_else(|| "未检测到 Docker 服务 Socket".to_string())?;
    let path = format!(
        "/containers/{}/logs?stdout=1&stderr=1&tail={}&timestamps=0",
        container_id, tail
    );
    let (code, body) = uds_http_request(&sock, "GET", &path, 5).await?;
    if code != 200 {
        return Err(format!("读取容器日志失败 (HTTP {})", code));
    }

    // 剥离 Docker 多路复用流 8 字节帧头（[stream_type, 0, 0, 0, size_be32]）
    let text = strip_docker_stream_headers(&body);
    let lines: Vec<String> = text
        .lines()
        .map(|l| strip_ansi(l))
        .filter(|l| !l.trim().is_empty())
        .collect();
    Ok(lines)
}

fn strip_docker_stream_headers(raw: &[u8]) -> String {
    let mut out = Vec::with_capacity(raw.len());
    let mut i = 0;
    let mut looks_multiplexed = false;
    if raw.len() >= 8 && (raw[0] == 1 || raw[0] == 2) && raw[1] == 0 && raw[2] == 0 && raw[3] == 0 {
        looks_multiplexed = true;
    }

    if !looks_multiplexed {
        return String::from_utf8_lossy(raw).to_string();
    }

    while i + 8 <= raw.len() {
        let frame_len = u32::from_be_bytes([raw[i + 4], raw[i + 5], raw[i + 6], raw[i + 7]]) as usize;
        i += 8;
        let end = (i + frame_len).min(raw.len());
        out.extend_from_slice(&raw[i..end]);
        i = end;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\x1b' {
            if chars.peek() == Some(&'[') {
                chars.next();
                for nc in chars.by_ref() {
                    if ('@'..='~').contains(&nc) {
                        break;
                    }
                }
            }
        } else if !c.is_control() || c == '\t' {
            out.push(c);
        }
    }
    out
}

pub async fn prune_dangling_images() -> Result<u64, String> {
    let sock = discover_docker_socket()
        .ok_or_else(|| "未检测到 Docker 服务 Socket".to_string())?;
    let (code, body) = uds_http_request(&sock, "POST", "/images/prune", 15).await?;
    if code != 200 {
        return Err(format!("清理悬空镜像失败 (HTTP {})", code));
    }
    let reclaimed = serde_json::from_slice::<Value>(&body)
        .ok()
        .and_then(|v| v.get("SpaceReclaimed").and_then(|s| s.as_u64()))
        .unwrap_or(0);
    Ok(reclaimed)
}

pub async fn remove_image(image_id: &str) -> Result<(), String> {
    let sock = discover_docker_socket()
        .ok_or_else(|| "未检测到 Docker 服务 Socket".to_string())?;
    let path = format!("/images/{}", image_id);
    let (code, body) = uds_http_request(&sock, "DELETE", &path, 15).await?;
    if (200..300).contains(&code) {
        Ok(())
    } else {
        let msg = serde_json::from_slice::<Value>(&body)
            .ok()
            .and_then(|v| v.get("message").and_then(|m| m.as_str()).map(|s| s.to_string()))
            .unwrap_or_else(|| format!("删除镜像失败 (HTTP {})", code));
        Err(msg)
    }
}

/// 在 macOS Terminal 中打开容器交互 Shell
pub fn open_container_terminal(container_name: &str) -> Result<(), String> {
    let safe_name = container_name.replace('"', "").replace('\'', "");
    let script = format!(
        r#"tell application "Terminal"
activate
do script "docker exec -it '{}' sh -c 'command -v bash >/dev/null && exec bash || exec sh'"
end tell"#,
        safe_name
    );
    let out = Command::new("/usr/bin/osascript")
        .args(["-e", &script])
        .output()
        .map_err(|e| format!("无法打开终端: {}", e))?;
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}
