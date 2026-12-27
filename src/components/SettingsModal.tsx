import { Check, X } from "lucide-react";
import { THEME_PRESETS, type NexoTheme } from "../themes/presets";
import { useAppStore } from "../store/useAppStore";
import { BrandLogo } from "./BrandLogo";
import { INTERVAL_OPTIONS } from "./TitleBar";

interface SettingsModalProps {
  theme: NexoTheme;
}

export function SettingsModal({ theme }: SettingsModalProps) {
  const { ui } = theme;
  const { settingsOpen, setSettingsOpen, settings, updateSettings } = useAppStore();

  if (!settingsOpen) return null;

  return (
    <div
      onClick={() => setSettingsOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(2, 6, 23, 0.58)", backdropFilter: "blur(4px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: ui.surfaceBg, borderColor: ui.border }}
      >
        <div
          className="h-12 px-5 border-b flex items-center justify-between"
          style={{ borderColor: ui.border }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <BrandLogo theme={theme} size={18} />
            <span>偏好设置 · 外观与采样</span>
          </div>
          <button
            onClick={() => setSettingsOpen(false)}
            className="p-1 rounded hover:opacity-80"
            style={{ color: ui.textMuted }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* 配色主题网格（延续 NexoTerm 风格） */}
          <div className="space-y-2.5">
            <div className="font-semibold">配色主题</div>
            <div className="grid grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const active = preset.id === settings.themeId;
                return (
                  <button
                    key={preset.id}
                    onClick={() => void updateSettings({ themeId: preset.id })}
                    className="p-3 rounded-xl border text-left transition flex items-center justify-between"
                    style={{
                      background: preset.ui.appBg,
                      borderColor: active ? preset.ui.accent : preset.ui.border,
                      boxShadow: active ? `0 0 0 1px ${preset.ui.accent}` : "none",
                    }}
                  >
                    <div className="space-y-2">
                      <div className="font-medium" style={{ color: preset.ui.textPrimary }}>
                        {preset.name}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {preset.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ background: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    {active && (
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center"
                        style={{ background: preset.ui.accent, color: preset.ui.appBg }}
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 采样与低功耗节能设置 */}
          <div className="space-y-2.5">
            <div className="font-semibold">采样频率与低功耗模式</div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {INTERVAL_OPTIONS.map((opt) => {
                const active = settings.refreshIntervalMs === opt.ms;
                return (
                  <button
                    key={opt.ms}
                    onClick={() => void updateSettings({ refreshIntervalMs: opt.ms })}
                    className="py-2 px-2 rounded-lg border text-center transition"
                    style={{
                      background: active ? ui.accentSoft : ui.appBg,
                      borderColor: active ? ui.accent : ui.border,
                      color: active ? ui.accent : ui.textPrimary,
                    }}
                  >
                    <div className="mono font-semibold">{opt.label}</div>
                    <div className="text-[11px] mt-0.5 opacity-75">{opt.desc}</div>
                  </button>
                );
              })}
            </div>

            <div
              className="p-3.5 rounded-xl border flex items-center justify-between gap-3"
              style={{ background: ui.appBg, borderColor: ui.border }}
            >
              <div>
                <div className="font-medium">窗口切到后台 / 失焦时自动休眠</div>
                <div className="mt-0.5" style={{ color: ui.textMuted }}>
                  开启后切到其他软件时暂停全部后台采样，回到 NexoBento 瞬间自动刷新（推荐开启）
                </div>
              </div>
              <button
                onClick={() =>
                  void updateSettings({
                    pauseWhenUnfocused: !settings.pauseWhenUnfocused,
                  })
                }
                className="w-10 h-6 rounded-full p-0.5 transition shrink-0 flex items-center"
                style={{
                  background: settings.pauseWhenUnfocused ? ui.accent : ui.elevatedBg,
                  justifyContent: settings.pauseWhenUnfocused ? "flex-end" : "flex-start",
                }}
              >
                <span
                  className="w-5 h-5 rounded-full block"
                  style={{ background: "#ffffff" }}
                />
              </button>
            </div>
          </div>

          {/* 进程过滤开关 */}
          <div
            className="p-3.5 rounded-xl border flex items-center justify-between gap-3"
            style={{ background: ui.appBg, borderColor: ui.border }}
          >
            <div>
              <div className="font-medium">显示系统与 root 进程</div>
              <div className="mt-0.5" style={{ color: ui.textMuted }}>
                关闭后仅展示当前登录用户的应用与开发进程，列表更清爽
              </div>
            </div>
            <button
              onClick={() =>
                void updateSettings({
                  showSystemProcesses: !settings.showSystemProcesses,
                })
              }
              className="w-10 h-6 rounded-full p-0.5 transition shrink-0 flex items-center"
              style={{
                background: settings.showSystemProcesses ? ui.accent : ui.elevatedBg,
                justifyContent: settings.showSystemProcesses ? "flex-end" : "flex-start",
              }}
            >
              <span
                className="w-5 h-5 rounded-full block"
                style={{ background: "#ffffff" }}
              />
            </button>
          </div>

          <div className="flex items-center justify-between pt-1" style={{ color: ui.textMuted }}>
            <span>NexoBento v0.1.0 · Tauri v2 + Rust</span>
            <span className="mono">⌘K 速搜 · ⌘, 设置</span>
          </div>
        </div>
      </div>
    </div>
  );
}
