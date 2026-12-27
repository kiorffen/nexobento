import { create } from "zustand";
import type {
  AppSettings,
  DetailSelection,
  DockerSnapshot,
  NavTab,
  SystemSnapshot,
} from "../types/system";
import {
  fetchSystemSnapshot,
  loadAppSettings,
  saveAppSettings,
} from "../services/api";
import {
  createDemoSnapshot,
  DEMO_HISTORY,
  isDemoMode,
} from "../utils/demoData";

export interface MetricHistory {
  cpu: number[];
  gpu: number[];
  mem: number[];
  rx: number[];
  tx: number[];
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: "info" | "success" | "error";
}

interface AppStoreState {
  snapshot: SystemSnapshot | null;
  history: MetricHistory;
  loading: boolean;
  error: string | null;
  paused: boolean;
  windowFocused: boolean;
  nav: NavTab;
  detail: DetailSelection;

  // 进程排序与过滤
  procSortBy: "cpu" | "memory" | "pid" | "name";
  procSortDir: "desc" | "asc";
  procQuery: string;
  procFilter: "all" | "ports" | "high";

  // 端口过滤
  portQuery: string;
  portSource: "all" | "host" | "docker";

  // Docker 排序与子页签
  dockerTab: "containers" | "images";
  dockerSortBy: "cpu" | "memory" | "name";
  dockerSortDir: "desc" | "asc";
  dockerQuery: string;

  // 弹层状态
  commandPaletteOpen: boolean;
  settingsOpen: boolean;
  toast: ToastMessage | null;
  settings: AppSettings;

