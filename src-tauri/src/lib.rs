mod collector;
mod disks;
mod docker;
mod gpu;
mod models;
mod ports;

use std::sync::Arc;

use tauri::State;

use collector::{kill_process_by_pid, load_settings, save_settings, AppState};
use models::{AppSettings, DockerSnapshot, SystemSnapshot};

#[tauri::command]
async fn get_system_snapshot(
    state: State<'_, Arc<AppState>>,
    active_tab: Option<String>,
    include_docker_images: Option<bool>,
) -> Result<SystemSnapshot, String> {
    let tab = active_tab.unwrap_or_else(|| "overview".to_string());
    let inc_imgs = include_docker_images.unwrap_or(false);

    // 按当前页面按需刷新 Docker（非 Docker 页不做 22 路并发 stats）
    state.maybe_refresh_docker(&tab, inc_imgs).await;

    let st = Arc::clone(&state);
    tokio::task::spawn_blocking(move || st.collect_snapshot(&tab))
        .await
        .map_err(|e| format!("采集系统快照失败: {}", e))
}

#[tauri::command]
async fn refresh_docker(state: State<'_, Arc<AppState>>) -> Result<DockerSnapshot, String> {
    Ok(state.refresh_docker_now().await)
}

#[tauri::command]
fn kill_process(state: State<'_, Arc<AppState>>, pid: u32, force: bool) -> Result<(), String> {
    kill_process_by_pid(pid, force)?;
    state.invalidate_disk_and_port_cache();
    Ok(())
}

#[tauri::command]
async fn docker_container_action(
    state: State<'_, Arc<AppState>>,
    container_id: String,
    action: String,
) -> Result<DockerSnapshot, String> {
    docker::container_action(&container_id, &action).await?;
    Ok(state.refresh_docker_now().await)
}

#[tauri::command]
async fn get_docker_logs(container_id: String, tail: Option<u32>) -> Result<Vec<String>, String> {
    docker::fetch_container_logs(&container_id, tail.unwrap_or(100)).await
}

#[tauri::command]
async fn prune_docker_images(state: State<'_, Arc<AppState>>) -> Result<(u64, DockerSnapshot), String> {
    let reclaimed = docker::prune_dangling_images().await?;
    let snap = state.refresh_docker_now().await;
    Ok((reclaimed, snap))
}

#[tauri::command]
async fn remove_docker_image(
    state: State<'_, Arc<AppState>>,
    image_id: String,
) -> Result<DockerSnapshot, String> {
    docker::remove_image(&image_id).await?;
    Ok(state.refresh_docker_now().await)
}

#[tauri::command]
fn open_docker_shell(container_name: String) -> Result<(), String> {
    docker::open_container_terminal(&container_name)
}

#[tauri::command]
fn eject_disk_volume(state: State<'_, Arc<AppState>>, mount_point: String) -> Result<String, String> {
    let msg = disks::eject_disk(&mount_point)?;
    state.disks.invalidate_cache();
    state.invalidate_disk_and_port_cache();
    Ok(msg)
}

#[tauri::command]
fn reveal_in_finder(path: String) -> Result<(), String> {
    disks::open_in_finder(&path)
}

#[tauri::command]
fn get_settings() -> AppSettings {
    load_settings()
}

#[tauri::command]
fn update_settings(settings: AppSettings) -> Result<(), String> {
    save_settings(&settings)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let state = Arc::new(AppState::new());

    tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            get_system_snapshot,
            refresh_docker,
            kill_process,
            docker_container_action,
            get_docker_logs,
            prune_docker_images,
            remove_docker_image,
            open_docker_shell,
            eject_disk_volume,
            reveal_in_finder,
            get_settings,
            update_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running NexoBento application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn smoke_test_live_collectors() {
        let state = AppState::new();
        let docker = state.refresh_docker_now().await;
        let snap = state.collect_snapshot("all");

        println!(
            "CPU: {} ({:.1}%, {} cores)",
            snap.cpu.brand, snap.cpu.usage_percent, snap.cpu.logical_cores
        );
        println!(
            "GPU: avail={} model={} util={:.0}% mem={}MB",
            snap.gpu.available,
            snap.gpu.model,
            snap.gpu.device_utilization,
            snap.gpu.in_use_memory_bytes / (1024 * 1024)
        );
        println!(
            "Disks ({}): {:?}",
            snap.disks.len(),
            snap.disks
                .iter()
                .map(|d| format!(
                    "{} [{}] external={} {:.1}%",
                    d.name, d.mount_point, d.is_external, d.usage_percent
                ))
                .collect::<Vec<_>>()
        );
        println!(
            "Processes: {}, Ports: {} (docker ports: {})",
            snap.processes.len(),
            snap.ports.len(),
            snap.ports.iter().filter(|p| p.source == "docker").count()
        );
        println!(
            "Docker: avail={} v{} running={}/{} images={}",
            docker.available,
            docker.engine_version,
            docker.running_count,
            docker.total_count,
            docker.images.len()
        );
        for pt in snap.ports.iter().filter(|p| p.source == "host") {
            println!(
                "Host Port :{} -> {} | service={:?} | cwd={:?}",
                pt.port, pt.owner_name, pt.service_label, pt.cwd
            );
        }

        assert!(snap.cpu.logical_cores > 0);
        assert!(snap.memory.total_bytes > 0);
        assert!(!snap.disks.is_empty());
        assert!(!snap.processes.is_empty());
    }
}
