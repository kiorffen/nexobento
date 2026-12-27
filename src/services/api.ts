import { invoke } from "@tauri-apps/api/core";
import type { AppSettings, DockerSnapshot, SystemSnapshot } from "../types/system";

export async function fetchSystemSnapshot(
  activeTab: string = "overview",
  includeDockerImages: boolean = false,
): Promise<SystemSnapshot> {
  return invoke<SystemSnapshot>("get_system_snapshot", {
    activeTab,
    includeDockerImages,
  });
}

export async function forceRefreshDocker(): Promise<DockerSnapshot> {
  return invoke<DockerSnapshot>("refresh_docker");
}

export async function killProcessByPid(pid: number, force = false): Promise<void> {
  return invoke<void>("kill_process", { pid, force });
}

export async function runDockerContainerAction(
  containerId: string,
  action: "start" | "stop" | "restart" | "remove",
): Promise<DockerSnapshot> {
  return invoke<DockerSnapshot>("docker_container_action", {
    containerId,
    action,
  });
}

export async function fetchContainerLogs(
  containerId: string,
  tail = 120,
): Promise<string[]> {
  return invoke<string[]>("get_docker_logs", { containerId, tail });
}

export async function pruneDanglingDockerImages(): Promise<[number, DockerSnapshot]> {
  return invoke<[number, DockerSnapshot]>("prune_docker_images");
}

export async function removeDockerImage(imageId: string): Promise<DockerSnapshot> {
  return invoke<DockerSnapshot>("remove_docker_image", { imageId });
}

export async function openDockerContainerShell(containerName: string): Promise<void> {
  return invoke<void>("open_docker_shell", { containerName });
}

export async function ejectDiskVolume(mountPoint: string): Promise<string> {
  return invoke<string>("eject_disk_volume", { mountPoint });
}

export async function revealInFinder(path: string): Promise<void> {
  return invoke<void>("reveal_in_finder", { path });
}

export async function loadAppSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("get_settings");
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  return invoke<void>("update_settings", { settings });
}