  // Actions
  init: () => Promise<void>;
  pollSnapshot: (overrideScope?: string) => Promise<void>;
  applyDockerSnapshot: (docker: DockerSnapshot) => void;
  setNav: (nav: NavTab) => void;
  setDetail: (detail: DetailSelection) => void;
  setPaused: (paused: boolean) => void;
  setWindowFocused: (focused: boolean) => void;
  setProcSort: (col: "cpu" | "memory" | "pid" | "name", dir?: "desc" | "asc") => void;
  setProcQuery: (q: string) => void;
  setProcFilter: (f: "all" | "ports" | "high") => void;
  setPortQuery: (q: string) => void;
  setPortSource: (s: "all" | "host" | "docker") => void;
  setDockerTab: (t: "containers" | "images") => void;
  setDockerSort: (col: "cpu" | "memory" | "name") => void;
  setDockerQuery: (q: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  showToast: (text: string, tone?: "info" | "success" | "error") => void;
}

const MAX_POINTS = 32;

function pushSeries(arr: number[], val: number): number[] {
  const next = [...arr, val];
  return next.length > MAX_POINTS ? next.slice(next.length - MAX_POINTS) : next;
}

let toastSeq = 0;
let toastTimer: number | null = null;
let pollInFlight = false;

const INITIAL_DEMO = (() => {
  if (!isDemoMode()) return null;
  const params = new URLSearchParams(window.location.search);
  const demoView = (params.get("demo") || "overview") as NavTab;
  const demoTheme = params.get("theme") || "midnight-aurora";
  const demoDetail = params.get("detail");
  const demoSettings = params.get("settings") === "1";

  let detailSel: DetailSelection = null;
  if (demoDetail === "proc") detailSel = { kind: "proc", pid: 50257 };
  else if (demoDetail === "docker") detailSel = { kind: "docker", containerId: "c-api" };

  return {
    snapshot: createDemoSnapshot(),
    history: DEMO_HISTORY,
    nav: demoView,
    detail: detailSel,
    settingsOpen: demoSettings,
    themeId: demoTheme,
  };
})();

export const useAppStore = create<AppStoreState>((set, get) => ({
  snapshot: INITIAL_DEMO?.snapshot ?? null,
  history: INITIAL_DEMO?.history ?? { cpu: [], gpu: [], mem: [], rx: [], tx: [] },
  loading: !INITIAL_DEMO,
  error: null,
  paused: false,
  windowFocused: true,
  nav: INITIAL_DEMO?.nav ?? "overview",
  detail: INITIAL_DEMO?.detail ?? null,

  procSortBy: "cpu",
  procSortDir: "desc",
  procQuery: "",
  procFilter: "all",

  portQuery: "",
  portSource: "all",

  dockerTab: "containers",
  dockerSortBy: "memory",
  dockerSortDir: "desc",
  dockerQuery: "",

  commandPaletteOpen: false,
  settingsOpen: INITIAL_DEMO?.settingsOpen ?? false,
  toast: null,
  settings: {
    themeId: INITIAL_DEMO?.themeId ?? "midnight-aurora",
    refreshIntervalMs: 5000,
    showSystemProcesses: true,
    pauseWhenUnfocused: true,
  },

  init: async () => {
    if (isDemoMode()) return;

    try {
      const saved = await loadAppSettings();
      set({
        settings: {
          themeId: saved.themeId || "midnight-aurora",
          refreshIntervalMs:
            typeof saved.refreshIntervalMs === "number" ? saved.refreshIntervalMs : 5000,
          showSystemProcesses: saved.showSystemProcesses ?? true,
          pauseWhenUnfocused: saved.pauseWhenUnfocused ?? true,
        },
      });
    } catch {
      // 使用默认设置
    }
    await get().pollSnapshot();
  },

  pollSnapshot: async (overrideScope?: string) => {
    if (isDemoMode()) return;
    if (pollInFlight && !overrideScope) return;
    pollInFlight = true;
    try {
      const { nav, dockerTab, commandPaletteOpen } = get();
      const scope = overrideScope ?? (commandPaletteOpen ? "all" : nav);
      const includeImages = scope === "docker" && dockerTab === "images";
      const snap = await fetchSystemSnapshot(scope, includeImages);

      set((state) => {
        const prev = state.snapshot;
        // 若当前页未下发完整列表，保留上次缓存避免瞬间闪烁
        const mergedProcesses =
          snap.processes.length > 0 ? snap.processes : (prev?.processes ?? []);
        const mergedImages =
          snap.docker.images.length > 0
            ? snap.docker.images
            : (prev?.docker.images ?? []);

        return {
          snapshot: {
            ...snap,
            processes: mergedProcesses,
            docker: {
              ...snap.docker,
              images: mergedImages,
            },
          },
          loading: false,
          error: null,
          history: {
            cpu: pushSeries(state.history.cpu, snap.cpu.usagePercent),
            gpu: pushSeries(state.history.gpu, snap.gpu.deviceUtilization),
            mem: pushSeries(state.history.mem, snap.memory.usagePercent),
            rx: pushSeries(state.history.rx, snap.network.rxBytesPerSec),
            tx: pushSeries(state.history.tx, snap.network.txBytesPerSec),
          },
        };
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      pollInFlight = false;
    }
  },

  applyDockerSnapshot: (docker) => {
    set((state) => {
      if (!state.snapshot) return state;
      return {
        snapshot: {
          ...state.snapshot,
          docker,
        },
      };
    });
  },

  setNav: (nav) => {
    set({ nav });
    void get().pollSnapshot(nav);
  },

  setDetail: (detail) => set({ detail }),
  setPaused: (paused) => set({ paused }),
  setWindowFocused: (windowFocused) => set({ windowFocused }),

  setProcSort: (col, dir) =>
    set((state) => {
      if (dir) return { procSortBy: col, procSortDir: dir };
      if (state.procSortBy === col) {
        return { procSortDir: state.procSortDir === "desc" ? "asc" : "desc" };
      }
      return { procSortBy: col, procSortDir: col === "name" ? "asc" : "desc" };
    }),

  setProcQuery: (procQuery) => set({ procQuery }),
  setProcFilter: (procFilter) => set({ procFilter }),
  setPortQuery: (portQuery) => set({ portQuery }),
  setPortSource: (portSource) => set({ portSource }),

  setDockerTab: (dockerTab) => {
    set({ dockerTab });
    if (dockerTab === "images") {
      void get().pollSnapshot("docker");
    }
  },

  setDockerSort: (col) =>
    set((state) => {
      if (state.dockerSortBy === col) {
        return { dockerSortDir: state.dockerSortDir === "desc" ? "asc" : "desc" };
      }
      return { dockerSortBy: col, dockerSortDir: col === "name" ? "asc" : "desc" };
    }),

  setDockerQuery: (dockerQuery) => set({ dockerQuery }),

  setCommandPaletteOpen: (commandPaletteOpen) => {
    set({ commandPaletteOpen });
    if (commandPaletteOpen) {
      void get().pollSnapshot("all");
    }
  },

  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),

  updateSettings: async (partial) => {
    const next = { ...get().settings, ...partial };
    set({ settings: next });
    try {
      await saveAppSettings(next);
    } catch {
      // 忽略持久化异常
    }
  },

  showToast: (text, tone = "info") => {
    const id = ++toastSeq;
    set({ toast: { id, text, tone } });
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 2800);
  },
}));
