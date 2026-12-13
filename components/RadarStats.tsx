"use client";

import type { Track } from "@/lib/types";

export function RadarStats({ tracks, levels, size = 300, onPick }: { tracks: Track[]; levels: Record<string, number>; size?: number; onPick?: (t: Track) => void }) {
  const n = tracks.length;
  if (n < 3) {
    return (
      <div className="flex flex-wrap justify-center gap-3">
        {tracks.map((t) => (
          <div key={t.id} className="text-center">
            <div className="text-2xl">{t.icon}</div>
            <div className="pixel text-xs" style={{ color: t.color }}>
              Lv.{levels[t.id] ?? 1}
            </div>
          </div>
        ))}
      </div>
    );
  }
  const max = Math.max(5, ...tracks.map((t) => levels[t.id] ?? 1));
  const top = Math.ceil(max / 5) * 5;
  const c = size / 2;
  const r = size / 2 - 44;
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, v: number) => [c + Math.cos(angle(i)) * r * v, c + Math.sin(angle(i)) * r * v] as const;
  const rings = [0.25, 0.5, 0.75, 1];
  const poly = tracks.map((t, i) => pt(i, Math.min(1, (levels[t.id] ?? 1) / top)).join(",")).join(" ");

  return (
    <svg viewBox={`0 0 ${size} ${size + 18}`} className="mx-auto w-full max-w-[340px]">
      <defs>
        <radialGradient id="radar-fill">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      {rings.map((k) => (
        <polygon key={k} points={tracks.map((_, i) => pt(i, k).join(",")).join(" ")} fill="none" stroke="#2a3260" strokeWidth={1} />
      ))}
      {tracks.map((_, i) => {
        const [x, y] = pt(i, 1);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#2a3260" strokeWidth={1} />;
      })}
      <polygon points={poly} fill="url(#radar-fill)" stroke="#fbbf24" strokeWidth={2} style={{ transition: "all 0.4s ease" }} />
      {tracks.map((t, i) => {
        const [x, y] = pt(i, Math.min(1, (levels[t.id] ?? 1) / top));
        return <circle key={t.id} cx={x} cy={y} r={4} fill={t.color} stroke="#0d1020" strokeWidth={1.5} style={{ transition: "all 0.4s ease" }} />;
      })}
      {tracks.map((t, i) => {
        const [x, y] = pt(i, 1.22);
        return (
          <g key={t.id} transform={`translate(${x},${y})`} className={onPick ? "cursor-pointer" : ""} onClick={() => onPick?.(t)}>
            <text textAnchor="middle" y={-4} fontSize={18}>
              {t.icon}
            </text>
            <text textAnchor="middle" y={12} fontSize={8} fill={t.color} style={{ fontFamily: "var(--font-pixel)" }}>
              Lv.{levels[t.id] ?? 1}
            </text>
          </g>
        );
      })}
      <text x={c} y={size + 14} textAnchor="middle" fontSize={8} fill="#8f97c4">
        เต็มวง = Lv.{top}
      </text>
    </svg>
  );
}
