import { useEffect } from "react";
import { getThemeById } from "./themes/presets";
import { useAppStore } from "./store/useAppStore";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { OverviewView } from "./components/OverviewView";
import { ProcessesView } from "./components/ProcessesView";
import { PortsView } from "./components/PortsView";
import { DisksView } from "./components/DisksView";
import { DockerView } from "./components/DockerView";
import { DetailDrawer } from "./components/DetailDrawer";
import { CommandPalette } from "./components/CommandPalette";
import { SettingsModal } from "./components/SettingsModal";

export function App() {
  const {
    nav,
    paused,
    windowFocused,
    settings,
    toast,
    error,
    init,
    pollSnapshot,
    setWindowFocused,
    setCommandPaletteOpen,
    setSettingsOpen,
    setDetail,
  } = useAppStore();

  const theme = getThemeById(settings.themeId);
  const { ui } = theme;

  // 首次初始化
  useEffect(() => {
    void init();
  }, [init]);

  // 监听窗口焦点与可见性：后台失焦自动休眠，切回前台立刻补刷一次
  useEffect(() => {
    const onFocus = () => {
      setWindowFocused(true);
      if (!useAppStore.getState().paused) {
        void pollSnapshot();
      }
    };
    const onBlur = () => setWindowFocused(false);
    const onVisibility = () => {
      if (document.hidden) {
        setWindowFocused(false);
      } else {
        onFocus();
      }
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [setWindowFocused, pollSnapshot]);

  // 定时轮询实时系统指标（0 = 仅手动模式；失焦休眠时不跑定时器）
  useEffect(() => {
    if (paused) return;
    if (settings.refreshIntervalMs === 0) return;
    if (settings.pauseWhenUnfocused && !windowFocused) return;

    const ms = Math.max(2000, settings.refreshIntervalMs);
    const id = window.setInterval(() => {
      void pollSnapshot();
    }, ms);
    return () => window.clearInterval(id);
  }, [paused, windowFocused, settings.refreshIntervalMs, settings.pauseWhenUnfocused, pollSnapshot]);

  // 全局快捷键：⌘K 速搜、⌘, 设置、ESC 收起详情抽屉
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (e.key === "Escape") {
        setDetail(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setCommandPaletteOpen, setSettingsOpen, setDetail]);

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden"
      style={{ background: ui.appBg, color: ui.textPrimary }}
    >
      <TitleBar theme={theme} />

      {error && (
        <div
          className="px-4 py-1.5 text-xs border-b flex items-center justify-between"
          style={{ background: ui.redSoft, borderColor: ui.red, color: ui.red }}
        >
          <span>系统采集异常：{error}</span>
          <button onClick={() => void pollSnapshot()} className="underline">
            重试
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar theme={theme} />

        <main className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
          <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            {nav === "overview" && <OverviewView theme={theme} />}
            {nav === "processes" && <ProcessesView theme={theme} />}
            {nav === "ports" && <PortsView theme={theme} />}
            {nav === "disks" && <DisksView theme={theme} />}
            {nav === "docker" && <DockerView theme={theme} />}
          </div>
          <DetailDrawer theme={theme} />
        </main>
      </div>

      <CommandPalette theme={theme} />
      <SettingsModal theme={theme} />

      {/* 底部克制操作回执 Toast */}
      {toast && (
        <div
          className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-xl border shadow-xl text-xs font-medium"
          style={{
            background: ui.elevatedBg,
            borderColor:
              toast.tone === "error"
                ? ui.red
                : toast.tone === "success"
                  ? ui.green
                  : ui.accent,
            color: ui.textPrimary,
          }}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default App;
