import { useState } from "react";
import { Eject, FolderOpen, HardDrive, Usb } from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";
import { ejectDiskVolume, revealInFinder } from "../services/api";
import { formatDiskBytes } from "../utils/format";

interface DisksViewProps {
  theme: NexoTheme;
}

export function DisksView({ theme }: DisksViewProps) {
  const { ui } = theme;
  const { snapshot, pollSnapshot, showToast } = useAppStore();
  const [ejectingMount, setEjectingMount] = useState<string | null>(null);

  const disks = snapshot?.disks ?? [];
  const totalCapacity = disks.reduce((acc, d) => acc + d.totalBytes, 0);
  const totalUsed = disks.reduce((acc, d) => acc + d.usedBytes, 0);

  const handleOpen = async (mountPoint: string) => {
    try {
      await revealInFinder(mountPoint);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleEject = async (mountPoint: string, name: string) => {
    setEjectingMount(mountPoint);
    try {
      await ejectDiskVolume(mountPoint);
      showToast(`已安全推出外接硬盘 ${name}`, "success");
      setTimeout(() => void pollSnapshot(), 500);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setEjectingMount(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div
        className="rounded-xl p-3.5 border flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div className="space-y-0.5">
          <div className="font-semibold">主硬盘与外接存储卷监测</div>
          <div style={{ color: ui.textMuted }}>
            已自动聚合 macOS APFS 共享容器（避免系统与 Data 卷重复统计），实时发现所有外接 SSD / 移动硬盘
          </div>
        </div>
        <div className="mono text-right" style={{ color: ui.textMuted }}>
          <div>共 {disks.length} 个存储卷</div>
          <div style={{ color: ui.textPrimary }}>
            总已用 {formatDiskBytes(totalUsed)} / {formatDiskBytes(totalCapacity)}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {disks.map((d) => {
          const pct = Math.min(100, d.usagePercent);
          const barColor = pct > 88 ? ui.red : d.isExternal ? ui.green : ui.accent;
          const isEjecting = ejectingMount === d.mountPoint;

          return (
            <div
              key={d.id}
              className="rounded-xl p-4 border space-y-3"
              style={{ background: ui.surfaceBg, borderColor: ui.border }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      background: d.isExternal ? ui.greenSoft : ui.accentSoft,
                      color: d.isExternal ? ui.green : ui.accent,
                    }}
                  >
                    {d.isExternal ? <Usb size={16} /> : <HardDrive size={16} />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold truncate">{d.name}</span>
                      <span
                        className="px-2 py-0.5 rounded-md text-xs font-medium shrink-0"
                        style={{
                          background: d.isExternal ? ui.greenSoft : ui.accentSoft,
                          color: d.isExternal ? ui.green : ui.accent,
                        }}
                      >
                        {d.isExternal ? "外接硬盘" : "内置主硬盘"}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-md text-xs mono shrink-0"
                        style={{ background: ui.appBg, color: ui.textMuted }}
                      >
                        {d.isSolidState ? "SSD" : "HDD"}
                      </span>
                    </div>
                    <div className="text-xs mono mt-0.5 truncate" style={{ color: ui.textMuted }}>
                      {d.mountPoint} · {d.device}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    onClick={() => void handleOpen(d.mountPoint)}
                    className="h-8 px-3 rounded-lg border inline-flex items-center gap-1.5 transition"
                    style={{ background: ui.appBg, borderColor: ui.border, color: ui.textPrimary }}
                  >
                    <FolderOpen size={13} /> Finder 打开
                  </button>
                  {d.isExternal && (
                    <button
                      disabled={isEjecting}
                      onClick={() => void handleEject(d.mountPoint, d.name)}
                      className="h-8 px-3 rounded-lg border inline-flex items-center gap-1.5 font-medium transition disabled:opacity-50"
                      style={{
                        background: ui.amberSoft,
                        borderColor: ui.amber,
                        color: ui.amber,
                      }}
                    >
                      <Eject size={13} /> {isEjecting ? "推出中..." : "安全推出"}
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs mono">
                  <span>
                    已占用 <b>{formatDiskBytes(d.usedBytes)}</b> ({pct.toFixed(1)}%)
                  </span>
                  <span style={{ color: ui.textMuted }}>
                    剩余可用 <b style={{ color: ui.textPrimary }}>{formatDiskBytes(d.availableBytes)}</b> / 总容量{" "}
                    {formatDiskBytes(d.totalBytes)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full overflow-hidden" style={{ background: ui.elevatedBg }}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, background: barColor }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg p-2.5 border" style={{ background: ui.appBg, borderColor: ui.border }}>
                  <div style={{ color: ui.textMuted }}>文件系统</div>
                  <div className="mono font-medium mt-0.5 truncate">{d.fsType}</div>
                </div>
                <div className="rounded-lg p-2.5 border" style={{ background: ui.appBg, borderColor: ui.border }}>
                  <div style={{ color: ui.textMuted }}>连接协议</div>
                  <div className="mono font-medium mt-0.5 truncate">{d.protocol}</div>
                </div>
                <div className="rounded-lg p-2.5 border" style={{ background: ui.appBg, borderColor: ui.border }}>
                  <div style={{ color: ui.textMuted }}>设备节点</div>
                  <div className="mono font-medium mt-0.5 truncate">{d.device}</div>
                </div>
                <div className="rounded-lg p-2.5 border" style={{ background: ui.appBg, borderColor: ui.border }}>
                  <div style={{ color: ui.textMuted }}>存储介质</div>
                  <div className="mono font-medium mt-0.5">
                    {d.isSolidState ? "固态硬盘 (SSD)" : "机械硬盘"}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
