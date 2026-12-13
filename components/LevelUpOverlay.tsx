"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { OVERALL } from "@/lib/trace";

export function LevelUpOverlay() {
  const s = useStore();
  const c = s.celebration;

  useEffect(() => {
    if (!c) return;
    const t = setTimeout(() => s.clearCelebration(), 3800);
    return () => clearTimeout(t);
  }, [c, s]);

  if (!c) return null;
  const main = c.lines.find((l) => l.scope === OVERALL) ?? c.lines[0];
  const rest = c.lines.filter((l) => l !== main);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => s.clearCelebration()}>
      <div className="absolute inset-0 bg-black/70" />
      <div className="rays pointer-events-none absolute size-[140vmax] rounded-full opacity-70" />
      <div key={c.id} className="pop relative flex flex-col items-center gap-3 px-6 text-center">
        <div className="pixel text-xl text-gold glow-gold sm:text-3xl">LEVEL UP!</div>
        <div className="text-sm text-muted">{s.scopeName(main.scope)}</div>
        <div className="pixel text-5xl sm:text-7xl" style={{ color: s.scopeColor(main.scope) }}>
          {main.level}
        </div>
        {rest.length > 0 && (
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {rest.map((l) => (
              <span key={l.scope} className="rounded-full border border-line bg-panel px-3 py-1 text-sm" style={{ color: s.scopeColor(l.scope) }}>
                {s.trackById.get(l.scope)?.icon} {s.scopeName(l.scope)} → <span className="pixel text-[11px]">Lv.{l.level}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
