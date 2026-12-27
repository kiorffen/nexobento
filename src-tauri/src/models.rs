use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub brand: String,
    pub usage_percent: f32,
    pub physical_cores: usize,
    pub logical_cores: usize,
    pub per_core_usage: Vec<f32>,
    pub load_avg: [f64; 3],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub available: bool,
    pub model: String,
    pub device_utilization: f32,
    pub renderer_utilization: f32,
    pub tiler_utilization: f32,
    pub in_use_memory_bytes: u64,
    pub alloc_memory_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryInfo {
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub free_bytes: u64,
    pub swap_total_bytes: u64,
    pub swap_used_bytes: u64,
    pub usage_percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInfo {
    pub rx_bytes_per_sec: u64,
    pub tx_bytes_per_sec: u64,
    pub total_rx_bytes: u64,
    pub total_tx_bytes: u64,
    pub primary_interface: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskVolume {
    pub id: String,
    pub name: String,
    pub mount_point: String,
    pub device: String,
    pub fs_type: String,
    pub protocol: String,
    pub is_external: bool,
    pub is_solid_state: bool,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub usage_percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessItem {
    pub pid: u32,
    pub parent_pid: Option<u32>,
    pub name: String,
    pub cmd: String,
    pub exe: String,
    pub cwd: String,
    pub service_label: Option<String>,
    pub user: String,
    pub status: String,
    pub cpu_percent: f32,
    pub memory_bytes: u64,
    pub virtual_memory_bytes: u64,
    pub ports: Vec<String>,
    pub start_time: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PortBinding {
    pub id: String,
    /// 宿主机外部监听端口
    pub port: u16,
    pub bind_address: String,
    pub protocol: String,
    /// "host" | "docker"
    pub source: String,
    pub pid: Option<u32>,
    pub owner_name: String,
    pub owner_meta: String,
    pub service_label: Option<String>,
    pub cwd: Option<String>,
    pub cmd: Option<String>,
    pub container_id: Option<String>,
    /// 容器内部端口描述（如 "80/tcp"）
    pub container_port: Option<String>,
    pub cpu_percent: f32,
    pub memory_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DockerPortMapping {
    pub host_ip: String,
    /// 宿主机外部端口（映射到本机的端口）
    pub host_port: Option<u16>,
    /// 容器内部端口
    pub container_port: u16,
    pub protocol: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DockerContainer {
    pub id: String,
    pub short_id: String,
    pub name: String,
    pub image: String,
    pub state: String,
    pub status: String,
    pub created: i64,
    pub ports: Vec<DockerPortMapping>,
    pub cpu_percent: f32,
    pub memory_bytes: u64,
    pub memory_limit_bytes: u64,
    pub net_rx_bytes: u64,
    pub net_tx_bytes: u64,
    pub block_read_bytes: u64,
    pub block_write_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DockerImage {
    pub id: String,
    pub short_id: String,
    pub repo_tags: Vec<String>,
    pub size_bytes: u64,
    pub created: i64,
    pub containers_count: usize,
    pub is_dangling: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DockerSnapshot {
    pub available: bool,
    pub socket_path: String,
    pub engine_version: String,
    pub error: Option<String>,
    pub running_count: usize,
    pub total_count: usize,
    pub images_count: usize,
    pub containers: Vec<DockerContainer>,
    pub images: Vec<DockerImage>,
    pub updated_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemSnapshot {
    pub timestamp_ms: u64,
    pub os_version: String,
    pub host_name: String,
    pub uptime_secs: u64,
    pub total_process_count: usize,
    pub cpu: CpuInfo,
    pub gpu: GpuInfo,
    pub memory: MemoryInfo,
    pub network: NetworkInfo,
    pub disks: Vec<DiskVolume>,
    pub processes: Vec<ProcessItem>,
    pub ports: Vec<PortBinding>,
    pub docker: DockerSnapshot,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme_id: String,
    /// 0 表示「仅手动刷新」
    pub refresh_interval_ms: u64,
    pub show_system_processes: bool,
    #[serde(default = "default_true")]
    pub pause_when_unfocused: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme_id: "midnight-aurora".to_string(),
            refresh_interval_ms: 5000,
            show_system_processes: true,
            pause_when_unfocused: true,
        }
    }
}
