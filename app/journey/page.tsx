"use client";

import { useState } from "react";
import { JourneyPath } from "@/components/JourneyPath";
import { Card, Empty } from "@/components/ui";
import { childrenOf, topTracks } from "@/lib/leveling";
import { useStore } from "@/lib/store";
import { OVERALL, levelUpsFor } from "@/lib/trace";

export default function JourneyPage() {
  const s = useStore();
  const h = s.history!;
  const data = s.data!;
  const [scope, setScope] = useState(OVERALL);
  const scopes = [OVERALL, ...topTracks(data.tracks).flatMap((t) => [t.id, ...childrenOf(data.tracks, t.id).map((c) => c.id)])];
  const ups = levelUpsFor(h, scope);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">🗺️ เส้นทางสู่ Level ปัจจุบัน</h1>
        <p className="text-sm text-muted">ทุกจุดคือ 1 Level กดเพื่อดูว่าผ่านอะไรมาบ้าง · สีของจุด = สายที่ให้ XP มากที่สุดในช่วงนั้น · ⚙️ = มีการเปลี่ยนกติกา</p>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {scopes.map((id) => {
          const t = s.trackById.get(id);
          return (
            <button
              key={id}
              onClick={() => setScope(id)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm transition ${
                scope === id ? "border-gold bg-gold/15 text-gold" : "border-line bg-card text-muted hover:text-ink"
              } ${t?.parent_id ? "text-xs" : ""}`}
            >
              {id === OVERALL ? "⭐ รวม" : `${t?.icon} ${t?.name}`}
            </button>
          );
        })}
      </div>
      {h.steps.length === 0 ? (
        <Empty>ยังไม่มีรายการ เริ่มบันทึกสิ่งแรกเพื่อออกเดินทาง</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
          <Card className="p-2">
            <JourneyPath scope={scope} />
          </Card>
          <div className="space-y-3">
            <Card>
              <div className="text-xs text-muted">Level up ทั้งหมด</div>
              <div className="pixel mt-1 text-xl text-gold">{ups.length}</div>
              {ups.length > 1 && (
                <div className="mt-2 text-xs text-muted">
                  เฉลี่ย{" "}
                  {Math.round((Date.parse(ups.at(-1)!.date) - Date.parse(h.steps[0].date)) / 86_400_000 / ups.length)} วัน / Level
                </div>
              )}
            </Card>
            {h.curveEvents.length > 0 && (
              <Card>
                <div className="mb-2 text-xs text-muted">⚙️ การเปลี่ยนกติกา Level</div>
                <ul className="space-y-1 text-sm">
                  {h.curveEvents.map((c) => (
                    <li key={c.curve.id}>
                      {c.curve.effective_from}: base {c.curve.base} ({c.curve.growth}) {c.curve.note && `· ${c.curve.note}`}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
