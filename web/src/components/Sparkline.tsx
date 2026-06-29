// 단순 SVG 스파크라인. series(오래된→최근) 를 받아 추세선을 그린다.
export function Sparkline({
  series,
  width = 200,
  height = 44,
}: {
  series: number[];
  width?: number;
  height?: number;
}) {
  if (!series || series.length < 2) {
    return <div className="text-[11px] text-ink-500">시계열 데이터 부족</div>;
  }
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const pad = 3;
  const w = width - pad * 2;
  const h = height - pad * 2;
  const pts = series.map((v, i) => {
    const x = pad + (i / (series.length - 1)) * w;
    const y = pad + (1 - (v - min) / span) * h;
    return [x, y] as const;
  });
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const up = series[series.length - 1] >= series[0];
  const color = up ? "#34d8c4" : "#fb7185";
  const area = `${d} L${pts[pts.length - 1][0].toFixed(1)} ${height - pad} L${pts[0][0].toFixed(1)} ${height - pad} Z`;

  return (
    <svg width={width} height={height} className="overflow-visible">
      <path d={area} fill={color} opacity={0.12} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.5} fill={color} />
    </svg>
  );
}
