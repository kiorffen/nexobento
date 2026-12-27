use std::collections::{HashMap, HashSet};
use std::process::Command;

use parking_lot::Mutex;

use crate::models::DiskVolume;

#[derive(Debug, Clone)]
struct DiskStaticMeta {
    name: String,
    fs_type: String,
    protocol: String,
    is_external: bool,
    is_solid_state: bool,
}

pub struct DiskCollector {
    meta_cache: Mutex<HashMap<String, DiskStaticMeta>>,
}

impl DiskCollector {
    pub fn new() -> Self {
        Self {
            meta_cache: Mutex::new(HashMap::new()),
        }
    }

    /// 采集主硬盘与所有挂载的外接硬盘，自动合并 macOS APFS 共享容器避免重复计算
    pub fn read_disks(&self) -> Vec<DiskVolume> {
        let output = Command::new("/bin/df").args(["-k"]).output();
        let Ok(out) = output else {
            return Vec::new();
        };
        if !out.status.success() {
            return Vec::new();
        }

        let text = String::from_utf8_lossy(&out.stdout);
        let mut results: Vec<DiskVolume> = Vec::new();
        let mut seen_mounts: HashSet<String> = HashSet::new();
        let mut root_container_prefix: Option<String> = None;

        // 第一遍找出根卷所属的 APFS 容器前缀（例如 /dev/disk3s1s1 -> /dev/disk3）
        for line in text.lines().skip(1) {
            if let Some((dev, _, _, _, mount)) = parse_df_line(line) {
                if mount == "/" && dev.starts_with("/dev/disk") {
                    root_container_prefix = extract_disk_base(&dev);
                    break;
                }
            }
        }

        for line in text.lines().skip(1) {
            let Some((dev, total_kb, _used_kb, avail_kb, mount)) = parse_df_line(line) else {
                continue;
            };

            if !dev.starts_with("/dev/") {
                continue;
            }

            // 过滤 macOS 内部系统分卷，仅保留主系统卷 `/` 与 `/Volumes/*` 用户及外接挂载卷
            if mount != "/" && !mount.starts_with("/Volumes/") {
                continue;
            }
            if mount == "/Volumes/Recovery"
                || mount == "/Volumes/VM"
                || mount == "/Volumes/Preboot"
                || mount == "/Volumes/Update"
            {
                continue;
            }
            // 若 `/Volumes/*` 实际与根卷共享同一个 APFS 容器（如 Data 分卷映射），跳过防止重复
            if mount != "/" {
                if let (Some(ref root_base), Some(cur_base)) =
                    (&root_container_prefix, extract_disk_base(&dev))
                {
                    if root_base == &cur_base {
                        continue;
                    }
                }
            }

            if !seen_mounts.insert(mount.clone()) {
                continue;
            }

            let total_bytes = total_kb.saturating_mul(1024);
            let available_bytes = avail_kb.saturating_mul(1024);
            if total_bytes == 0 {
                continue;
            }
            // 在 macOS APFS 容器中，total - available 才能准确反映容器真实整体已用空间（包含 Data + 系统 + VM）
            let used_bytes = total_bytes.saturating_sub(available_bytes);
            let usage_percent = ((used_bytes as f64 / total_bytes as f64) * 100.0) as f32;

            let meta = self.get_or_fetch_meta(&mount, &dev);

            results.push(DiskVolume {
                id: format!("{}:{}", dev, mount),
                name: meta.name,
                mount_point: mount,
                device: dev,
                fs_type: meta.fs_type,
                protocol: meta.protocol,
                is_external: meta.is_external,
                is_solid_state: meta.is_solid_state,
                total_bytes,
                used_bytes,
                available_bytes,
                usage_percent,
            });
        }

        // 主硬盘排在最前，其余按名称排序
        results.sort_by(|a, b| {
            let a_root = a.mount_point == "/";
            let b_root = b.mount_point == "/";
            b_root
                .cmp(&a_root)
                .then(a.is_external.cmp(&b.is_external))
                .then(a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });

        results
    }

    fn get_or_fetch_meta(&self, mount: &str, dev: &str) -> DiskStaticMeta {
        {
            let cache = self.meta_cache.lock();
            if let Some(m) = cache.get(mount) {
                return m.clone();
            }
        }

        let meta = query_diskutil_meta(mount, dev);
        let mut cache = self.meta_cache.lock();
        cache.insert(mount.to_string(), meta.clone());
        meta
    }

    pub fn invalidate_cache(&self) {
        self.meta_cache.lock().clear();
    }
}

fn parse_df_line(line: &str) -> Option<(String, u64, u64, u64, String)> {
    // macOS `df -k` 列：Filesystem 1024-blocks Used Available Capacity iused ifree %iused Mounted on
    let mut parts = line.split_whitespace();
    let dev = parts.next()?.to_string();
    let total_kb = parts.next()?.parse::<u64>().ok()?;
    let used_kb = parts.next()?.parse::<u64>().ok()?;
    let avail_kb = parts.next()?.parse::<u64>().ok()?;
    let _cap = parts.next()?;
    let _iused = parts.next()?;
    let _ifree = parts.next()?;
    let _iperc = parts.next()?;

    // Mounted on 可能包含空格（如 /Volumes/My External SSD）
    let rest: Vec<&str> = parts.collect();
    if rest.is_empty() {
        return None;
    }
    let mount = rest.join(" ");
    Some((dev, total_kb, used_kb, avail_kb, mount))
}

fn extract_disk_base(dev: &str) -> Option<String> {
    // /dev/disk3s1s1 -> /dev/disk3
    let after = dev.strip_prefix("/dev/disk")?;
    let digits: String = after.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        None
    } else {
        Some(format!("/dev/disk{}", digits))
    }
}

