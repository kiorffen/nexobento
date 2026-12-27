export interface CpuInfo {
  brand: string;
  usagePercent: number;
  physicalCores: number;
  logicalCores: number;
  perCoreUsage: number[];
  loadAvg: [number, number, number];
}

export interface GpuInfo {
  available: boolean;
  model: string;
  deviceUtilization: number;
  rendererUtilization: number;
  tilerUtilization: number;
  inUseMemoryBytes: number;
  allocMemoryBytes: number;
}

export interface MemoryInfo {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  freeBytes: number;
  swapTotalBytes: number;
  swapUsedBytes: number;
  usagePercent: number;
}

export interface NetworkInfo {
  rxBytesPerSec: number;
  txBytesPerSec: number;
  totalRxBytes: number;
  totalTxBytes: number;
  primaryInterface: string;
}

export interface DiskVolume {
  id: string;
  name: string;
  mountPoint: string;
  device: string;
  fsType: string;
  protocol: string;
  isExternal: boolean;
  isSolidState: boolean;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
}

export interface ProcessItem {
  pid: number;
  parentPid: number | null;
  name: string;
  cmd: string;
  exe: string;
  cwd: string;
  serviceLabel: string | null;
  user: string;
  status: string;
  cpuPercent: number;
  memoryBytes: number;
  virtualMemoryBytes: number;
  ports: string[];
  startTime: number;
}

export interface PortBinding {
  id: string;
  port: number;
  bindAddress: string;
  protocol: string;
  source: "host" | "docker" | string;
  pid: number | null;
  ownerName: string;
  ownerMeta: string;
  serviceLabel: string | null;
  cwd: string | null;
  cmd: string | null;
  containerId: string | null;
  containerPort: string | null;
  cpuPercent: number;
  memoryBytes: number;
}

export interface DockerPortMapping {
  hostIp: string;
  /** 宿主机外部端口 */
  hostPort: number | null;
  /** 容器内部端口 */
  containerPort: number;
  protocol: string;
}

export interface DockerContainer {
  id: string;
  shortId: string;
  name: string;
  image: string;
  state: string;
  status: string;
  created: number;
  ports: DockerPortMapping[];
  cpuPercent: number;
  memoryBytes: number;
  memoryLimitBytes: number;
  netRxBytes: number;
  netTxBytes: number;
  blockReadBytes: number;
  blockWriteBytes: number;
}

export interface DockerImage {
  id: string;
  shortId: string;
  repoTags: string[];
  sizeBytes: number;
  created: number;
  containersCount: number;
  isDangling: boolean;
}

export interface DockerSnapshot {
  available: boolean;
  socketPath: string;
  engineVersion: string;
  error: string | null;
  runningCount: number;
  totalCount: number;
  imagesCount: number;
  containers: DockerContainer[];
  images: DockerImage[];
  updatedAtMs: number;
}

export interface SystemSnapshot {
  timestampMs: number;
  osVersion: string;
  hostName: string;
  uptimeSecs: number;
  totalProcessCount: number;
  cpu: CpuInfo;
  gpu: GpuInfo;
  memory: MemoryInfo;
  network: NetworkInfo;
  disks: DiskVolume[];
  processes: ProcessItem[];
  ports: PortBinding[];
  docker: DockerSnapshot;
}

export interface AppSettings {
  themeId: string;
  /** 0 表示仅手动刷新 */
  refreshIntervalMs: number;
  showSystemProcesses: boolean;
  pauseWhenUnfocused: boolean;
}

export type NavTab = "overview" | "processes" | "ports" | "disks" | "docker";

export type DetailSelection =
  | { kind: "proc"; pid: number }
  | { kind: "docker"; containerId: string }
  | null;
