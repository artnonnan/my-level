"use client";

import { Card, fmtDate } from "@/components/ui";
import { useStore } from "@/lib/store";
import { ruleProgress } from "@/lib/trace";

export default function AchievementsPage() {
  const s = useStore();
  const h = s.history!;
  const list = s.data!.achievements.filter((a) => !a.archived);
  const unlocks = new Map(h.unlocks.map((u) => [u.achievementId, u]));
  const done = list.filter((a) => unlocks.has(a.id)).length;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">🏅 Achievements</h1>
          <p className="text-sm text-muted">กด badge ที่ปลดล็อกแล้วเพื่อดูรายการที่ทำให้ได้</p>
        </div>
        <div className="pixel text-sm text-gold">
          {done}/{list.length}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {list.map((a) => {
          const u = unlocks.get(a.id);
          const p = ruleProgress(a.rule, h.acc, h.ctx, a.id);
          const secret = a.hidden && !u;
          const entry = u ? s.entryById.get(u.entryId) : undefined;
          return (
            <Card key={a.id} className={`flex flex-col items-center gap-1.5 text-center ${u ? "border-gold/40" : "opacity-60"}`}>
              <button
                disabled={!entry}
                onClick={() => entry && s.open({ kind: "entry", id: entry.id })}
                className={`flex size-16 items-center justify-center rounded-2xl text-4xl ${u ? "bg-gold/15 shadow-lg shadow-gold/20" : "bg-panel grayscale"}`}
              >
                {secret ? "❔" : a.icon}
              </button>
              <div className="text-sm font-semibold">{secret ? "???" : a.name}</div>
              <div className="text-[11px] text-muted">{secret ? "Badge ลับ" : a.description}</div>
              {u ? (
                <div className="text-[11px] text-gold">ได้เมื่อ {fmtDate(u.date)}</div>
              ) : (
                !secret && (
                  <div className="w-full">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (p.value / Math.max(1, p.target)) * 100)}%` }} />
                    </div>
                    <div className="mt-0.5 text-[10px] text-muted">
                      {Math.floor(Math.min(p.value, p.target)).toLocaleString()}/{p.target.toLocaleString()}
                    </div>
                  </div>
                )
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