fn query_diskutil_meta(mount: &str, dev: &str) -> DiskStaticMeta {
    let fallback_name = if mount == "/" {
        "Macintosh HD".to_string()
    } else {
        mount
            .rsplit('/')
            .next()
            .filter(|s| !s.is_empty())
            .unwrap_or(dev)
            .to_string()
    };

    let output = Command::new("/usr/sbin/diskutil")
        .args(["info", mount])
        .output();

    let Ok(out) = output else {
        return DiskStaticMeta {
            name: fallback_name,
            fs_type: "APFS".to_string(),
            protocol: if mount == "/" {
                "Internal".to_string()
            } else {
                "External".to_string()
            },
            is_external: mount != "/",
            is_solid_state: true,
        };
    };

    let text = String::from_utf8_lossy(&out.stdout);
    let mut name = fallback_name;
    let mut fs_type = "APFS".to_string();
    let mut protocol = String::new();
    let mut is_external = mount != "/";
    let mut is_solid_state = true;

    for line in text.lines() {
        let Some((k, v)) = line.split_once(':') else {
            continue;
        };
        let key = k.trim();
        let val = v.trim();
        match key {
            "Volume Name" if !val.is_empty() && val != "Not applicable (no file system)" => {
                name = val.to_string();
            }
            "File System Personality" | "Type (Bundle)" if !val.is_empty() => {
                if key == "File System Personality" || fs_type.is_empty() {
                    fs_type = val.to_string();
                }
            }
            "Protocol" if !val.is_empty() => {
                protocol = val.to_string();
            }
            "Device Location" => {
                is_external = val.eq_ignore_ascii_case("External");
            }
            "Solid State" => {
                is_solid_state = val.eq_ignore_ascii_case("Yes");
            }
            _ => {}
        }
    }

    if protocol.is_empty() {
        protocol = if is_external {
            "External".to_string()
        } else {
            "Apple Fabric".to_string()
        };
    }

    DiskStaticMeta {
        name,
        fs_type,
        protocol,
        is_external,
        is_solid_state,
    }
}

pub fn eject_disk(mount_point: &str) -> Result<String, String> {
    if mount_point == "/" || !mount_point.starts_with("/Volumes/") {
        return Err("不允许推出系统主硬盘".to_string());
    }
    let out = Command::new("/usr/sbin/diskutil")
        .args(["eject", mount_point])
        .output()
        .map_err(|e| format!("调用 diskutil 失败: {}", e))?;

    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if err.is_empty() {
            "推出失败，请确认没有进程正在占用该外接硬盘".to_string()
        } else {
            err
        })
    }
}

pub fn open_in_finder(path: &str) -> Result<(), String> {
    let status = Command::new("/usr/bin/open")
        .arg(path)
        .status()
        .map_err(|e| format!("无法打开 Finder: {}", e))?;
    if status.success() {
        Ok(())
    } else {
        Err("Finder 打开路径失败".to_string())
    }
}
