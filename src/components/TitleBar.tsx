import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Pause,
  Play,
  RefreshCw,
  Search,
  Settings,
} from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";
import { formatBytes, formatRate } from "../utils/format";
import { isDemoMode } from "../utils/demoData";
import { BrandLogo } from "./BrandLogo";

interface TitleBarProps {
  theme: NexoTheme;
}

export const INTERVAL_OPTIONS = [
  { ms: 2000, label: "2s", desc: "实时" },
  { ms: 5000, label: "5s", desc: "推荐" },
  { ms: 10000, label: "10s", desc: "省电" },
  { ms: 30000, label: "30s", desc: "极省电" },
  { ms: 60000, label: "60s", desc: "静默" },
  { ms: 0, label: "手动", desc: "零后台" },
];

export function TitleBar({ theme }: TitleBarProps) {
  const { ui } = theme;
  const {
    snapshot,
    paused,
    windowFocused,
    settings,
    setPaused,
    setNav,
    pollSnapshot,
    setCommandPaletteOpen,
    setSettingsOpen,
    updateSettings,
    showToast,
  } = useAppStore();

  const [intervalMenuOpen, setIntervalMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIntervalMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await pollSnapshot();
    setTimeout(() => setRefreshing(false), 320);
  };

  const extDisk = snapshot?.disks.find((d) => d.isExternal);
  const isManual = settings.refreshIntervalMs === 0;
  const isEcoPaused = !windowFocused && settings.pauseWhenUnfocused;
  const currentIntervalLabel =
    INTERVAL_OPTIONS.find((o) => o.ms === settings.refreshIntervalMs)?.label ??
    `${Math.round(settings.refreshIntervalMs / 1000)}s`;

  return (
    <header
      data-tauri-drag-region
      className="relative h-11 pl-[78px] pr-3 border-b flex items-center justify-between gap-2 shrink-0 select-none"
      style={{ background: ui.titlebarBg, borderColor: ui.border }}
    >
      {/* 浏览器演示/截图模式下补齐 macOS 交通灯，原生 Tauri 窗口由系统渲染 */}
      {isDemoMode() && (
        <div className="absolute left-[14px] top-1/2 -translate-y-1/2 flex items-center gap-[8px]">
          <span className="w-3 h-3 rounded-full" style={{ background: "#ff5f57" }} />
          <span className="w-3 h-3 rounded-full" style={{ background: "#febc2e" }} />
          <span className="w-3 h-3 rounded-full" style={{ background: "#28c840" }} />
        </div>
      )}

      {/* 左侧：品牌标识 */}
      <div className="flex items-center gap-2 min-w-0">
        <BrandLogo theme={theme} size={18} />
        <span className="text-xs font-semibold tracking-wide" style={{ color: ui.textPrimary }}>
          NexoBento
        </span>
      </div>

      {/* 中间：常驻哑光硬件微胶囊 */}
      {snapshot && (
        <div
          data-no-drag="true"
          className="hidden lg:flex items-center gap-1.5 text-xs mono"
        >
          <button
            onClick={() => setNav("overview")}
            title="查看 CPU 详情"
            className="px-2 py-1 rounded-md border flex items-center gap-1.5 transition hover:opacity-90"
            style={{ background: ui.surfaceBg, borderColor: ui.border }}
          >
            <span style={{ color: ui.textMuted }}>CPU</span>
            <span className="font-semibold" style={{ color: ui.accent }}>
              {snapshot.cpu.usagePercent.toFixed(1)}%
            </span>
          </button>

          {snapshot.gpu.available && (
            <button
              onClick={() => setNav("overview")}
              title={`GPU: ${snapshot.gpu.model}`}
              className="px-2 py-1 rounded-md border flex items-center gap-1.5 transition hover:opacity-90"
              style={{ background: ui.surfaceBg, borderColor: ui.border }}
            >
              <span style={{ color: ui.textMuted }}>GPU</span>
              <span className="font-semibold" style={{ color: ui.green }}>
                {snapshot.gpu.deviceUtilization.toFixed(0)}%
              </span>
            </button>
          )}

          <button
            onClick={() => setNav("overview")}
            title="查看内存占用"
            className="px-2 py-1 rounded-md border flex items-center gap-1.5 transition hover:opacity-90"
            style={{ background: ui.surfaceBg, borderColor: ui.border }}
          >
            <span style={{ color: ui.textMuted }}>MEM</span>
            <span className="font-semibold" style={{ color: ui.purple }}>
              {formatBytes(snapshot.memory.usedBytes, 1)}
            </span>
          </button>

          <button
            onClick={() => setNav("overview")}
            title={`实时网络 (${snapshot.network.primaryInterface})`}
            className="px-2 py-1 rounded-md border flex items-center gap-2 transition hover:opacity-90"
            style={{ background: ui.surfaceBg, borderColor: ui.border }}
          >
            <span className="inline-flex items-center gap-0.5" style={{ color: ui.green }}>
              <ArrowDown size={11} />
              {formatRate(snapshot.network.rxBytesPerSec)}
            </span>
            <span className="inline-flex items-center gap-0.5" style={{ color: ui.amber }}>
              <ArrowUp size={11} />
              {formatRate(snapshot.network.txBytesPerSec)}
            </span>
          </button>

          {extDisk && (
            <button
              onClick={() => setNav("disks")}
              title={`外接磁盘：${extDisk.name} (${extDisk.mountPoint})`}
              className="px-2 py-1 rounded-md border flex items-center gap-1.5 transition hover:opacity-90"
              style={{ background: ui.surfaceBg, borderColor: ui.border }}
            >
              <span className="max-w-[72px] truncate" style={{ color: ui.textMuted }}>
                {extDisk.name}
              </span>
              <span className="font-semibold" style={{ color: ui.green }}>
                {extDisk.usagePercent.toFixed(0)}%
              </span>
            </button>
          )}
        </div>
      )}

      {/* 右侧：极简图标化控制组 */}
      <div data-no-drag="true" className="flex items-center gap-1.5">
        {!isManual && (
          <button
            onClick={() => {
              setPaused(!paused);
              showToast(paused ? "已恢复自动刷新" : "已暂停自动刷新（零后台开销）", "info");
            }}
            title={paused ? "恢复自动刷新" : isEcoPaused ? "窗口失焦休眠中" : "暂停自动刷新"}
            className="h-7 w-7 rounded-md border flex items-center justify-center transition"
            style={{
              background: paused ? ui.amberSoft : ui.surfaceBg,
              borderColor: paused ? ui.amber : ui.border,
              color: paused ? ui.amber : ui.textMuted,
            }}
          >
            {paused ? <Play size={13} /> : <Pause size={13} />}
          </button>
        )}

        {/* 自定义哑光刷新频率选择器（支持 2s ~ 60s 与仅手动模式） */}
        <div className="relative" ref={menuRef}>
          <div
            className="h-7 rounded-md border flex items-center overflow-hidden text-xs mono"
            style={{
              background: ui.surfaceBg,
              borderColor: isManual ? ui.green : ui.border,
              color: isManual ? ui.green : ui.textMuted,
            }}
          >
            <button
              onClick={() => void handleManualRefresh()}
              title="立即手动刷新一次"
              className="h-full px-1.5 flex items-center justify-center hover:opacity-80 transition"
            >
              <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} />
            </button>
            <button
              onClick={() => setIntervalMenuOpen((v) => !v)}
              title="调整自动刷新间隔（越大越省电）"
              className="h-full pr-2 pl-0.5 flex items-center transition hover:opacity-90"
            >
              <span>{currentIntervalLabel}</span>
            </button>
          </div>

          {intervalMenuOpen && (
            <div
              className="absolute right-0 mt-1.5 w-36 rounded-lg border shadow-xl p-1 z-40"
              style={{ background: ui.elevatedBg, borderColor: ui.border }}
            >
              <div className="px-2 py-1 text-xs" style={{ color: ui.textMuted }}>
                刷新间隔（越长越省电）
              </div>
              {INTERVAL_OPTIONS.map((opt) => {
                const active = opt.ms === settings.refreshIntervalMs;
                return (
                  <button
                    key={opt.ms}
                    onClick={() => {
                      void updateSettings({ refreshIntervalMs: opt.ms });
                      setIntervalMenuOpen(false);
                      showToast(
                        opt.ms === 0
                          ? "已切换为仅手动刷新（零后台轮询）"
                          : `刷新频率已调整为每 ${opt.label}`,
                      );
                    }}
                    className="w-full h-7 px-2 rounded-md text-left text-xs flex items-center justify-between transition"
                    style={{
                      background: active ? ui.accentSoft : "transparent",
                      color: active ? ui.accent : ui.textPrimary,
                    }}
                  >
                    <span className="mono">{opt.ms === 0 ? "仅手动" : `每 ${opt.label}`}</span>
                    <span className="text-[11px] opacity-75">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 全局搜索入口：纯图标风格，与暂停/设置按钮保持视觉统一 */}
        <button
          onClick={() => setCommandPaletteOpen(true)}
          title="全局搜索进程、端口与 Docker 容器 (⌘K)"
          className="h-7 w-7 rounded-md border flex items-center justify-center transition hover:opacity-90"
          style={{
            background: ui.surfaceBg,
            borderColor: ui.border,
            color: ui.textMuted,
          }}
        >
          <Search size={14} />
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          title="外观与节能设置 (⌘,)"
          className="h-7 w-7 rounded-md border flex items-center justify-center transition"
          style={{
            background: ui.surfaceBg,
            borderColor: ui.border,
            color: ui.textMuted,
          }}
        >
          <Settings size={14} />
        </button>
      </div>
    </header>
  );
}
