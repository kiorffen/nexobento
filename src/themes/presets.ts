export interface NexoTheme {
  id: string;
  name: string;
  isDark: boolean;
  swatches: [string, string, string, string];
  ui: {
    appBg: string;
    titlebarBg: string;
    surfaceBg: string;
    elevatedBg: string;
    border: string;
    accent: string;
    accentSoft: string;
    green: string;
    greenSoft: string;
    purple: string;
    purpleSoft: string;
    amber: string;
    amberSoft: string;
    red: string;
    redSoft: string;
    textPrimary: string;
    textMuted: string;
  };
}

export const THEME_PRESETS: NexoTheme[] = [
  {
    id: "midnight-aurora",
    name: "Midnight Aurora",
    isDark: true,
    swatches: ["#38bdf8", "#34d399", "#a78bfa", "#fbbf24"],
    ui: {
      appBg: "#0b0f1a",
      titlebarBg: "#090d16",
      surfaceBg: "#111827",
      elevatedBg: "#161f33",
      border: "rgba(148, 163, 184, 0.14)",
      accent: "#38bdf8",
      accentSoft: "rgba(56, 189, 248, 0.16)",
      green: "#34d399",
      greenSoft: "rgba(52, 211, 153, 0.14)",
      purple: "#a78bfa",
      purpleSoft: "rgba(167, 139, 250, 0.16)",
      amber: "#fbbf24",
      amberSoft: "rgba(251, 191, 36, 0.14)",
      red: "#f87171",
      redSoft: "rgba(248, 113, 113, 0.14)",
      textPrimary: "#e2e8f0",
      textMuted: "#7f8ea3",
    },
  },
  {
    id: "obsidian-emerald",
    name: "Obsidian Emerald",
    isDark: true,
    swatches: ["#10b981", "#38bdf8", "#a78bfa", "#f59e0b"],
    ui: {
      appBg: "#0d1112",
      titlebarBg: "#090c0d",
      surfaceBg: "#141a1c",
      elevatedBg: "#1b2427",
      border: "rgba(148, 163, 184, 0.14)",
      accent: "#10b981",
      accentSoft: "rgba(16, 185, 129, 0.16)",
      green: "#34d399",
      greenSoft: "rgba(52, 211, 153, 0.14)",
      purple: "#a78bfa",
      purpleSoft: "rgba(167, 139, 250, 0.15)",
      amber: "#f59e0b",
      amberSoft: "rgba(245, 158, 11, 0.15)",
      red: "#f87171",
      redSoft: "rgba(248, 113, 113, 0.15)",
      textPrimary: "#e5ece9",
      textMuted: "#849690",
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    isDark: true,
    swatches: ["#7aa2f7", "#9ece6a", "#bb9af7", "#e0af68"],
    ui: {
      appBg: "#1a1b26",
      titlebarBg: "#16161e",
      surfaceBg: "#202230",
      elevatedBg: "#292e42",
      border: "rgba(169, 177, 214, 0.14)",
      accent: "#7aa2f7",
      accentSoft: "rgba(122, 162, 247, 0.16)",
      green: "#9ece6a",
      greenSoft: "rgba(158, 206, 106, 0.15)",
      purple: "#bb9af7",
      purpleSoft: "rgba(187, 154, 247, 0.16)",
      amber: "#e0af68",
      amberSoft: "rgba(224, 175, 104, 0.15)",
      red: "#f7768e",
      redSoft: "rgba(247, 118, 142, 0.15)",
      textPrimary: "#c0caf5",
      textMuted: "#737aa2",
    },
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha",
    isDark: true,
    swatches: ["#89b4fa", "#a6e3a1", "#cba6f7", "#f9e2af"],
    ui: {
      appBg: "#1e1e2e",
      titlebarBg: "#181825",
      surfaceBg: "#252538",
      elevatedBg: "#313244",
      border: "rgba(205, 214, 244, 0.13)",
      accent: "#89b4fa",
      accentSoft: "rgba(137, 180, 250, 0.16)",
      green: "#a6e3a1",
      greenSoft: "rgba(166, 227, 161, 0.15)",
      purple: "#cba6f7",
      purpleSoft: "rgba(203, 166, 247, 0.16)",
      amber: "#f9e2af",
      amberSoft: "rgba(249, 226, 175, 0.15)",
      red: "#f38ba8",
      redSoft: "rgba(243, 139, 168, 0.15)",
      textPrimary: "#cdd6f4",
      textMuted: "#9399b2",
    },
  },
  {
    id: "solarized-dark",
    name: "Solarized Dark",
    isDark: true,
    swatches: ["#2aa198", "#859900", "#6c71c4", "#b58900"],
    ui: {
      appBg: "#002b36",
      titlebarBg: "#00212b",
      surfaceBg: "#073642",
      elevatedBg: "#0d4352",
      border: "rgba(147, 161, 161, 0.18)",
      accent: "#2aa198",
      accentSoft: "rgba(42, 161, 152, 0.2)",
      green: "#859900",
      greenSoft: "rgba(133, 153, 0, 0.18)",
      purple: "#6c71c4",
      purpleSoft: "rgba(108, 113, 196, 0.2)",
      amber: "#b58900",
      amberSoft: "rgba(181, 137, 0, 0.18)",
      red: "#dc322f",
      redSoft: "rgba(220, 50, 47, 0.18)",
      textPrimary: "#eee8d5",
      textMuted: "#839496",
    },
  },
  {
    id: "nord-frost",
    name: "Nord Frost",
    isDark: true,
    swatches: ["#88c0d0", "#a3be8c", "#b48ead", "#ebcb8b"],
    ui: {
      appBg: "#242933",
      titlebarBg: "#1e222a",
      surfaceBg: "#2e3440",
      elevatedBg: "#3b4252",
      border: "rgba(216, 222, 233, 0.13)",
      accent: "#88c0d0",
      accentSoft: "rgba(136, 192, 208, 0.16)",
      green: "#a3be8c",
      greenSoft: "rgba(163, 190, 140, 0.16)",
      purple: "#b48ead",
      purpleSoft: "rgba(180, 142, 173, 0.16)",
      amber: "#ebcb8b",
      amberSoft: "rgba(235, 203, 139, 0.16)",
      red: "#bf616a",
      redSoft: "rgba(191, 97, 106, 0.18)",
      textPrimary: "#eceff4",
      textMuted: "#9aa5b8",
    },
  },
  {
    id: "daylight-paper",
    name: "Daylight Paper",
    isDark: false,
    swatches: ["#0284c7", "#059669", "#7c3aed", "#d97706"],
    ui: {
      appBg: "#f6f8fb",
      titlebarBg: "#edf1f7",
      surfaceBg: "#ffffff",
      elevatedBg: "#e9eff6",
      border: "rgba(15, 23, 42, 0.11)",
      accent: "#0284c7",
      accentSoft: "rgba(2, 132, 199, 0.12)",
      green: "#059669",
      greenSoft: "rgba(5, 150, 105, 0.12)",
      purple: "#7c3aed",
      purpleSoft: "rgba(124, 58, 237, 0.12)",
      amber: "#d97706",
      amberSoft: "rgba(217, 119, 6, 0.12)",
      red: "#dc2626",
      redSoft: "rgba(220, 38, 38, 0.12)",
      textPrimary: "#0f172a",
      textMuted: "#64748b",
    },
  },
];

export function getThemeById(id: string): NexoTheme {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}
