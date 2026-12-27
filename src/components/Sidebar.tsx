import {
  Activity,
  Container,
  Cpu,
  HardDrive,
  Network,
} from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import type { NavTab } from "../types/system";
import { useAppStore } from "../store/useAppStore";
import { formatUptime } from "../utils/format";

interface SidebarProps {
  theme: NexoTheme;
}

export function Sidebar({ theme }: SidebarProps) {
  const { ui } = theme;
  const { nav, setNav, setDetail, snapshot } = useAppStore();

  const items: {
    id: NavTab;
    label: string;
    icon: typeof Activity;
    badge: string;
  }[] = [
    {
      id: "overview",
      label: "系统总览",
      icon: Activity,
      badge: snapshot ? `${snapshot.cpu.usagePercent.toFixed(0)}%` : "—",
    },
    {
      id: "processes",
      label: "进程监控",
      icon: Cpu,
      badge: snapshot ? String(snapshot.totalProcessCount || snapshot.processes.length) : "—",
    },
    {
      id: "ports",
      label: "端口映射",
      icon: Network,
      badge: snapshot ? String(snapshot.ports.length) : "—",
    },
    {
      id: "disks",
      label: "主盘 / 外接盘",
      icon: HardDrive,
      badge: snapshot ? String(snapshot.disks.length) : "—",
    },
    {
      id: "docker",
      label: "Docker 管理",
      icon: Container,
      badge: snapshot?.docker.available
        ? `${snapshot.docker.runningCount}/${snapshot.docker.totalCount}`
        : "离线",
    },
  ];

  return (
    <aside
      className="w-44 lg:w-48 shrink-0 border-r p-2.5 flex flex-col justify-between select-none"
      style={{ background: ui.titlebarBg, borderColor: ui.border }}
    >
      <nav className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = nav === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setNav(item.id);
                setDetail(null);
              }}
              className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs transition"
              style={{
                background: active ? ui.accentSoft : "transparent",
                color: active ? ui.accent : ui.textMuted,
                fontWeight: active ? 600 : 500,
              }}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon size={14} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              <span
                className="mono px-1.5 py-0.5 rounded text-xs shrink-0"
                style={{
                  background: active ? ui.appBg : ui.surfaceBg,
                  color: active ? ui.accent : ui.textMuted,
                }}
              >
                {item.badge}
              </span>
            </button>
          );
        })}
      </nav>

      {/* 底部主机与 Docker 状态卡 */}
      <div
        className="rounded-xl p-2.5 border text-xs space-y-1.5"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div className="flex items-center justify-between">
          <span style={{ color: ui.textMuted }}>Docker</span>
          <span
            className="font-medium"
            style={{
              color: snapshot?.docker.available ? ui.green : ui.textMuted,
            }}
          >
            {snapshot?.docker.available
              ? `● v${snapshot.docker.engineVersion}`
              : "○ 未运行"}
          </span>
        </div>
        <div className="mono truncate" style={{ color: ui.textPrimary }}>
          {snapshot?.cpu.brand || "探测硬件中..."}
        </div>
        <div className="mono flex items-center justify-between" style={{ color: ui.textMuted }}>
          <span className="truncate">{snapshot?.osVersion || "macOS"}</span>
          <span className="shrink-0">
            {snapshot ? formatUptime(snapshot.uptimeSecs) : ""}
          </span>
        </div>
      </div>
    </aside>
  );
}
