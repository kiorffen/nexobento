import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Container,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import type { NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";
import {
  forceRefreshDocker,
  openDockerContainerShell,
  pruneDanglingDockerImages,
  removeDockerImage,
  runDockerContainerAction,
} from "../services/api";
import { copyText, formatBytes, formatRelativeUnix } from "../utils/format";

interface DockerViewProps {
  theme: NexoTheme;
}

export function DockerView({ theme }: DockerViewProps) {
  const { ui } = theme;
  const {
    snapshot,
    dockerTab,
    dockerSortBy,
    dockerSortDir,
    dockerQuery,
    detail,
    setDockerTab,
    setDockerSort,
    setDockerQuery,
    setDetail,
    applyDockerSnapshot,
    pollSnapshot,
    showToast,
  } = useAppStore();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const docker = snapshot?.docker;

  const containers = useMemo(() => {
    const list = docker?.containers ?? [];
    const q = dockerQuery.trim().toLowerCase();
    const filtered = list.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.image.toLowerCase().includes(q) ||
        c.shortId.includes(q) ||
        c.ports.some(
          (p) =>
            String(p.hostPort ?? "").includes(q) ||
            String(p.containerPort).includes(q),
        )
      );
    });

    return filtered.sort((a, b) => {
      let diff = 0;
      if (dockerSortBy === "cpu") diff = a.cpuPercent - b.cpuPercent;
      else if (dockerSortBy === "memory") diff = a.memoryBytes - b.memoryBytes;
      else diff = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      if (diff === 0) {
        const aRun = a.state === "running" ? 1 : 0;
        const bRun = b.state === "running" ? 1 : 0;
        return bRun - aRun;
      }
      return dockerSortDir === "desc" ? -diff : diff;
    });
  }, [docker?.containers, dockerQuery, dockerSortBy, dockerSortDir]);

  const images = useMemo(() => {
    const list = docker?.images ?? [];
    const q = dockerQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (img) =>
        img.repoTags.some((t) => t.toLowerCase().includes(q)) ||
        img.shortId.includes(q),
    );
  }, [docker?.images, dockerQuery]);

  const totalImageBytes = useMemo(
    () => (docker?.images ?? []).reduce((acc, i) => acc + i.sizeBytes, 0),
    [docker?.images],
  );
  const danglingBytes = useMemo(
    () =>
      (docker?.images ?? [])
        .filter((i) => i.isDangling)
        .reduce((acc, i) => acc + i.sizeBytes, 0),
    [docker?.images],
  );

  const handleContainerAction = async (
    id: string,
    name: string,
    action: "start" | "stop" | "restart" | "remove",
  ) => {
    setBusyId(id);
    try {
      const next = await runDockerContainerAction(id, action);
      applyDockerSnapshot(next);
      const label =
        action === "start"
          ? "已启动"
          : action === "stop"
            ? "已停止"
            : action === "restart"
              ? "已重启"
              : "已删除";
      showToast(`${label}容器 ${name}`, "success");
      if (action === "remove" && detail?.kind === "docker" && detail.containerId === id) {
        setDetail(null);
      }
      setConfirmRemoveId(null);
      void pollSnapshot();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusyId(null);
    }
  };

  const handlePrune = async () => {
    setBusyId("prune");
    try {
      const [reclaimed, next] = await pruneDanglingDockerImages();
      applyDockerSnapshot(next);
      showToast(`已清理悬空镜像，释放 ${formatBytes(reclaimed, 1)}`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveImage = async (id: string, label: string) => {
    setBusyId(id);
    try {
      const next = await removeDockerImage(id);
      applyDockerSnapshot(next);
      showToast(`已删除镜像 ${label}`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryDocker = async () => {
    setRetrying(true);
    try {
      const next = await forceRefreshDocker();
      applyDockerSnapshot(next);
      if (next.available) {
        showToast(`已连接 Docker v${next.engineVersion}`, "success");
      } else {
        showToast(next.error || "仍未检测到运行中的 Docker 服务", "error");
      }
    } finally {
      setRetrying(false);
    }
  };

  if (!docker?.available) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
        <div
          className="w-12 h-12 rounded-2xl border flex items-center justify-center"
          style={{ background: ui.surfaceBg, borderColor: ui.border, color: ui.purple }}
        >
          <Container size={22} />
        </div>
        <div className="text-sm font-semibold">未检测到运行中的 Docker 服务</div>
        <div className="text-xs max-w-md leading-relaxed" style={{ color: ui.textMuted }}>
          支持自动识别 Docker Desktop、OrbStack、Colima 与默认 Unix Socket。请确认容器引擎已启动后点击重试。
          {docker?.error && <div className="mono mt-1.5 opacity-80">{docker.error}</div>}
        </div>
        <button
          onClick={() => void handleRetryDocker()}
          disabled={retrying}
          className="h-8 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5"
          style={{ background: ui.accentSoft, borderColor: ui.accent, color: ui.accent }}
        >
          <RefreshCw size={13} className={retrying ? "animate-spin" : ""} />
          重新探测 Docker Socket
        </button>
      </div>
    );
  }

  const renderSortIcon = (col: "cpu" | "memory" | "name") => {
    if (dockerSortBy !== col) return <ArrowUpDown size={11} className="opacity-45" />;
    return dockerSortDir === "desc" ? <ArrowDown size={11} /> : <ArrowUp size={11} />;
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* 顶栏：容器/镜像切换 + 状态提示 + 搜索 */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div className="flex items-center gap-2">
          <div
            className="flex items-center rounded-lg p-0.5 border"
            style={{ background: ui.appBg, borderColor: ui.border }}
          >
            <button
              onClick={() => setDockerTab("containers")}
              className="px-2.5 py-1 rounded-md transition"
              style={{
                background: dockerTab === "containers" ? ui.purpleSoft : "transparent",
                color: dockerTab === "containers" ? ui.purple : ui.textMuted,
                fontWeight: dockerTab === "containers" ? 600 : 400,
              }}
            >
              容器 ({docker.runningCount}/{docker.totalCount})
            </button>
            <button
              onClick={() => setDockerTab("images")}
              className="px-2.5 py-1 rounded-md transition"
              style={{
                background: dockerTab === "images" ? ui.purpleSoft : "transparent",
                color: dockerTab === "images" ? ui.purple : ui.textMuted,
                fontWeight: dockerTab === "images" ? 600 : 400,
              }}
            >
              镜像 ({docker.imagesCount || docker.images.length})
            </button>
          </div>

          <span
            title={`直连 Socket: ${docker.socketPath}`}
            className="hidden xl:inline-flex items-center gap-1.5 px-2 py-1 rounded-md mono"
            style={{ background: ui.appBg, color: ui.green }}
          >
            ● Engine v{docker.engineVersion}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-1 justify-end min-w-[200px]">
          <div
            className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg border w-full max-w-xs"
            style={{ background: ui.appBg, borderColor: ui.border }}
          >
            <Search size={13} style={{ color: ui.textMuted }} />
            <input
              value={dockerQuery}
              onChange={(e) => setDockerQuery(e.target.value)}
              placeholder={
                dockerTab === "containers"
                  ? "搜索容器名、镜像或外部/内部端口..."
                  : "搜索镜像名称或标签..."
              }
              className="w-full bg-transparent outline-none text-xs"
              style={{ color: ui.textPrimary }}
            />
          </div>
          <button
            onClick={() => void handleRetryDocker()}
            title="立即刷新 Docker 统计"
            className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0"
            style={{ background: ui.appBg, borderColor: ui.border, color: ui.textMuted }}
          >
            <RefreshCw size={13} className={retrying ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {dockerTab === "containers" ? (
        <>
          {/* 表头：显式标明「外部 → 内部」端口语义，并单独开辟右侧「操作」列 */}
          <div
            className="grid grid-cols-[minmax(0,2.2fr)_minmax(0,2fr)_66px_138px_156px] gap-2 px-4 h-8 items-center text-xs border-b shrink-0 select-none"
            style={{ background: ui.titlebarBg, borderColor: ui.border, color: ui.textMuted }}
          >
            <button
              onClick={() => setDockerSort("name")}
              className="flex items-center gap-1 text-left"
              style={{ color: dockerSortBy === "name" ? ui.textPrimary : ui.textMuted }}
            >
              容器 / 镜像 {renderSortIcon("name")}
            </button>
            <div>端口映射（外部 → 内部）</div>
            <button
              onClick={() => setDockerSort("cpu")}
              className="flex items-center justify-end gap-1 mono"
              style={{ color: dockerSortBy === "cpu" ? ui.accent : ui.textMuted }}
            >
              CPU {renderSortIcon("cpu")}
            </button>
            <button
              onClick={() => setDockerSort("memory")}
              className="flex items-center justify-end gap-1 mono"
              style={{ color: dockerSortBy === "memory" ? ui.purple : ui.textMuted }}
            >
              内存占用 {renderSortIcon("memory")}
            </button>
            <div className="text-right">操作</div>
          </div>

          {/* 容器列表 */}
          <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: ui.border }}>
            {containers.map((c) => {
              const running = c.state === "running";
              const selected = detail?.kind === "docker" && detail.containerId === c.id;
              const isBusy = busyId === c.id;
              const isConfirmingDel = confirmRemoveId === c.id;
              const exposedPorts = c.ports.filter((p) => p.hostPort !== null);
              const internalOnlyPorts = c.ports.filter((p) => p.hostPort === null);

              return (
                <div
                  key={c.id}
                  onClick={() => {
                    setConfirmRemoveId(null);
                    setDetail(selected ? null : { kind: "docker", containerId: c.id });
                  }}
                  className="group grid grid-cols-[minmax(0,2.2fr)_minmax(0,2fr)_66px_138px_156px] gap-2 px-4 h-12 items-center text-xs cursor-pointer transition-colors"
                  style={{
                    borderColor: ui.border,
                    background: selected ? ui.purpleSoft : "transparent",
                  }}
                >
                  {/* 容器名 + 镜像名 */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: running ? ui.green : ui.textMuted }}
                      />
                      <span className="font-medium truncate">{c.name}</span>
                    </div>
                    <div className="mono truncate pl-4 mt-0.5" style={{ color: ui.textMuted }}>
                      {c.image}
                    </div>
                  </div>

                  {/* 端口映射（显式区分宿主机外部端口与容器内部端口） */}
                  <div className="flex items-center gap-1.5 flex-wrap overflow-hidden max-h-10">
                    {exposedPorts.slice(0, 2).map((pm, idx) => (
                      <button
                        key={idx}
                        onClick={async (e) => {
                          e.stopPropagation();
                          const url = `http://127.0.0.1:${pm.hostPort}`;
                          await copyText(url);
                          showToast(`已复制外部访问地址 ${url}`, "success");
                        }}
                        title={`宿主机外部 ${pm.hostIp || "0.0.0.0"}:${pm.hostPort} → 容器内部 ${pm.containerPort}/${pm.protocol}（点击复制外部地址）`}
                        className="px-1.5 py-0.5 rounded-md border mono inline-flex items-center gap-1 transition hover:opacity-90"
                        style={{
                          background: running ? ui.appBg : "transparent",
                          borderColor: ui.border,
                        }}
                      >
                        <span
                          className="font-semibold"
                          style={{ color: running ? ui.accent : ui.textMuted }}
                        >
                          外:{pm.hostPort}
                        </span>
                        <span style={{ color: ui.textMuted }}>→</span>
                        <span style={{ color: ui.textMuted }}>内:{pm.containerPort}</span>
                      </button>
                    ))}
                    {exposedPorts.length > 2 && (
                      <span className="mono" style={{ color: ui.textMuted }}>
                        +{exposedPorts.length - 2}
                      </span>
                    )}
                    {exposedPorts.length === 0 && internalOnlyPorts.length > 0 && (
                      <span className="mono" style={{ color: ui.textMuted }}>
                        仅内部 :{internalOnlyPorts[0].containerPort}
                      </span>
                    )}
                    {c.ports.length === 0 && (
                      <span style={{ color: ui.textMuted }}>无端口映射</span>
                    )}
                  </div>

                  {/* CPU */}
                  <div className="text-right mono">
                    {running ? `${c.cpuPercent.toFixed(1)}%` : "—"}
                  </div>

                  {/* 内存（永不被遮挡） */}
                  <div className="text-right mono truncate">
                    {running ? (
                      <>
                        <span>{formatBytes(c.memoryBytes, 1)}</span>
                        {c.memoryLimitBytes > 0 && (
                          <span style={{ color: ui.textMuted }}>
                            {" "}
                            / {formatBytes(c.memoryLimitBytes, 0)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span style={{ color: ui.textMuted }}>{c.status || "已停止"}</span>
                    )}
                  </div>

                  {/* 独立固定「操作」列 */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-end gap-1"
                  >
                    {isConfirmingDel ? (
                      <>
                        <button
                          disabled={isBusy}
                          onClick={() => void handleContainerAction(c.id, c.name, "remove")}
                          className="px-2 py-1 rounded-md text-xs font-medium"
                          style={{ background: ui.redSoft, color: ui.red }}
                        >
                          确认删除
                        </button>
                        <button
                          onClick={() => setConfirmRemoveId(null)}
                          className="px-1.5 py-1 rounded-md text-xs"
                          style={{ color: ui.textMuted }}
                        >
                          取消
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          disabled={isBusy}
                          onClick={() =>
                            void handleContainerAction(c.id, c.name, running ? "stop" : "start")
                          }
                          className="px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 opacity-85 group-hover:opacity-100 transition"
                          style={{
                            background: running ? ui.amberSoft : ui.greenSoft,
                            color: running ? ui.amber : ui.green,
                          }}
                        >
                          {running ? <Square size={10} /> : <Play size={10} />}
                          {running ? "停止" : "启动"}
                        </button>
                        <button
                          disabled={isBusy}
                          onClick={() => void handleContainerAction(c.id, c.name, "restart")}
                          title="重启容器"
                          className="p-1.5 rounded-md opacity-75 group-hover:opacity-100 transition"
                          style={{ background: ui.accentSoft, color: ui.accent }}
                        >
                          <RotateCw size={12} />
                        </button>
                        {running && (
                          <button
                            onClick={async () => {
                              try {
                                await openDockerContainerShell(c.name);
                                showToast(`已在终端打开 ${c.name} Shell`, "info");
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : String(err), "error");
                              }
                            }}
                            title="打开终端 Shell"
                            className="p-1.5 rounded-md opacity-75 group-hover:opacity-100 transition"
                            style={{ background: ui.appBg, color: ui.textPrimary }}
                          >
                            <Terminal size={12} />
                          </button>
                        )}
                        <button
                          disabled={isBusy}
                          onClick={() => setConfirmRemoveId(c.id)}
                          title="删除容器"
                          className="p-1.5 rounded-md opacity-75 group-hover:opacity-100 transition"
                          style={{ background: ui.redSoft, color: ui.red }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {containers.length === 0 && (
              <div className="p-10 text-center text-xs" style={{ color: ui.textMuted }}>
                没有匹配的 Docker 容器
              </div>
            )}
          </div>
        </>
      ) : (
        /* 镜像列表视图 */
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div style={{ color: ui.textMuted }}>
              镜像总计占用 <b style={{ color: ui.textPrimary }}>{formatBytes(totalImageBytes, 2)}</b>
              {danglingBytes > 0 && (
                <span>
                  （含 <b style={{ color: ui.amber }}>{formatBytes(danglingBytes, 1)}</b> 悬空镜像可安全清理）
                </span>
              )}
            </div>
            <button
              disabled={busyId === "prune" || danglingBytes === 0}
              onClick={() => void handlePrune()}
              className="h-7 px-3 rounded-lg border font-medium transition disabled:opacity-45"
              style={{
                background: ui.amberSoft,
                borderColor: ui.amber,
                color: ui.amber,
              }}
            >
              {busyId === "prune" ? "清理中..." : "一键清理悬空镜像"}
            </button>
          </div>

          <div
            className="rounded-xl border divide-y overflow-hidden"
            style={{ background: ui.surfaceBg, borderColor: ui.border }}
          >
            {images.map((img) => {
              const displayTag = img.repoTags[0] || `<none> (${img.shortId})`;
              const [repo, tag] = displayTag.includes(":")
                ? [displayTag.slice(0, displayTag.lastIndexOf(":")), displayTag.slice(displayTag.lastIndexOf(":") + 1)]
                : [displayTag, ""];
              const isBusy = busyId === img.id;

              return (
                <div
                  key={img.id}
                  className="group h-11 px-3.5 flex items-center justify-between gap-3 text-xs"
                  style={{ borderColor: ui.border }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium truncate">{repo}</span>
                    {tag && (
                      <span
                        className="px-1.5 py-0.5 rounded mono shrink-0"
                        style={{
                          background: ui.appBg,
                          color: img.isDangling ? ui.amber : ui.accent,
                        }}
                      >
                        {tag}
                      </span>
                    )}
                    <span className="mono hidden md:inline" style={{ color: ui.textMuted }}>
                      {img.shortId}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 mono shrink-0" style={{ color: ui.textMuted }}>
                    <span className="hidden sm:inline">{formatRelativeUnix(img.created)}</span>
                    <span>关联 {img.containersCount} 容器</span>
                    <span className="w-20 text-right font-medium" style={{ color: ui.textPrimary }}>
                      {formatBytes(img.sizeBytes, 1)}
                    </span>
                    <div className="w-20 flex justify-end">
                      {img.containersCount === 0 ? (
                        <button
                          disabled={isBusy}
                          onClick={() => void handleRemoveImage(img.id, displayTag)}
                          className="px-2 py-1 rounded-md border text-xs inline-flex items-center gap-1 opacity-75 group-hover:opacity-100 transition"
                          style={{
                            background: ui.appBg,
                            borderColor: ui.border,
                            color: ui.red,
                          }}
                        >
                          <Trash2 size={11} /> 删除
                        </button>
                      ) : (
                        <span className="text-xs opacity-50">使用中</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
