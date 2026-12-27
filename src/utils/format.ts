export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const k = 1024;
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const val = bytes / Math.pow(k, i);
  const d = i >= 3 ? Math.max(decimals, 2) : i === 0 ? 0 : decimals;
  return `${val.toFixed(d)} ${units[i]}`;
}

export function formatDiskBytes(bytes: number): string {
  // macOS Finder 磁盘容量以 1000 进制（十进制 GB/TB）显示，与系统设置一致
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const k = 1000;
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const val = bytes / Math.pow(k, i);
  const d = i >= 4 ? 2 : i >= 3 ? 1 : 0;
  return `${val.toFixed(d)} ${units[i]}`;
}

export function formatRate(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return "0 B/s";
  const k = 1024;
  const units = ["B/s", "KB/s", "MB/s", "GB/s"];
  const i = Math.min(Math.floor(Math.log(bytesPerSec) / Math.log(k)), units.length - 1);
  const val = bytesPerSec / Math.pow(k, i);
  return `${val.toFixed(i >= 2 ? 2 : i === 1 ? 1 : 0)} ${units[i]}`;
}

export function formatUptime(secs: number): string {
  const days = Math.floor(secs / 86400);
  const hours = Math.floor((secs % 86400) / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  if (days > 0) return `${days}天 ${hours}小时`;
  if (hours > 0) return `${hours}小时 ${mins}分`;
  return `${mins}分钟`;
}

export function formatRelativeUnix(ts: number): string {
  if (!ts) return "—";
  const nowSec = Math.floor(Date.now() / 1000);
  const diff = Math.max(0, nowSec - ts);
  if (diff < 60) return "刚刚";
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} 天前`;
  return `${Math.floor(diff / (86400 * 30))} 个月前`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
