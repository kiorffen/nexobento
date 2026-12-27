interface SparklineProps {
  data: number[];
  color: string;
  secondaryData?: number[];
  secondaryColor?: string;
  maxVal?: number;
  height?: number;
}

export function Sparkline({
  data,
  color,
  secondaryData,
  secondaryColor,
  maxVal,
  height = 36,
}: SparklineProps) {
  const width = 180;
  const pts = data.length >= 2 ? data : [0, data[0] ?? 0];
  const secPts =
    secondaryData && secondaryData.length >= 2
      ? secondaryData
      : secondaryData
        ? [0, secondaryData[0] ?? 0]
        : null;

  const computedMax =
    maxVal ??
    Math.max(
      1,
      ...pts,
      ...(secPts ?? []),
    );

  const toCoords = (arr: number[]) =>
    arr.map((v, i) => {
      const x = (i / Math.max(1, arr.length - 1)) * width;
      const ratio = Math.max(0, Math.min(1, v / computedMax));
      const y = height - 3 - ratio * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

  const primaryCoords = toCoords(pts);
  const linePath = `M ${primaryCoords.join(" L ")}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  const secPath = secPts ? `M ${toCoords(secPts).join(" L ")}` : null;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="w-full block"
      style={{ height }}
    >
      <path d={areaPath} fill={color} opacity="0.12" />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {secPath && secondaryColor && (
        <path
          d={secPath}
          fill="none"
          stroke={secondaryColor}
          strokeWidth="1.5"
          strokeDasharray="3 2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
