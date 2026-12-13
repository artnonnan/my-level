"use client";

import { ancestorsOf } from "@/lib/leveling";
import { useStore } from "@/lib/store";
import { OVERALL, band, scopeLevel, type Band, type History } from "@/lib/trace";
import type { Track } from "@/lib/types";
import { Button, Sheet, fmtDate, fmtNum } from "./ui";

export function topOf(tracks: Track[], id: string): string {
  return ancestorsOf(tracks, id).at(-1) ?? id;
}

export function bandColors(h: History, b: Band, scope: string): { trackId: string; xp: number }[] {
  const byTrack = new Map<string, number>();
  for (const c of b.contributions) {
    const step = h.steps[c.stepIndex];
    const entries = Object.entries(step.gained).filter(([id]) => {
      if (scope === OVERALL) return true;
      return id === scope || ancestorsOf(h.ctx.tracks, id).includes(scope);
    });
    const total = entries.reduce((s, [, v]) => s + v, 0) || 1;
    for (const [id, v] of entries) {
      const key = scope === OVERALL ? topOf(h.ctx.tracks, id) : id;
      byTrack.set(key, (byTrack.get(key) ?? 0) + (c.xp * v) / total);
    }
  }
  return [...byTrack.entries()].map(([trackId, xp]) => ({ trackId, xp })).sort((a, b) => b.xp - a.xp);
}

export function LevelCard({ scope, level }: { scope: string; level: number }) {
  const s = useStore();
  const h = s.history!;
  const b = band(h, scope, level);
  const finalLevel = scopeLevel(h.steps.at(-1)?.levelAfter ?? { overall: 1, tracks: {} }, scope);
  const colors = bandColors(h, b, scope);
  const filled = b.contributions.reduce((x, c) => x + c.xp, 0);
  const width = b.hi - b.lo;
  const startIdx = b.reached?.stepIndex ?? 0;
  const endIdx = b.left?.stepIndex ?? Number.MAX_SAFE_INTEGER;
  const badges = h.unlocks.filter((u) => u.stepIndex >= startIdx && u.stepIndex < endIdx && (b.reached || u.stepIndex >= 0));
  const crossing = b.reached ? s.entryById.get(b.reached.entryId) : undefined;
  const t = s.trackById.get(scope);
  const close = () => s.open(null);

  return (
    <Sheet
      onClose={close}
      title={
        <span className="flex items-center gap-2">
          <span>{scope === OVERALL ? "⭐" : t?.icon}</span>
          <span>{s.scopeName(scope)}</span>
          <span className="pixel text-xs" style={{ color: s.scopeColor(scope) }}>
            Lv.{level} → {level + 1}
          </span>
        </span>
      }
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" disabled={level <= 1} onClick={() => s.open({ kind: "level", scope, level: level - 1 })}>
            ◀ Lv.{level - 1}
          </Button>
          <Button className="flex-1" disabled={level >= finalLevel} onClick={() => s.open({ kind: "level", scope, level: level + 1 })}>
            Lv.{level + 1} ▶
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-line bg-card p-3 text-sm">
          {level === 1 ? (
            <p>
              จุดเริ่มต้นของการผจญภัย {h.steps[0] && <>· เริ่มบันทึก {fmtDate(h.steps[0].date)}</>}
            </p>
          ) : b.reached ? (
            <p>
              ถึง <b className="pixel text-xs text-gold">Lv.{level}</b> เมื่อ <b>{fmtDate(b.reached.date)}</b> เพราะ{" "}
              {crossing ? (
                <button className="text-accent underline" onClick={() => s.open({ kind: "entry", id: crossing.id })}>
                  {s.typeById.get(crossing.type_id)?.icon} {crossing.title}
                </button>
              ) : (
                <span className="text-muted">🔒 รายการส่วนตัว</span>
              )}
            </p>
          ) : (
            <p className="text-muted">ยังไม่ถึง Level นี้</p>
          )}
          {b.days != null && <p className="mt-1 text-muted">ใช้เวลาใน Level นี้ {b.days} วัน</p>}
          {b.current && (
            <p className="mt-1 text-gold">
              ตอนนี้อยู่ Level นี้ · อีก {fmtNum(width - filled)} XP ถึง Lv.{level + 1}
            </p>
          )}
        </div>

        <div>
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>XP ในช่วงนี้มาจาก</span>
            <span>
              {fmtNum(filled)} / {fmtNum(width)}
            </span>
          </div>
          <div className="flex h-4 w-full overflow-hidden rounded-full bg-black/40">
            {colors.map((c) => (
              <div key={c.trackId} title={s.scopeName(c.trackId)} style={{ width: `${(c.xp / width) * 100}%`, background: s.scopeColor(c.trackId) }} />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2 text-[11px]">
            {colors.map((c) => (
              <span key={c.trackId} style={{ color: s.scopeColor(c.trackId) }}>
                {s.trackById.get(c.trackId)?.icon} {s.scopeName(c.trackId)} {Math.round((c.xp / Math.max(1, filled)) * 100)}%
              </span>
            ))}
          </div>
        </div>

        {badges.length > 0 && (
          <div className="rounded-xl border border-gold/40 bg-gold/5 p-3">
            <div className="mb-1 text-xs text-gold">Badge ที่ได้ในช่วงนี้</div>
            <div className="flex flex-wrap gap-2">
              {badges.map((u) => {
                const a = s.data!.achievements.find((x) => x.id === u.achievementId);
                return (
                  <span key={u.achievementId} className="rounded-full bg-panel px-2.5 py-1 text-sm">
                    {a?.icon} {a?.name}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 text-xs text-muted">รายการที่ทำให้ผ่านช่วงนี้ ({b.contributions.length})</div>
          <div className="space-y-1.5">
            {b.contributions.map((c) => {
              const step = h.steps[c.stepIndex];
              const e = s.entryById.get(c.entryId);
              const type = s.typeById.get(step.typeId);
              const isCrossing = b.left?.entryId === c.entryId;
              return (
                <button
                  key={c.entryId}
                  disabled={!e}
                  onClick={() => e && s.open({ kind: "entry", id: e.id })}
                  className="flex w-full items-center gap-2 rounded-xl border border-line bg-card/60 px-3 py-2 text-left text-sm hover:border-accent/60 disabled:hover:border-line"
                >
                  <span>{e ? type?.icon : "🔒"}</span>
                  <span className="min-w-0 flex-1 truncate">{e ? e.title : <span className="text-muted">รายการส่วนตัว</span>}</span>
                  {isCrossing && <span className="rounded bg-gold/20 px-1.5 text-[10px] text-gold">พาข้าม Level</span>}
                  <span className="text-[11px] text-muted">{fmtDate(step.date)}</span>
                  <span className="pixel w-14 text-right text-[10px] text-gold">+{fmtNum(c.xp)}</span>
                </button>
              );
            })}
            {!b.contributions.length && <div className="text-sm text-muted">ยังไม่มี</div>}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
