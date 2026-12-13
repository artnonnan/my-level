"use client";

import { useStore } from "@/lib/store";
import { OVERALL, impactOf, type Step } from "@/lib/trace";
import { fmtDate, fmtNum } from "./ui";

export function ImpactChips({ entryId, compact }: { entryId: string; compact?: boolean }) {
  const s = useStore();
  const imp = s.history ? impactOf(s.history, entryId) : null;
  if (!imp) return null;
  const list = imp.impacts.filter((i) => i.scope === OVERALL || !compact || i.after > i.before || !s.trackById.get(i.scope)?.parent_id);
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((i) => {
        const up = i.after > i.before;
        const t = s.trackById.get(i.scope);
        return (
          <button
            key={i.scope}
            onClick={(e) => {
              e.stopPropagation();
              s.open({ kind: "level", scope: i.scope, level: up ? i.before : i.after });
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition hover:brightness-125 ${
              up ? "border-gold/60 bg-gold/10" : "border-line bg-panel"
            }`}
            style={{ color: s.scopeColor(i.scope) }}
            title="ดูว่า Level นี้มาจากอะไรบ้าง"
          >
            <span>{i.scope === OVERALL ? "⭐" : t?.icon}</span>
            <span>{i.scope === OVERALL ? "รวม" : t?.name}</span>
            {up ? (
              <span className="pixel text-[9px] text-gold">
                {i.before}→{i.after}
              </span>
            ) : (
              <span className="text-muted">+{fmtNum(i.xp)}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function EntryCard({ step }: { step: Step }) {
  const s = useStore();
  const entry = s.entryById.get(step.entryId);
  const type = s.typeById.get(step.typeId);
  const hidden = !entry;
  return (
    <div
      role="button"
      tabIndex={hidden ? -1 : 0}
      onClick={() => !hidden && s.open({ kind: "entry", id: step.entryId })}
      onKeyDown={(e) => e.key === "Enter" && !hidden && s.open({ kind: "entry", id: step.entryId })}
      className={`float-up flex w-full items-start gap-3 rounded-2xl border border-line bg-card/70 p-3 text-left transition ${hidden ? "" : "cursor-pointer hover:border-accent/60"}`}
    >
      <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-panel text-2xl">
        {entry?.cover_url ? <img src={entry.cover_url} alt="" className="size-full object-cover" /> : hidden ? "🔒" : type?.icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="truncate font-medium">
            {hidden ? <span className="text-muted">รายการส่วนตัว</span> : entry.title}
            {step.pr && <span className="ml-1.5 rounded bg-gold/20 px-1.5 py-0.5 text-[10px] text-gold">🏆 PR</span>}
          </div>
          <div className="pixel shrink-0 text-[10px] text-gold">+{fmtNum(step.total)}</div>
        </div>
        <div className="mb-1.5 text-xs text-muted">
          {type?.icon} {type?.name} · {fmtDate(step.date)}
          {entry?.amount != null && type?.unit ? ` · ${entry.amount} ${type.unit}` : ""}
          {step.newPlaces.length > 0 && ` · 📍ที่ใหม่ ${step.newPlaces.length}`}
        </div>
        <ImpactChips entryId={step.entryId} compact />
      </div>
    </div>
  );
}
