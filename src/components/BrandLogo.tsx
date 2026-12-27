import type { NexoTheme } from "../themes/presets";

interface BrandLogoProps {
  theme: NexoTheme;
  size?: number;
}

/** 方案 4 · 分区监控矩阵（Bento Core）零反光矢量 Logo */
export function BrandLogo({ theme, size = 18 }: BrandLogoProps) {
  const { ui } = theme;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <rect width="256" height="256" rx="58" fill={ui.surfaceBg} />
      <rect
        x="6"
        y="6"
        width="244"
        height="244"
        rx="52"
        fill="none"
        stroke={ui.border}
        strokeWidth="4"
      />
      {/* 左侧大卡片：资源环形仪表 */}
      <rect x="38" y="42" width="106" height="172" rx="20" fill={ui.elevatedBg} />
      <circle
        cx="91"
        cy="112"
        r="32"
        fill="none"
        stroke={ui.appBg}
        strokeWidth="14"
      />
      <circle
        cx="91"
        cy="112"
        r="32"
        fill="none"
        stroke={ui.accent}
        strokeWidth="14"
        strokeDasharray="140 210"
        strokeLinecap="round"
        transform="rotate(-90 91 112)"
      />
      <rect x="63" y="166" width="56" height="14" rx="7" fill={ui.green} />
      <rect x="63" y="186" width="36" height="10" rx="5" fill={ui.textMuted} opacity="0.45" />
      {/* 右上卡片：端口/进程排序条 */}
      <rect x="156" y="42" width="62" height="80" rx="18" fill={ui.accent} />
      <rect x="170" y="62" width="34" height="10" rx="5" fill={ui.appBg} />
      <rect x="170" y="80" width="24" height="10" rx="5" fill={ui.appBg} opacity="0.7" />
      <rect x="170" y="98" width="16" height="10" rx="5" fill={ui.appBg} opacity="0.45" />
      {/* 右下卡片：Docker 容器积木 */}
      <rect x="156" y="134" width="62" height="80" rx="18" fill={ui.purple} />
      <rect x="170" y="152" width="15" height="15" rx="4" fill={ui.appBg} />
      <rect x="190" y="152" width="15" height="15" rx="4" fill={ui.appBg} />
      <rect x="170" y="172" width="15" height="15" rx="4" fill={ui.appBg} />
      <rect x="190" y="172" width="15" height="15" rx="4" fill={ui.appBg} opacity="0.55" />
    </svg>
  );
}
