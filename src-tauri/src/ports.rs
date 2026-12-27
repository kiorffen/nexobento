use std::collections::{HashMap, HashSet};
use std::process::Command;

use crate::models::{DockerSnapshot, PortBinding, ProcessItem};

/// 采集宿主机监听端口，并与 Docker 容器外部端口映射进行穿透合并
pub fn collect_ports(
    processes: &[ProcessItem],
    docker: &DockerSnapshot,
) -> (Vec<PortBinding>, HashMap<u32, Vec<String>>) {
    let proc_map: HashMap<u32, &ProcessItem> = processes.iter().map(|p| (p.pid, p)).collect();
    let mut pid_ports: HashMap<u32, Vec<String>> = HashMap::new();
    let mut bindings: Vec<PortBinding> = Vec::new();
    let mut docker_host_ports: HashSet<(u16, String)> = HashSet::new();

    // 1. 先收集运行中 Docker 容器暴露到宿主机的外部端口，避免在端口列表里只看到模糊的 com.docker.backend
    for container in &docker.containers {
        if container.state != "running" {
            continue;
        }
        let mut seen_c_port: HashSet<(u16, u16, String)> = HashSet::new();
        for pm in &container.ports {
            let Some(host_port) = pm.host_port else {
                continue;
            };
            let proto = pm.protocol.to_uppercase();
            if !seen_c_port.insert((host_port, pm.container_port, proto.clone())) {
                continue;
            }
            docker_host_ports.insert((host_port, proto.clone()));
            let bind_addr = if pm.host_ip.is_empty() || pm.host_ip == "::" {
                format!("0.0.0.0:{}", host_port)
            } else {
                format!("{}:{}", pm.host_ip, host_port)
            };

            bindings.push(PortBinding {
                id: format!("docker-{}-{}-{}", container.short_id, host_port, proto),
                port: host_port,
                bind_address: bind_addr,
                protocol: proto,
                source: "docker".to_string(),
                pid: None,
                owner_name: container.name.clone(),
                owner_meta: container.image.clone(),
                service_label: None,
                cwd: None,
                cmd: None,
                container_id: Some(container.id.clone()),
                container_port: Some(format!("{}/{}", pm.container_port, pm.protocol)),
                cpu_percent: container.cpu_percent,
                memory_bytes: container.memory_bytes,
            });
        }
    }

    // 2. 通过 /usr/sbin/lsof 采集宿主机 TCP LISTEN 端口（不解析主机名和服务名，速度极快）
    if let Ok(out) = Command::new("/usr/sbin/lsof")
        .args(["-nP", "-iTCP", "-sTCP:LISTEN"])
        .output()
    {
        if out.status.success() {
            let text = String::from_utf8_lossy(&out.stdout);
            let mut seen_host: HashSet<(u32, u16, String)> = HashSet::new();

            for line in text.lines().skip(1) {
                let parts: Vec<&str> = line.split_whitespace().collect();
                if parts.len() < 9 {
                    continue;
                }
                let raw_cmd = parts[0];
                let Ok(pid) = parts[1].parse::<u32>() else {
                    continue;
                };
                let proto = parts[7].to_uppercase();
                // NAME 通常位于 parts[8]，形如 "127.0.0.1:8787" 或 "*:3001" 或 "[::1]:5432"
                let name_col = parts[8];
                let Some((addr, port)) = parse_lsof_endpoint(name_col) else {
                    continue;
                };

                // 关联到进程的端口芯片列表（无论是否 Docker 代理进程，都在进程表里可见）
                let port_label = format!("{}:{}", addr, port);
                let entry = pid_ports.entry(pid).or_default();
                if !entry.contains(&port_label) {
                    entry.push(port_label.clone());
                }

                // 如果该端口已被精准识别为 Docker 容器外部映射，且当前进程是 Docker 代理进程，则不重复列出模糊的宿主机代理项
                let proc_info = proc_map.get(&pid).copied();
                let owner_name = proc_info
                    .map(|p| p.name.clone())
                    .unwrap_or_else(|| raw_cmd.to_string());
                let is_docker_proxy = owner_name.to_lowercase().contains("docker")
                    || owner_name.to_lowercase().contains("vpnkit")
                    || owner_name.to_lowercase().contains("orbstack")
                    || owner_name.to_lowercase().contains("limactl");

                if is_docker_proxy && docker_host_ports.contains(&(port, proto.clone())) {
                    continue;
                }

                if !seen_host.insert((pid, port, proto.clone())) {
                    continue;
                }

                bindings.push(PortBinding {
                    id: format!("host-{}-{}-{}", pid, port, proto),
                    port,
                    bind_address: port_label,
                    protocol: proto,
                    source: "host".to_string(),
                    pid: Some(pid),
                    owner_name,
                    owner_meta: format!("PID {}", pid),
                    service_label: proc_info.and_then(|p| p.service_label.clone()),
                    cwd: proc_info
                        .map(|p| p.cwd.clone())
                        .filter(|s| !s.is_empty()),
                    cmd: proc_info
                        .map(|p| p.cmd.clone())
                        .filter(|s| !s.is_empty()),
                    container_id: None,
                    container_port: None,
                    cpu_percent: proc_info.map(|p| p.cpu_percent).unwrap_or(0.0),
                    memory_bytes: proc_info.map(|p| p.memory_bytes).unwrap_or(0),
                });
            }
        }
    }

    bindings.sort_by(|a, b| a.port.cmp(&b.port).then(a.source.cmp(&b.source)));
    (bindings, pid_ports)
}

fn parse_lsof_endpoint(raw: &str) -> Option<(String, u16)> {
    let cleaned = raw.split("->").next().unwrap_or(raw);
    let idx = cleaned.rfind(':')?;
    let host = &cleaned[..idx];
    let port_str = &cleaned[idx + 1..];
    let port = port_str.parse::<u16>().ok()?;
    Some((host.to_string(), port))
}
