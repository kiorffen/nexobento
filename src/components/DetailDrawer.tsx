import { useEffect, useState } from "react";
import {
  Copy,
  FolderOpen,
  Play,
  RefreshCw,
  RotateCw,
  Skull,
  Square,
  Terminal,
  X,
} from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";
import {
  fetchContainerLogs,
  killProcessByPid,
  openDockerContainerShell,
  revealInFinder,
  runDockerContainerAction,
} from "../services/api";
import { DEMO_CONTAINER_LOGS, isDemoMode } from "../utils/demoData";
import { copyText, formatBytes } from "../utils/format";

interface DetailDrawerProps {
  theme: NexoTheme;
}

export function DetailDrawer({ theme }: DetailDrawerProps) {
  const { ui } = theme;
  const {
    detail,
    snapshot,
    setDetail,
    applyDockerSnapshot,
    pollSnapshot,
    showToast,
  } = useAppStore();

  const [logs, setLogs] = useState<string[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const activeContainerId = detail?.kind === "docker" ? detail.containerId : null;

  const loadLogs = async (cid: string) => {
    if (isDemoMode()) {
      setLogs(DEMO_CONTAINER_LOGS[cid] ?? DEMO_CONTAINER_LOGS["c-api"]);
      return;
    }
    setLogsLoading(true);
    try {
      const lines = await fetchContainerLogs(cid, 80);
      setLogs(lines);
    } catch (err) {
      setLogs([`日志读取失败: ${err instanceof Error ? err.message : String(err)}`]);
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    if (activeContainerId) {
      void loadLogs(activeContainerId);
    } else {
      setLogs([]);
    }
  }, [activeContainerId]);

  if (!detail || !snapshot) return null;

  if (detail.kind === "proc") {
    const proc = snapshot.processes.find((p) => p.pid === detail.pid);
    if (!proc) return null;

    const handleKill = async (force: boolean) => {
      setBusy(true);
      try {
        await killProcessByPid(proc.pid, force);
        showToast(
          force ? `已强制结束 ${proc.name}` : `已发送退出信号给 ${proc.name}`,
          "success",
        );
        setDetail(null);
        setTimeout(() => void pollSnapshot(), 350);
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error");
      } finally {
        setBusy(false);
      }
    };

    return (
      <aside
        className="w-80 lg:w-[340px] shrink-0 border-l flex flex-col min-h-0"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div
          className="h-10 px-3.5 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: ui.border }}
        >
          <span className="text-xs font-semibold mono">进程详情 · PID {proc.pid}</span>
          <button
            onClick={() => setDetail(null)}
            className="p-1 rounded hover:opacity-80"
            style={{ color: ui.textMuted }}
          >
            <X size={14} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
          <div>
            <div className="text-sm font-semibold break-all selectable">{proc.name}</div>
            {proc.serviceLabel && (
              <div
                className="inline-block mt-1.5 px-2 py-0.5 rounded-md mono text-xs font-medium selectable"
                style={{ background: ui.accentSoft, color: ui.accent }}
              >
                服务：{proc.serviceLabel}
              </div>
            )}
            <div className="mono mt-1.5" style={{ color: ui.textMuted }}>
              用户：{proc.user} · 状态：{proc.status}
              {proc.parentPid !== null ? ` · PPID ${proc.parentPid}` : ""}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg p-2.5 border" style={{ background: ui.appBg, borderColor: ui.border }}>
              <div style={{ color: ui.textMuted }}>CPU 占用</div>
              <div className="mono text-sm font-semibold mt-0.5" style={{ color: ui.accent }}>
                {proc.cpuPercent.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg p-2.5 border" style={{ background: ui.appBg, borderColor: ui.border }}>
              <div style={{ color: ui.textMuted }}>物理内存</div>
              <div className="mono text-sm font-semibold mt-0.5" style={{ color: ui.purple }}>
                {formatBytes(proc.memoryBytes, 2)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between" style={{ color: ui.textMuted }}>
              <span>监听端口 ({proc.ports.length})</span>
            </div>
            {proc.ports.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {proc.ports.map((pt) => (
                  <button
                    key={pt}
                    onClick={async () => {
                      await copyText(pt);
                      showToast(`已复制 ${pt}`, "success");
                    }}
                    className="px-2 py-1 rounded-md border mono inline-flex items-center gap-1"
                    style={{ background: ui.accentSoft, borderColor: ui.border, color: ui.accent }}
                  >
                    {pt} <Copy size={10} />
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ color: ui.textMuted }}>未监听网络端口</div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between" style={{ color: ui.textMuted }}>
              <span>完整命令行</span>
              <button
                onClick={async () => {
                  await copyText(proc.cmd);
                  showToast("已复制命令行", "success");
                }}
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: ui.accent }}
              >
                <Copy size={11} /> 复制
              </button>
            </div>
            <div
              className="p-2.5 rounded-lg border mono break-all leading-relaxed selectable max-h-36 overflow-y-auto"
              style={{ background: ui.appBg, borderColor: ui.border }}
            >
              {proc.cmd || "（系统保护进程，无命令行详情）"}
            </div>
          </div>

          {proc.cwd && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between" style={{ color: ui.textMuted }}>
                <span>工作目录 (CWD)</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      await copyText(proc.cwd);
                      showToast("已复制工作目录", "success");
                    }}
                    className="inline-flex items-center gap-1 hover:underline"
                    style={{ color: ui.accent }}
                  >
                    <Copy size={11} /> 复制
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await revealInFinder(proc.cwd);
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : String(err), "error");
                      }
                    }}
                    className="inline-flex items-center gap-1 hover:underline"
                    style={{ color: ui.green }}
                  >
                    <FolderOpen size={11} /> Finder
                  </button>
                </div>
              </div>
              <div
                className="p-2 rounded-lg border mono break-all selectable"
                style={{ background: ui.appBg, borderColor: ui.border, color: ui.textPrimary }}
              >
                {proc.cwd}
              </div>
            </div>
          )}

          {proc.exe && (
            <div className="space-y-1">
              <div style={{ color: ui.textMuted }}>可执行路径</div>
              <div
                className="p-2 rounded-lg border mono break-all selectable"
                style={{ background: ui.appBg, borderColor: ui.border, color: ui.textMuted }}
              >
                {proc.exe}
              </div>
            </div>
          )}

          <div className="pt-2 flex gap-2">
            <button
              disabled={busy}
              onClick={() => void handleKill(false)}
              className="flex-1 h-8 rounded-lg border font-medium transition"
              style={{ background: ui.amberSoft, borderColor: ui.amber, color: ui.amber }}
            >
              优雅退出 (TERM)
            </button>
            <button
              disabled={busy}
              onClick={() => void handleKill(true)}
              className="h-8 px-3 rounded-lg border font-medium inline-flex items-center gap-1 transition"
              style={{ background: ui.redSoft, borderColor: ui.red, color: ui.red }}
            >
              <Skull size={12} /> 强杀
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // Docker 容器详情抽屉
  const container = snapshot.docker.containers.find((c) => c.id === detail.containerId);
  if (!container) return null;
  const running = container.state === "running";

  const handleDockerOp = async (action: "start" | "stop" | "restart") => {
    setBusy(true);
    try {
      const next = await runDockerContainerAction(container.id, action);
      applyDockerSnapshot(next);
      showToast(
        action === "start" ? `已启动 ${container.name}` : action === "stop" ? `已停止 ${container.name}` : `已重启 ${container.name}`,
        "success",
      );
      void pollSnapshot();
      if (action !== "stop") {
        setTimeout(() => void loadLogs(container.id), 600);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      className="w-80 lg:w-[360px] shrink-0 border-l flex flex-col min-h-0"
      style={{ background: ui.surfaceBg, borderColor: ui.border }}
    >
      <div
        className="h-10 px-3.5 border-b flex items-center justify-between shrink-0"
        style={{ borderColor: ui.border }}
      >
        <span className="text-xs font-semibold mono">容器详情 · {container.shortId}</span>
        <button
          onClick={() => setDetail(null)}
          className="p-1 rounded hover:opacity-80"
          style={{ color: ui.textMuted }}
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ background: running ? ui.green : ui.textMuted }}
            />
            <span className="text-sm font-semibold truncate selectable">{container.name}</span>
          </div>
          <div className="mono mt-1 break-all selectable" style={{ color: ui.textMuted }}>
            {container.image}
          </div>
          <div className="mt-1" style={{ color: running ? ui.green : ui.textMuted }}>
            {container.status}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg p-2.5 border" style={{ background: ui.appBg, borderColor: ui.border }}>
            <div style={{ color: ui.textMuted }}>CPU / 内存</div>
            <div className="mono font-semibold mt-0.5" style={{ color: ui.accent }}>
              {running
                ? `${container.cpuPercent.toFixed(1)}% · ${formatBytes(container.memoryBytes, 1)}`
                : "已停止"}
            </div>
          </div>
          <div className="rounded-lg p-2.5 border" style={{ background: ui.appBg, borderColor: ui.border }}>
            <div style={{ color: ui.textMuted }}>累计网络 I/O</div>
            <div className="mono font-semibold mt-0.5 truncate">
              ↓{formatBytes(container.netRxBytes, 0)} / ↑{formatBytes(container.netTxBytes, 0)}
            </div>
          </div>
        </div>

        {/* 端口映射详情（清晰区分宿主机外部与容器内部） */}
        <div className="space-y-1.5">
          <div style={{ color: ui.textMuted }}>端口映射（宿主机外部 → 容器内部）</div>
          {container.ports.length > 0 ? (
            <div className="space-y-1.5">
              {container.ports.map((pm, idx) => (
                <div
                  key={idx}
                  className="px-2.5 py-1.5 rounded-lg border mono flex items-center justify-between gap-2"
                  style={{ background: ui.appBg, borderColor: ui.border }}
                >
                  <div className="truncate">
                    {pm.hostPort ? (
                      <>
                        <span className="font-semibold" style={{ color: ui.accent }}>
                          外部 {pm.hostIp || "0.0.0.0"}:{pm.hostPort}
                        </span>
                        <span className="mx-1.5" style={{ color: ui.textMuted }}>
                          →
                        </span>
                        <span style={{ color: ui.textPrimary }}>
                          内部 {pm.containerPort}/{pm.protocol}
                        </span>
                      </>
                    ) : (
                      <span style={{ color: ui.textMuted }}>
                        未映射宿主机 · 容器内部 {pm.containerPort}/{pm.protocol}
                      </span>
                    )}
                  </div>
                  {pm.hostPort && (
                    <button
                      onClick={async () => {
                        const url = `http://127.0.0.1:${pm.hostPort}`;
                        await copyText(url);
                        showToast(`已复制 ${url}`, "success");
                      }}
                      title="复制访问地址"
                      className="shrink-0 p-1 rounded"
                      style={{ color: ui.accent }}
                    >
                      <Copy size={11} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ color: ui.textMuted }}>无端口映射</div>
          )}
        </div>

        {/* 操作按钮组 */}
        <div className="flex gap-2">
          <button
            disabled={busy}
            onClick={() => void handleDockerOp(running ? "stop" : "start")}
            className="flex-1 h-8 rounded-lg border font-medium inline-flex items-center justify-center gap-1.5"
            style={{
              background: running ? ui.amberSoft : ui.greenSoft,
              borderColor: running ? ui.amber : ui.green,
              color: running ? ui.amber : ui.green,
            }}
          >
            {running ? <Square size={11} /> : <Play size={11} />}
            {running ? "停止容器" : "启动容器"}
          </button>
          <button
            disabled={busy}
            onClick={() => void handleDockerOp("restart")}
            className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1"
            style={{ background: ui.accentSoft, borderColor: ui.accent, color: ui.accent }}
          >
            <RotateCw size={12} /> 重启
          </button>
          {running && (
            <button
              onClick={async () => {
                try {
                  await openDockerContainerShell(container.name);
                  showToast(`已在终端打开 ${container.name} Shell`);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : String(err), "error");
                }
              }}
              className="h-8 px-2.5 rounded-lg border inline-flex items-center gap-1"
              style={{ background: ui.appBg, borderColor: ui.border, color: ui.textPrimary }}
            >
              <Terminal size={12} /> Shell
            </button>
          )}
        </div>

        {/* 容器最新日志 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between" style={{ color: ui.textMuted }}>
            <span>最新日志 (Tail 80)</span>
            <button
              onClick={() => void loadLogs(container.id)}
              className="inline-flex items-center gap-1 hover:underline"
              style={{ color: ui.accent }}
            >
              <RefreshCw size={11} className={logsLoading ? "animate-spin" : ""} /> 刷新
            </button>
          </div>
          <div
            className="p-2.5 rounded-lg border mono text-[11px] leading-relaxed selectable max-h-56 overflow-y-auto space-y-1"
            style={{ background: ui.appBg, borderColor: ui.border, color: ui.textMuted }}
          >
            {logsLoading && logs.length === 0 ? (
              <div>加载日志中...</div>
            ) : logs.length > 0 ? (
              logs.map((line, i) => (
                <div key={i} className="break-all">
                  {line}
                </div>
              ))
            ) : (
              <div>暂无输出日志</div>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
