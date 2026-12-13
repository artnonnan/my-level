"use client";

import { ancestorsOf, childrenOf, progress } from "@/lib/leveling";
import { useStore } from "@/lib/store";
import { OVERALL } from "@/lib/trace";
import { Card, SectionTitle, fmtNum } from "./ui";

export function WhyThisLevel({ scope }: { scope: string }) {
  const s = useStore();
  const h = s.history!;
  const tracks = h.ctx.tracks;
  const inScope = (id: string) => scope === OVERALL || id === scope || ancestorsOf(tracks, id).includes(scope);

  const perEntry = h.steps
    .map((st) => ({ st, xp: Object.entries(st.gained).reduce((sum, [id, v]) => sum + (inScope(id) ? v : 0), 0) }))
    .filter((x) => x.xp > 0);
  const total = perEntry.reduce((a, b) => a + b.xp, 0);
  const top = [...perEntry].sort((a, b) => b.xp - a.xp).slice(0, 6);
  const byType = new Map<string, number>();
  for (const x of perEntry) byType.set(x.st.typeId, (byType.get(x.st.typeId) ?? 0) + x.xp);
  const types = [...byType.entries()].sort((a, b) => b[1] - a[1]);
  const kids = scope === OVERALL ? [] : childrenOf(tracks, scope);
  const finalXp = h.steps.at(-1)?.after ?? { overall: 0, tracks: {} };
  const p = progress(scope === OVERALL ? finalXp.overall : finalXp.tracks[scope] ?? 0, h.curve);
  const palette = ["#fbbf24", "#8b5cf6", "#06b6d4", "#ec4899", "#22c55e", "#f97316", "#3b82f6", "#a3e635"];

  return (
    <Card>
      <SectionTitle>❓ ทำไมถึง Lv.{p.level}</SectionTitle>
      {total === 0 ? (
        <p className="text-sm text-muted">ยังไม่มี XP ในสายนี้</p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm">
            มี <b className="pixel text-xs text-gold">{fmtNum(total)} XP</b> จาก {perEntry.length} รายการ · Lv.{p.level} ต้องใช้ {fmtNum(p.floor)} XP
          </p>

          <div>
            <div className="mb-1 text-xs text-muted">แยกตามประเภท</div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-black/40">
              {types.map(([id, xp], i) => (
                <div key={id} style={{ width: `${(xp / total) * 100}%`, background: palette[i % palette.length] }} title={s.typeById.get(id)?.name} />
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              {types.map(([id, xp], i) => (
                <span key={id} style={{ color: palette[i % palette.length] }}>
                  {s.typeById.get(id)?.icon} {s.typeById.get(id)?.name} {Math.round((xp / total) * 100)}%
                </span>
              ))}
            </div>
          </div>

          {kids.length > 0 && (
            <div>
              <div className="mb-1 text-xs text-muted">แยกตามสายย่อย</div>
              <div className="space-y-1">
                {kids.map((k) => {
                  const xp = finalXp.tracks[k.id] ?? 0;
                  return (
                    <div key={k.id} className="flex items-center gap-2 text-sm">
                      <span className="w-28 truncate">
                        {k.icon} {k.name}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/40">
                        <div className="h-full rounded-full" style={{ width: `${(xp / total) * 100}%`, background: k.color }} />
                      </div>
                      <span className="w-14 text-right text-[11px] text-muted">{fmtNum(xp)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1 text-xs text-muted">รายการที่ให้ XP มากที่สุด</div>
            <div className="space-y-1">
              {top.map(({ st, xp }) => {
                const e = s.entryById.get(st.entryId);
                return (
                  <button
                    key={st.entryId}
                    disabled={!e}
                    onClick={() => e && s.open({ kind: "entry", id: e.id })}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-panel disabled:hover:bg-transparent"
                  >
                    <span>{e ? s.typeById.get(st.typeId)?.icon : "🔒"}</span>
                    <span className="min-w-0 flex-1 truncate">{e?.title ?? <span className="text-muted">รายการส่วนตัว</span>}</span>
                    <span className="text-[11px] text-muted">{Math.round((xp / total) * 100)}%</span>
                    <span className="pixel w-14 text-right text-[10px] text-gold">+{fmtNum(xp)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
