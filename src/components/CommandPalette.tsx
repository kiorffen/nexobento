import { useEffect, useMemo, useRef, useState } from "react";
import { Container, Cpu, Network, Search } from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";

interface CommandPaletteProps {
  theme: NexoTheme;
}

interface PaletteItem {
  id: string;
  group: "端口" | "容器" | "进程";
  title: string;
  subtitle: string;
  onSelect: () => void;
}

export function CommandPalette({ theme }: CommandPaletteProps) {
  const { ui } = theme;
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    snapshot,
    setNav,
    setDetail,
  } = useAppStore();

  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandPaletteOpen]);

  const results = useMemo<PaletteItem[]>(() => {
    if (!snapshot) return [];
    const q = query.trim().toLowerCase();
    const items: PaletteItem[] = [];

    for (const pt of snapshot.ports) {
      if (
        !q ||
        String(pt.port).includes(q) ||
        pt.ownerName.toLowerCase().includes(q) ||
        (pt.serviceLabel ?? "").toLowerCase().includes(q)
      ) {
        items.push({
          id: `port-${pt.id}`,
          group: "端口",
          title: `:${pt.port} · ${pt.ownerName}${pt.serviceLabel ? ` (${pt.serviceLabel})` : ""}`,
          subtitle: pt.containerPort
            ? `Docker 外部 :${pt.port} → 内部 ${pt.containerPort}`
            : `宿主机 ${pt.bindAddress} (${pt.cwd || pt.ownerMeta})`,
          onSelect: () => {
            setNav("ports");
            if (pt.source === "docker" && pt.containerId) {
              setDetail({ kind: "docker", containerId: pt.containerId });
            } else if (pt.pid) {
              setDetail({ kind: "proc", pid: pt.pid });
            }
          },
        });
      }
      if (items.length >= 6) break;
    }

    for (const c of snapshot.docker.containers) {
      if (
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.image.toLowerCase().includes(q)
      ) {
        items.push({
          id: `docker-${c.id}`,
          group: "容器",
          title: c.name,
          subtitle: `${c.image} · ${c.state === "running" ? "运行中" : "已停止"}`,
          onSelect: () => {
            setNav("docker");
            setDetail({ kind: "docker", containerId: c.id });
          },
        });
      }
      if (items.length >= 12) break;
    }

    for (const p of snapshot.processes) {
      if (
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.serviceLabel ?? "").toLowerCase().includes(q) ||
        p.cwd.toLowerCase().includes(q) ||
        String(p.pid).includes(q)
      ) {
        items.push({
          id: `proc-${p.pid}`,
          group: "进程",
          title: `${p.name}${p.serviceLabel ? ` · ${p.serviceLabel}` : ""} (PID ${p.pid})`,
          subtitle: `CPU ${p.cpuPercent.toFixed(1)}% · ${p.cwd || p.user}`,
          onSelect: () => {
            setNav("processes");
            setDetail({ kind: "proc", pid: p.pid });
          },
        });
      }
      if (items.length >= 18) break;
    }

    return items;
  }, [snapshot, query, setNav, setDetail]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      onClick={() => setCommandPaletteOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4"
      style={{ background: "rgba(2, 6, 23, 0.58)", backdropFilter: "blur(4px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div
          className="h-12 px-4 border-b flex items-center gap-2.5"
          style={{ borderColor: ui.border }}
        >
          <Search size={15} style={{ color: ui.accent }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setCommandPaletteOpen(false);
              if (e.key === "Enter" && results[0]) {
                results[0].onSelect();
                setCommandPaletteOpen(false);
              }
            }}
            placeholder="直搜端口号 (如 5432)、Docker 容器名或进程 PID..."
            className="w-full bg-transparent outline-none text-sm"
            style={{ color: ui.textPrimary }}
          />
          <span
            className="px-1.5 py-0.5 rounded text-xs mono shrink-0"
            style={{ background: ui.appBg, color: ui.textMuted }}
          >
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {results.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                item.onSelect();
                setCommandPaletteOpen(false);
              }}
              className="w-full px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left text-xs transition hover:opacity-90"
              style={{ background: ui.appBg }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span style={{ color: item.group === "容器" ? ui.purple : item.group === "端口" ? ui.accent : ui.green }}>
                  {item.group === "容器" ? (
                    <Container size={14} />
                  ) : item.group === "端口" ? (
                    <Network size={14} />
                  ) : (
                    <Cpu size={14} />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="font-medium truncate">{item.title}</div>
                  <div className="mono truncate mt-0.5" style={{ color: ui.textMuted }}>
                    {item.subtitle}
                  </div>
                </div>
              </div>
              <span
                className="px-1.5 py-0.5 rounded text-xs shrink-0"
                style={{ background: ui.surfaceBg, color: ui.textMuted }}
              >
                {item.group}
              </span>
            </button>
          ))}
          {results.length === 0 && (
            <div className="py-8 text-center text-xs" style={{ color: ui.textMuted }}>
              无匹配项
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
