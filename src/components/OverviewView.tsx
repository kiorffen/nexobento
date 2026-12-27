import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Cpu,
  HardDrive,
  MemoryStick,
  Sparkles,
  Wifi,
} from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";
import { formatBytes, formatDiskBytes, formatRate } from "../utils/format";
import { Sparkline } from "./Sparkline";

interface OverviewViewProps {
  theme: NexoTheme;
}

export function OverviewView({ theme }: OverviewViewProps) {
  const { ui } = theme;
  const { snapshot, history, setNav, setDetail, setProcSort } = useAppStore();

  if (!snapshot) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs" style={{ color: ui.textMuted }}>
        正在采集系统实时指标...
      </div>
    );
  }

  const topCpu = [...snapshot.processes]
    .sort((a, b) => b.cpuPercent - a.cpuPercent)
    .slice(0, 5);
  const topMem = [...snapshot.processes]
    .sort((a, b) => b.memoryBytes - a.memoryBytes)
    .slice(0, 5);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      {/* 4 联核心硬件资源卡：CPU / GPU / 内存 / 实时网络 */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* CPU */}
        <div
          className="rounded-xl p-3.5 border flex flex-col justify-between gap-2.5"
          style={{ background: ui.surfaceBg, borderColor: ui.border }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5" style={{ color: ui.textMuted }}>
              <Cpu size={13} style={{ color: ui.accent }} />
              CPU · {snapshot.cpu.physicalCores} 核
            </span>
            <span className="mono text-sm font-semibold" style={{ color: ui.accent }}>
              {snapshot.cpu.usagePercent.toFixed(1)}%
            </span>
          </div>
          <Sparkline data={history.cpu} color={ui.accent} maxVal={100} height={38} />
          {/* 各核心微型柱状负载 */}
          <div className="flex items-end gap-1 h-4">
            {snapshot.cpu.perCoreUsage.slice(0, 16).map((v, i) => (
              <div
                key={i}
                title={`Core #${i + 1}: ${v.toFixed(1)}%`}
                className="flex-1 rounded-sm overflow-hidden flex items-end h-full"
                style={{ background: ui.elevatedBg }}
              >
                <div
                  className="w-full rounded-sm transition-all duration-300"
                  style={{
                    height: `${Math.max(8, Math.min(100, v))}%`,
                    background: v > 75 ? ui.amber : ui.accent,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between text-xs mono" style={{ color: ui.textMuted }}>
            <span className="truncate pr-2">{snapshot.cpu.brand}</span>
            <span className="shrink-0">Load {snapshot.cpu.loadAvg[0].toFixed(2)}</span>
          </div>
        </div>

        {/* GPU */}
        <div
          className="rounded-xl p-3.5 border flex flex-col justify-between gap-2.5"
          style={{ background: ui.surfaceBg, borderColor: ui.border }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5" style={{ color: ui.textMuted }}>
              <Sparkles size={13} style={{ color: ui.green }} />
              GPU · {snapshot.gpu.model}
            </span>
            <span className="mono text-sm font-semibold" style={{ color: ui.green }}>
              {snapshot.gpu.available ? `${snapshot.gpu.deviceUtilization.toFixed(0)}%` : "N/A"}
            </span>
          </div>
          <Sparkline data={history.gpu} color={ui.green} maxVal={100} height={38} />
          <div className="grid grid-cols-2 gap-1.5 text-xs mono">
            <div className="px-2 py-1 rounded-md" style={{ background: ui.appBg }}>
              <span style={{ color: ui.textMuted }}>渲染 </span>
              <span>{snapshot.gpu.rendererUtilization.toFixed(0)}%</span>
            </div>
            <div className="px-2 py-1 rounded-md" style={{ background: ui.appBg }}>
              <span style={{ color: ui.textMuted }}>分块 </span>
              <span>{snapshot.gpu.tilerUtilization.toFixed(0)}%</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-xs mono" style={{ color: ui.textMuted }}>
            <span>统一显存占用</span>
            <span>{formatBytes(snapshot.gpu.inUseMemoryBytes, 2)}</span>
          </div>
        </div>

        {/* 内存 */}
        <div
          className="rounded-xl p-3.5 border flex flex-col justify-between gap-2.5"
          style={{ background: ui.surfaceBg, borderColor: ui.border }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5" style={{ color: ui.textMuted }}>
              <MemoryStick size={13} style={{ color: ui.purple }} />
              内存 · {formatBytes(snapshot.memory.totalBytes, 0)}
            </span>
            <span className="mono text-sm font-semibold" style={{ color: ui.purple }}>
              {snapshot.memory.usagePercent.toFixed(1)}%
            </span>
          </div>
          <Sparkline data={history.mem} color={ui.purple} maxVal={100} height={38} />
          <div className="h-2 rounded-full overflow-hidden" style={{ background: ui.elevatedBg }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, snapshot.memory.usagePercent)}%`,
                background: snapshot.memory.usagePercent > 85 ? ui.amber : ui.purple,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-xs mono" style={{ color: ui.textMuted }}>
            <span>已用 {formatBytes(snapshot.memory.usedBytes, 1)}</span>
            <span>Swap {formatBytes(snapshot.memory.swapUsedBytes, 1)}</span>
          </div>
        </div>

        {/* 实时网络 */}
        <div
          className="rounded-xl p-3.5 border flex flex-col justify-between gap-2.5"
          style={{ background: ui.surfaceBg, borderColor: ui.border }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5" style={{ color: ui.textMuted }}>
              <Wifi size={13} style={{ color: ui.amber }} />
              网络 · {snapshot.network.primaryInterface}
            </span>
            <span className="mono text-xs" style={{ color: ui.textMuted }}>
              实时吞吐
            </span>
          </div>
          <Sparkline
            data={history.rx}
            color={ui.green}
            secondaryData={history.tx}
            secondaryColor={ui.amber}
            height={38}
          />
          <div className="grid grid-cols-2 gap-1.5 text-xs mono">
            <div className="px-2 py-1 rounded-md flex items-center gap-1" style={{ background: ui.appBg, color: ui.green }}>
              <ArrowDown size={11} />
              <span className="truncate">{formatRate(snapshot.network.rxBytesPerSec)}</span>
            </div>
            <div className="px-2 py-1 rounded-md flex items-center gap-1" style={{ background: ui.appBg, color: ui.amber }}>
              <ArrowUp size={11} />
              <span className="truncate">{formatRate(snapshot.network.txBytesPerSec)}</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-xs mono" style={{ color: ui.textMuted }}>
            <span>监听端口 {snapshot.ports.length}</span>
            <span>容器 {snapshot.docker.runningCount} 运行</span>
          </div>
        </div>
      </div>

      {/* 主硬盘与外接硬盘整体占用 */}
      <div
        className="rounded-xl p-4 border space-y-3"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <HardDrive size={14} style={{ color: ui.accent }} />
            <span>硬盘整体占用（主硬盘 + 外接存储卷，APFS 容器已去重合并）</span>
          </div>
          <button
            onClick={() => setNav("disks")}
            className="text-xs flex items-center gap-1 hover:underline"
            style={{ color: ui.accent }}
          >
            管理磁盘 <ArrowRight size={12} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {snapshot.disks.map((d) => {
            const pct = Math.min(100, d.usagePercent);
            const barColor = pct > 88 ? ui.red : d.isExternal ? ui.green : ui.accent;
            return (
              <div
                key={d.id}
                onClick={() => setNav("disks")}
                className="rounded-lg p-3 border space-y-2 cursor-pointer transition hover:opacity-95"
                style={{ background: ui.appBg, borderColor: ui.border }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold truncate">{d.name}</span>
                    <span
                      className="px-1.5 py-0.5 rounded text-xs shrink-0"
                      style={{
                        background: d.isExternal ? ui.greenSoft : ui.accentSoft,
                        color: d.isExternal ? ui.green : ui.accent,
                      }}
                    >
                      {d.isExternal ? "外接硬盘" : "内置主盘"}
                    </span>
                  </div>
                  <span className="mono shrink-0" style={{ color: ui.textPrimary }}>
                    {formatDiskBytes(d.usedBytes)} / {formatDiskBytes(d.totalBytes)}
                  </span>
                </div>

                <div className="h-2 rounded-full overflow-hidden" style={{ background: ui.elevatedBg }}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, background: barColor }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs mono" style={{ color: ui.textMuted }}>
                  <span className="truncate pr-2">
                    {d.mountPoint} · {d.fsType} · {d.protocol}
                  </span>
                  <span className="shrink-0">
                    剩余 {formatDiskBytes(d.availableBytes)} ({(100 - pct).toFixed(0)}%)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* CPU & 内存 Top 5 快捷定位 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          className="rounded-xl p-3.5 border space-y-2"
          style={{ background: ui.surfaceBg, borderColor: ui.border }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">CPU 占用 Top 5</span>
            <button
              onClick={() => {
                setProcSort("cpu", "desc");
                setNav("processes");
              }}
              className="flex items-center gap-1 hover:underline"
              style={{ color: ui.accent }}
            >
              按 CPU 排序查看全部 <ArrowRight size={12} />
            </button>
          </div>
          <div className="divide-y" style={{ borderColor: ui.border }}>
            {topCpu.map((p) => (
              <div
                key={p.pid}
                onClick={() => {
                  setNav("processes");
                  setDetail({ kind: "proc", pid: p.pid });
                }}
                className="h-9 px-2 flex items-center justify-between text-xs cursor-pointer rounded-md transition"
                style={{ borderColor: ui.border }}
              >
                <div className="flex items-center gap-2 min-w-0 pr-2">
                  <span className="truncate font-medium shrink-0 max-w-[46%]">{p.name}</span>
                  {p.serviceLabel && (
                    <span
                      className="px-1.5 py-0.5 rounded mono text-[11px] truncate min-w-0"
                      style={{ background: ui.elevatedBg, color: ui.accent }}
                    >
                      {p.serviceLabel}
                    </span>
                  )}
                  <span className="mono shrink-0" style={{ color: ui.textMuted }}>
                    #{p.pid}
                  </span>
                </div>
                <span className="mono font-semibold shrink-0" style={{ color: ui.accent }}>
                  {p.cpuPercent.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div
          className="rounded-xl p-3.5 border space-y-2"
          style={{ background: ui.surfaceBg, borderColor: ui.border }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">内存占用 Top 5</span>
            <button
              onClick={() => {
                setProcSort("memory", "desc");
                setNav("processes");
              }}
              className="flex items-center gap-1 hover:underline"
              style={{ color: ui.purple }}
            >
              按内存排序查看全部 <ArrowRight size={12} />
            </button>
          </div>
          <div className="divide-y" style={{ borderColor: ui.border }}>
            {topMem.map((p) => (
              <div
                key={p.pid}
                onClick={() => {
                  setNav("processes");
                  setDetail({ kind: "proc", pid: p.pid });
                }}
                className="h-9 px-2 flex items-center justify-between text-xs cursor-pointer rounded-md transition"
                style={{ borderColor: ui.border }}
              >
                <div className="flex items-center gap-2 min-w-0 pr-2">
                  <span className="truncate font-medium shrink-0 max-w-[46%]">{p.name}</span>
                  {p.serviceLabel && (
                    <span
                      className="px-1.5 py-0.5 rounded mono text-[11px] truncate min-w-0"
                      style={{ background: ui.elevatedBg, color: ui.accent }}
                    >
                      {p.serviceLabel}
                    </span>
                  )}
                  <span className="mono shrink-0" style={{ color: ui.textMuted }}>
                    #{p.pid}
                  </span>
                </div>
                <span className="mono font-semibold shrink-0" style={{ color: ui.purple }}>
                  {formatBytes(p.memoryBytes, 1)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
