"use client";

import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { band, levelUpsFor, scopeLevel } from "@/lib/trace";
import { bandColors } from "./LevelCard";
import { fmtDate } from "./ui";

const GAP = 120;
const W = 360;

export function JourneyPath({ scope }: { scope: string }) {
  const s = useStore();
  const h = s.history!;
  const current = scopeLevel(h.steps.at(-1)?.levelAfter ?? { overall: 1, tracks: {} }, scope);
  const ups = levelUpsFor(h, scope);
  const levels = Array.from({ length: current + 1 }, (_, i) => current + 1 - i);
  const ref = useRef<HTMLDivElement>(null);

  const nodes = levels.map((level, i) => {
    const x = W / 2 + Math.sin(i * 1.1) * 110;
    const y = 70 + i * GAP;
    return { level, x, y };
  });

  const pathD = nodes
    .map((n, i) => {
      if (i === 0) return `M ${n.x} ${n.y}`;
      const p = nodes[i - 1];
      const my = (p.y + n.y) / 2;
      return `C ${p.x} ${my}, ${n.x} ${my}, ${n.x} ${n.y}`;
    })
    .join(" ");
  const height = 70 + (nodes.length - 1) * GAP + 80;
  const doneFrom = 1;

  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
  }, [scope]);

  return (
    <div ref={ref} className="relative mx-auto w-full max-w-[420px]">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full">
        <defs>
          <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <path d={pathD} fill="none" stroke="#1b2140" strokeWidth={26} strokeLinecap="round" />
        <path d={pathD} fill="none" stroke="url(#road)" strokeWidth={4} strokeDasharray="2 10" strokeLinecap="round" opacity={0.8} />
        {nodes.map((n, i) => {
          const locked = n.level > current;
          const isCurrent = n.level === current;
          const b = locked ? null : band(h, scope, n.level);
          const colors = b ? bandColors(h, b, scope) : [];
          const main = colors[0]?.trackId;
          const color = locked ? "#2a3260" : main ? s.scopeColor(main) : s.scopeColor(scope);
          const up = ups.find((u) => u.level === n.level);
          const nextUp = ups.find((u) => u.level === n.level + 1);
          const from = up?.stepIndex ?? 0;
          const to = nextUp?.stepIndex ?? Number.MAX_SAFE_INTEGER;
          const badges = locked ? [] : h.unlocks.filter((u) => u.stepIndex >= from && u.stepIndex < to);
          const prs = locked ? 0 : h.steps.filter((st) => st.pr && st.index >= from && st.index < to).length;
          const curveChange = locked ? [] : h.curveEvents.filter((c) => c.stepIndex >= from && c.stepIndex < to && n.level >= doneFrom);
          const side = n.x > W / 2 ? -1 : 1;
          const entry = up ? s.entryById.get(up.entryId) : undefined;
          return (
            <g
              key={n.level}
              className={locked ? "" : "cursor-pointer"}
              onClick={() => !locked && s.open({ kind: "level", scope, level: n.level })}
              style={{ animation: `float-up 0.4s ease-out ${Math.min(i, 12) * 0.04}s both` }}
            >
              {isCurrent && <circle cx={n.x} cy={n.y} r={40} fill={color} opacity={0.18} className="animate-pulse" />}
              <circle cx={n.x} cy={n.y} r={isCurrent ? 30 : 25} fill="#0d1020" stroke={color} strokeWidth={isCurrent ? 5 : 3} />
              <text x={n.x} y={n.y - 2} textAnchor="middle" fontSize={locked ? 18 : 8} fill={locked ? "#8f97c4" : "#eef0ff"} style={{ fontFamily: "var(--font-pixel)" }}>
                {locked ? "?" : "Lv"}
              </text>
              {!locked && (
                <text x={n.x} y={n.y + 13} textAnchor="middle" fontSize={13} fill={color} style={{ fontFamily: "var(--font-pixel)" }}>
                  {n.level}
                </text>
              )}
              <text x={n.x + side * 42} y={n.y - 6} textAnchor={side > 0 ? "start" : "end"} fontSize={11} fill="#8f97c4">
                {locked ? "Level ถัดไป" : n.level === 1 ? "เริ่มต้น" : up ? fmtDate(up.date) : ""}
              </text>
              {!locked && n.level > 1 && (
                <text x={n.x + side * 42} y={n.y + 9} textAnchor={side > 0 ? "start" : "end"} fontSize={11} fill="#eef0ff">
                  {entry ? `${s.typeById.get(entry.type_id)?.icon ?? ""} ${entry.title.length > 18 ? `${entry.title.slice(0, 18)}…` : entry.title}` : "🔒 ส่วนตัว"}
                </text>
              )}
              {(badges.length > 0 || prs > 0 || curveChange.length > 0) && (
                <text x={n.x + side * 42} y={n.y + 26} textAnchor={side > 0 ? "start" : "end"} fontSize={13}>
                  {badges
                    .slice(0, 5)
                    .map((u) => s.data!.achievements.find((a) => a.id === u.achievementId)?.icon ?? "")
                    .join("")}
                  {prs > 0 ? "🏆" : ""}
                  {curveChange.length ? "⚙️" : ""}
                </text>
              )}
              {isCurrent && (
                <text x={n.x} y={n.y + 48} textAnchor="middle" fontSize={9} fill="#fbbf24" style={{ fontFamily: "var(--font-pixel)" }}>
                  YOU
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
