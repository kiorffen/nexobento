import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, Skull, XCircle } from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";
import { killProcessByPid } from "../services/api";
import { formatBytes } from "../utils/format";

interface ProcessesViewProps {
  theme: NexoTheme;
}

const GRID_COLS = "grid-cols-[minmax(0,3.2fr)_72px_84px_80px_94px_152px]";

export function ProcessesView({ theme }: ProcessesViewProps) {
  const { ui } = theme;
  const {
    snapshot,
    settings,
    procSortBy,
    procSortDir,
    procQuery,
    procFilter,
    detail,
    setProcSort,
    setProcQuery,
    setProcFilter,
    setDetail,
    pollSnapshot,
    showToast,
  } = useAppStore();

  const [confirmPid, setConfirmPid] = useState<number | null>(null);
  const [visibleLimit, setVisibleLimit] = useState<number>(80);

  const rows = useMemo(() => {
    const list = snapshot?.processes ?? [];
    const q = procQuery.trim().toLowerCase();

    const filtered = list.filter((p) => {
      if (!settings.showSystemProcesses && (p.user === "root" || p.user.startsWith("_"))) {
        return false;
      }
      if (procFilter === "ports" && p.ports.length === 0) return false;
      if (procFilter === "high" && p.cpuPercent < 5 && p.memoryBytes < 200 * 1024 * 1024) {
        return false;
      }
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          (p.serviceLabel ?? "").toLowerCase().includes(q) ||
          p.cwd.toLowerCase().includes(q) ||
          String(p.pid).includes(q) ||
          p.cmd.toLowerCase().includes(q) ||
          p.ports.some((pt) => pt.toLowerCase().includes(q))
        );
      }
      return true;
    });

    return filtered.sort((a, b) => {
      let diff = 0;
      if (procSortBy === "cpu") diff = a.cpuPercent - b.cpuPercent;
      else if (procSortBy === "memory") diff = a.memoryBytes - b.memoryBytes;
      else if (procSortBy === "pid") diff = a.pid - b.pid;
      else diff = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      return procSortDir === "desc" ? -diff : diff;
    });
  }, [snapshot?.processes, settings.showSystemProcesses, procFilter, procQuery, procSortBy, procSortDir]);

  const handleKill = async (pid: number, name: string, force: boolean) => {
    try {
      await killProcessByPid(pid, force);
      showToast(
        force ? `已强制结束进程 ${name} (PID ${pid})` : `已发送退出信号至 ${name} (PID ${pid})`,
        "success",
      );
      setConfirmPid(null);
      if (detail?.kind === "proc" && detail.pid === pid) setDetail(null);
      setTimeout(() => void pollSnapshot(), 350);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const renderSortIcon = (col: "cpu" | "memory" | "pid" | "name") => {
    if (procSortBy !== col) return <ArrowUpDown size={11} className="opacity-45" />;
    return procSortDir === "desc" ? <ArrowDown size={11} /> : <ArrowUp size={11} />;
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* 顶栏搜索与快捷正/倒排控制 */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <div
            className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg border flex-1 max-w-xs"
            style={{ background: ui.appBg, borderColor: ui.border }}
          >
            <Search size={13} style={{ color: ui.textMuted }} />
            <input
              value={procQuery}
              onChange={(e) => setProcQuery(e.target.value)}
              placeholder="搜索进程名、服务项目名、PID 或端口..."
              className="w-full bg-transparent outline-none text-xs"
              style={{ color: ui.textPrimary }}
            />
          </div>

          <div
            className="flex items-center rounded-lg p-0.5 border"
            style={{ background: ui.appBg, borderColor: ui.border }}
          >
            {(
              [
                ["all", "全部"],
                ["ports", "占端口"],
                ["high", "高占用"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setProcFilter(k)}
                className="px-2.5 py-1 rounded-md transition"
                style={{
                  background: procFilter === k ? ui.accentSoft : "transparent",
                  color: procFilter === k ? ui.accent : ui.textMuted,
                  fontWeight: procFilter === k ? 600 : 400,
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 一键按 CPU / 内存正倒排切换 */}
        <div className="flex items-center gap-1.5">
          <span style={{ color: ui.textMuted }}>排序：</span>
          <button
            onClick={() => setProcSort("cpu")}
            className="h-7 px-2.5 rounded-lg border mono flex items-center gap-1 transition"
            style={{
              background: procSortBy === "cpu" ? ui.accentSoft : ui.appBg,
              borderColor: procSortBy === "cpu" ? ui.accent : ui.border,
              color: procSortBy === "cpu" ? ui.accent : ui.textMuted,
            }}
          >
            <span>CPU</span>
            {renderSortIcon("cpu")}
          </button>
          <button
            onClick={() => setProcSort("memory")}
            className="h-7 px-2.5 rounded-lg border mono flex items-center gap-1 transition"
            style={{
              background: procSortBy === "memory" ? ui.purpleSoft : ui.appBg,
              borderColor: procSortBy === "memory" ? ui.purple : ui.border,
              color: procSortBy === "memory" ? ui.purple : ui.textMuted,
            }}
          >
            <span>内存</span>
            {renderSortIcon("memory")}
          </button>
          <span className="mono pl-1" style={{ color: ui.textMuted }}>
            {rows.length} 项
          </span>
        </div>
      </div>

      {/* 表头（含独立「操作」列，彻底不遮挡内存数值） */}
      <div
        className={`grid ${GRID_COLS} gap-2 px-4 h-8 items-center text-xs border-b shrink-0 select-none`}
        style={{ background: ui.titlebarBg, borderColor: ui.border, color: ui.textMuted }}
      >
        <button
          onClick={() => setProcSort("name")}
          className="flex items-center gap-1 text-left min-w-0"
          style={{ color: procSortBy === "name" ? ui.textPrimary : ui.textMuted }}
        >
          进程名称 / 识别服务 {renderSortIcon("name")}
        </button>
        <button
          onClick={() => setProcSort("pid")}
          className="flex items-center gap-1 mono"
          style={{ color: procSortBy === "pid" ? ui.textPrimary : ui.textMuted }}
        >
          PID {renderSortIcon("pid")}
        </button>
        <div className="truncate">用户</div>
        <button
          onClick={() => setProcSort("cpu")}
          className="flex items-center justify-end gap-1 mono font-medium"
          style={{ color: procSortBy === "cpu" ? ui.accent : ui.textMuted }}
        >
          CPU % {renderSortIcon("cpu")}
        </button>
        <button
          onClick={() => setProcSort("memory")}
          className="flex items-center justify-end gap-1 mono font-medium"
          style={{ color: procSortBy === "memory" ? ui.purple : ui.textMuted }}
        >
          内存 {renderSortIcon("memory")}
        </button>
        <div className="text-right">操作</div>
      </div>

      {/* 固定行高列表（默认渲染前 80 条大幅降低 WebKit 重绘开销，支持按需展开） */}
      <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: ui.border }}>
        {rows.slice(0, visibleLimit).map((p) => {
          const selected = detail?.kind === "proc" && detail.pid === p.pid;
          const isConfirming = confirmPid === p.pid;
          return (
            <div
              key={p.pid}
              onClick={() => {
                setConfirmPid(null);
                setDetail(selected ? null : { kind: "proc", pid: p.pid });
              }}
              className={`group grid ${GRID_COLS} gap-2 px-4 h-11 items-center text-xs cursor-pointer transition-colors`}
              style={{
                borderColor: ui.border,
                background: selected ? ui.accentSoft : "transparent",
              }}
            >
              {/* 进程名 + 运行时服务名徽章 + 端口徽章 */}
              <div
                className="flex items-center gap-2 min-w-0"
                title={p.cmd || p.name}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    background:
                      p.cpuPercent >= 25
                        ? ui.red
                        : p.cpuPercent >= 8
                          ? ui.amber
                          : ui.green,
                  }}
                />
                <span className="font-medium truncate shrink-0 max-w-[44%]">
                  {p.name}
                </span>
                {p.serviceLabel && (
                  <span
                    className="px-1.5 py-0.5 rounded-md mono text-xs truncate min-w-0"
                    style={{ background: ui.elevatedBg, color: ui.accent }}
                  >
                    {p.serviceLabel}
                  </span>
                )}
                {p.ports.length > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded mono text-xs shrink-0"
                    style={{ background: ui.greenSoft, color: ui.green }}
                  >
                    :{p.ports[0].split(":").pop()}
                    {p.ports.length > 1 ? ` +${p.ports.length - 1}` : ""}
                  </span>
                )}
              </div>

              <div className="mono" style={{ color: ui.textMuted }}>
                {p.pid}
              </div>
              <div className="truncate" style={{ color: ui.textMuted }}>
                {p.user}
              </div>
              <div
                className="text-right mono font-medium"
                style={{
                  color: p.cpuPercent >= 20 ? ui.amber : ui.textPrimary,
                }}
              >
                {p.cpuPercent.toFixed(1)}%
              </div>
              <div className="text-right mono">
                {formatBytes(p.memoryBytes, 1)}
              </div>

              {/* 独立固定「操作」列，永不遮挡左侧数值 */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-end gap-1"
              >
                {isConfirming ? (
                  <>
                    <button
                      onClick={() => void handleKill(p.pid, p.name, false)}
                      className="px-2 py-1 rounded-md text-xs font-medium transition"
                      style={{ background: ui.amberSoft, color: ui.amber }}
                    >
                      退出
                    </button>
                    <button
                      onClick={() => void handleKill(p.pid, p.name, true)}
                      className="px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-0.5 transition"
                      style={{ background: ui.redSoft, color: ui.red }}
                    >
                      <Skull size={11} /> 强杀
                    </button>
                    <button
                      onClick={() => setConfirmPid(null)}
                      className="px-1.5 py-1 rounded-md text-xs transition"
                      style={{ color: ui.textMuted }}
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => setConfirmPid(p.pid)}
                    className="px-2.5 py-1 rounded-md border text-xs font-medium inline-flex items-center gap-1 opacity-70 group-hover:opacity-100 transition"
                    style={{
                      background: ui.surfaceBg,
                      borderColor: ui.border,
                      color: ui.red,
                    }}
                  >
                    <XCircle size={12} /> 结束
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {rows.length > visibleLimit && (
          <div className="py-3 flex justify-center">
            <button
              onClick={() => setVisibleLimit((n) => n + 100)}
              className="px-3.5 py-1.5 rounded-lg border text-xs transition"
              style={{
                background: ui.surfaceBg,
                borderColor: ui.border,
                color: ui.accent,
              }}
            >
              展开更多进程（当前展示 {visibleLimit} / {rows.length}）
            </button>
          </div>
        )}

        {rows.length === 0 && (
          <div className="p-10 text-center text-xs" style={{ color: ui.textMuted }}>
            没有匹配的进程
          </div>
        )}
      </div>
    </div>
  );
}
