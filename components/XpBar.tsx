"use client";

import { progress, type CurveRule } from "@/lib/leveling";
import { fmtNum } from "./ui";

export function XpBar({ xp, curve, color = "#fbbf24", size = "md", showNumbers = true }: { xp: number; curve: CurveRule; color?: string; size?: "sm" | "md" | "lg"; showNumbers?: boolean }) {
  const p = progress(xp, curve);
  const h = { sm: "h-1.5", md: "h-2.5", lg: "h-4" }[size];
  return (
    <div className="w-full">
      <div className={`relative w-full overflow-hidden rounded-full bg-black/40 ring-1 ring-white/5 ${h}`}>
        <div className="xp-fill absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, p.pct * 100)}%`, backgroundColor: color }} />
      </div>
      {showNumbers && (
        <div className="mt-1 flex justify-between text-[11px] text-muted">
          <span>
            {fmtNum(p.into)} / {fmtNum(p.needed)} XP
          </span>
          <span>อีก {fmtNum(p.needed - p.into)} ถึง Lv.{p.level + 1}</span>
        </div>
      )}
    </div>
  );
}
