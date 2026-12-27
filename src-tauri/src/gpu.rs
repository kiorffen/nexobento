use std::process::Command;

use crate::models::GpuInfo;

/// 零 sudo 采集 macOS Apple Silicon / IOKit GPU 指标
pub fn read_gpu_info() -> GpuInfo {
    let output = Command::new("/usr/sbin/ioreg")
        .args(["-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"])
        .output();

    let Ok(out) = output else {
        return unavailable_gpu();
    };
    if !out.status.success() {
        return unavailable_gpu();
    }

    let text = String::from_utf8_lossy(&out.stdout);
    let mut model = String::new();
    let mut perf_line = String::new();

    for line in text.lines() {
        let trimmed = line.trim();
        if model.is_empty() && trimmed.starts_with("\"model\"") {
            if let Some(val) = extract_quoted_value(trimmed) {
                model = val;
            }
        }
        if trimmed.starts_with("\"PerformanceStatistics\"") {
            perf_line = trimmed.to_string();
        }
    }

    if perf_line.is_empty() && model.is_empty() {
        return unavailable_gpu();
    }

    let device_utilization = extract_perf_num(&perf_line, "\"Device Utilization %\"").unwrap_or(0) as f32;
    let renderer_utilization = extract_perf_num(&perf_line, "\"Renderer Utilization %\"").unwrap_or(0) as f32;
    let tiler_utilization = extract_perf_num(&perf_line, "\"Tiler Utilization %\"").unwrap_or(0) as f32;
    let in_use_memory_bytes = extract_perf_num(&perf_line, "\"In use system memory\"").unwrap_or(0);
    let alloc_memory_bytes = extract_perf_num(&perf_line, "\"Alloc system memory\"").unwrap_or(0);

    GpuInfo {
        available: true,
        model: if model.is_empty() {
            "Apple GPU".to_string()
        } else {
            model
        },
        device_utilization,
        renderer_utilization,
        tiler_utilization,
        in_use_memory_bytes,
        alloc_memory_bytes,
    }
}

fn unavailable_gpu() -> GpuInfo {
    GpuInfo {
        available: false,
        model: "未检测到 GPU".to_string(),
        device_utilization: 0.0,
        renderer_utilization: 0.0,
        tiler_utilization: 0.0,
        in_use_memory_bytes: 0,
        alloc_memory_bytes: 0,
    }
}

fn extract_quoted_value(line: &str) -> Option<String> {
    let (_, rhs) = line.split_once('=')?;
    let trimmed = rhs.trim();
    let stripped = trimmed.strip_prefix('"')?.strip_suffix('"')?;
    Some(stripped.to_string())
}

fn extract_perf_num(line: &str, key: &str) -> Option<u64> {
    let idx = line.find(key)?;
    let rest = &line[idx + key.len()..];
    let (_, after_eq) = rest.split_once('=')?;
    let digits: String = after_eq
        .trim_start()
        .chars()
        .take_while(|c| c.is_ascii_digit())
        .collect();
    digits.parse::<u64>().ok()
}
