import { useMemo, useState } from "react";
import { Copy, Search, StopCircle } from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";
import { killProcessByPid, runDockerContainerAction } from "../services/api";
import { copyText, formatBytes } from "../utils/format";

interface PortsViewProps {
  theme: NexoTheme;
}

const GRID_COLS = "grid-cols-[100px_minmax(0,1.25fr)_minmax(0,2.7fr)_126px_148px]";

export function PortsView({ theme }: PortsViewProps) {
  const { ui } = theme;
  const {
    snapshot,
    portQuery,
    portSource,
    detail,
    setPortQuery,
    setPortSource,
    setDetail,
    applyDockerSnapshot,
    pollSnapshot,
    showToast,
  } = useAppStore();

  const [confirmId, setConfirmId] = useState<string | null>(null);

  const ports = useMemo(() => {
    const list = snapshot?.ports ?? [];
    const q = portQuery.trim().toLowerCase();
    return list.filter((item) => {
      if (portSource !== "all" && item.source !== portSource) return false;
      if (q) {
        return (
          String(item.port).includes(q) ||
          item.ownerName.toLowerCase().includes(q) ||
          item.ownerMeta.toLowerCase().includes(q) ||
          (item.serviceLabel ?? "").toLowerCase().includes(q) ||
          (item.cwd ?? "").toLowerCase().includes(q) ||
          (item.cmd ?? "").toLowerCase().includes(q) ||
          (item.containerPort ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [snapshot?.ports, portQuery, portSource]);

  const handleRelease = async (
    source: string,
    port: number,
    pid: number | null,
    containerId: string | null,
    ownerName: string,
  ) => {
    try {
      if (source === "docker" && containerId) {
        const nextDocker = await runDockerContainerAction(containerId, "stop");
        applyDockerSnapshot(nextDocker);
        showToast(`已停止容器 ${ownerName}，外部端口 :${port} 已释放`, "success");
      } else if (pid) {
        await killProcessByPid(pid, false);
        showToast(`已结束进程 ${ownerName} (PID ${pid})，端口 :${port} 已释放`, "success");
      }
      setConfirmId(null);
      setTimeout(() => void pollSnapshot(), 350);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* 搜索与来源筛选 */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div
          className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg border flex-1 min-w-[200px] max-w-sm"
          style={{ background: ui.appBg, borderColor: ui.border }}
        >
          <Search size={13} style={{ color: ui.textMuted }} />
          <input
            value={portQuery}
            onChange={(e) => setPortQuery(e.target.value)}
            placeholder="搜索外部端口、服务项目名 (如 vite / 5432)、进程或容器..."
            className="w-full bg-transparent outline-none text-xs"
            style={{ color: ui.textPrimary }}
          />
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center rounded-lg p-0.5 border"
            style={{ background: ui.appBg, borderColor: ui.border }}
          >
            {(
              [
                ["all", "全部监听"],
                ["host", "宿主机进程"],
                ["docker", "Docker 外部映射"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setPortSource(k)}
                className="px-2.5 py-1 rounded-md transition"
                style={{
                  background: portSource === k ? ui.accentSoft : "transparent",
                  color: portSource === k ? ui.accent : ui.textMuted,
                  fontWeight: portSource === k ? 600 : 400,
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="mono" style={{ color: ui.textMuted }}>
            {ports.length} 个
          </span>
        </div>
      </div>

      {/* 表头（含独立「操作」列） */}
      <div
        className={`grid ${GRID_COLS} gap-2 px-4 h-8 items-center text-xs border-b shrink-0 select-none`}
        style={{ background: ui.titlebarBg, borderColor: ui.border, color: ui.textMuted }}
      >
        <div className="mono">外部端口</div>
        <div>监听绑定 / 内部映射</div>
        <div>归属进程 / 运行服务信息</div>
        <div className="text-right">资源占用</div>
        <div className="text-right">操作</div>
      </div>

      {/* 端口列表：固定 h-12 清晰展示两行归属服务上下文 */}
      <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: ui.border }}>
        {ports.map((item) => {
          const isDocker = item.source === "docker";
          const selected =
            (isDocker && detail?.kind === "docker" && detail.containerId === item.containerId) ||
            (!isDocker && detail?.kind === "proc" && detail.pid === item.pid);
          const isConfirming = confirmId === item.id;

          const subtitle = isDocker
            ? item.ownerMeta
            : [item.ownerMeta, item.cwd || item.cmd].filter(Boolean).join(" · ");

          return (
            <div
              key={item.id}
              onClick={() => {
                setConfirmId(null);
                if (isDocker && item.containerId) {
                  setDetail(selected ? null : { kind: "docker", containerId: item.containerId });
                } else if (item.pid) {
                  setDetail(selected ? null : { kind: "proc", pid: item.pid });
                }
              }}
              className={`group grid ${GRID_COLS} gap-2 px-4 h-12 items-center text-xs cursor-pointer transition-colors`}
              style={{
                borderColor: ui.border,
                background: selected ? ui.accentSoft : "transparent",
              }}
            >
              {/* 外部端口 */}
              <div className="mono font-semibold flex items-center gap-1.5" style={{ color: ui.accent }}>
                <span>:{item.port}</span>
                <span
                  className="px-1 py-0.5 rounded text-[11px]"
                  style={{ background: ui.elevatedBg, color: ui.textMuted }}
                >
                  {item.protocol}
                </span>
              </div>

              {/* 监听绑定 / 内部映射 */}
              <div className="mono truncate">
                <span style={{ color: ui.textMuted }}>{item.bindAddress}</span>
                {item.containerPort && (
                  <span className="ml-1.5" style={{ color: ui.purple }}>
                    → 内 {item.containerPort}
                  </span>
                )}
              </div>

              {/* 归属进程 + 运行服务完整信息 */}
              <div className="min-w-0" title={item.cmd || subtitle}>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="px-1.5 py-0.5 rounded text-xs shrink-0"
                    style={{
                      background: isDocker ? ui.purpleSoft : ui.greenSoft,
                      color: isDocker ? ui.purple : ui.green,
                    }}
                  >
                    {isDocker ? "Docker" : "本机"}
                  </span>
                  <span className="font-medium truncate shrink-0 max-w-[36%]">
                    {item.ownerName}
                  </span>
                  {item.serviceLabel && (
                    <span
                      className="px-1.5 py-0.5 rounded-md mono text-xs truncate min-w-0"
                      style={{ background: ui.elevatedBg, color: ui.accent }}
                    >
                      {item.serviceLabel}
                    </span>
                  )}
                </div>
                <div className="mono truncate mt-0.5 text-[11px]" style={{ color: ui.textMuted }}>
                  {subtitle}
                </div>
              </div>

              {/* 资源占用（永不被遮挡） */}
              <div className="text-right mono" style={{ color: ui.textMuted }}>
                {item.cpuPercent.toFixed(1)}% · {formatBytes(item.memoryBytes, 1)}
              </div>

              {/* 独立固定「操作」列 */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-end gap-1.5"
              >
                {isConfirming ? (
                  <>
                    <button
                      onClick={() =>
                        void handleRelease(
                          item.source,
                          item.port,
                          item.pid,
                          item.containerId,
                          item.ownerName,
                        )
                      }
                      className="px-2 py-1 rounded-md text-xs font-medium"
                      style={{ background: ui.redSoft, color: ui.red }}
                    >
                      {isDocker ? "停容器" : "杀进程"}
                    </button>
                    <button
                      onClick={() => setConfirmId(null)}
                      className="px-1.5 py-1 rounded-md text-xs"
                      style={{ color: ui.textMuted }}
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={async () => {
                        const url = `http://127.0.0.1:${item.port}`;
                        await copyText(url);
                        showToast(`已复制外部访问地址 ${url}`, "success");
                      }}
                      title={`复制 http://127.0.0.1:${item.port}`}
                      className="px-2 py-1 rounded-md border text-xs inline-flex items-center gap-1 opacity-75 group-hover:opacity-100 transition"
                      style={{
                        background: ui.surfaceBg,
                        borderColor: ui.border,
                        color: ui.accent,
                      }}
                    >
                      <Copy size={11} /> 复制
                    </button>
                    <button
                      onClick={() => setConfirmId(item.id)}
                      className="px-2 py-1 rounded-md border text-xs inline-flex items-center gap-1 opacity-75 group-hover:opacity-100 transition"
                      style={{
                        background: ui.surfaceBg,
                        borderColor: ui.border,
                        color: ui.red,
                      }}
                    >
                      <StopCircle size={11} /> 释放
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {ports.length === 0 && (
          <div className="p-10 text-center text-xs" style={{ color: ui.textMuted }}>
            没有匹配的监听端口
          </div>
        )}
      </div>
    </div>
  );
}
