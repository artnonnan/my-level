"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import type { ChangeLogRow } from "@/lib/types";
import { ImpactChips } from "./EntryCard";
import { HistoryRow } from "./HistoryList";
import { Button, Sheet, fmtDate, fmtNum } from "./ui";

export function EntrySheet({ id }: { id: string }) {
  const s = useStore();
  const entry = s.entryById.get(id);
  const step = s.history!.steps.find((x) => x.entryId === id);
  const [log, setLog] = useState<ChangeLogRow[] | null>(null);

  useEffect(() => {
    if (!s.canEdit) return;
    s.changeLog({ table: "entries", rowId: id, limit: 50 })
      .then(setLog)
      .catch(() => setLog([]));
  }, [id, s.canEdit]);

  if (!entry) return null;
  const type = s.typeById.get(entry.type_id);
  const close = () => s.open(null);
  const unlocked = step ? step.unlocked.map((a) => s.data!.achievements.find((x) => x.id === a)).filter(Boolean) : [];

  return (
    <Sheet
      onClose={close}
      title={
        <span>
          {type?.icon} {entry.title}
        </span>
      }
      footer={
        s.canEdit ? (
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => s.open({ kind: "form", entry })}>
              ✏️ แก้ไข
            </Button>
            {entry.deleted_at ? (
              <Button onClick={() => void s.setDeleted(entry.id, false).then((ok) => ok && close())}>♻️ กู้คืน</Button>
            ) : (
              <Button variant="danger" onClick={() => confirm("ลบรายการนี้? (กู้คืนได้ภายหลัง)") && void s.setDeleted(entry.id, true).then((ok) => ok && close())}>
                🗑️ ลบ
              </Button>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {entry.cover_url && <img src={entry.cover_url} alt="" className="max-h-64 w-full rounded-xl object-cover" />}
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{type?.name}</span>
          <span>· {fmtDate(entry.date)}</span>
          {entry.amount != null && type?.unit && (
            <span>
              · {entry.amount} {type.unit}
            </span>
          )}
          {entry.pr && <span className="rounded bg-gold/20 px-1.5 text-xs text-gold">🏆 PR</span>}
          {entry.endorsed && <span className="rounded bg-pink-500/20 px-1.5 text-xs text-pink-300">❤️ รับรองแล้ว</span>}
          {entry.private && <span className="rounded bg-line px-1.5 text-xs">🔒 ส่วนตัว</span>}
          {entry.deleted_at && <span className="rounded bg-danger/20 px-1.5 text-xs text-danger">ลบแล้ว</span>}
        </div>

        {step && (
          <div className="rounded-xl border border-line bg-card p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs text-muted">รายการนี้ให้</span>
              <span className="pixel text-sm text-gold">+{fmtNum(step.total)} XP</span>
            </div>
            <ImpactChips entryId={id} />
            <p className="mt-2 text-[11px] text-muted">กดที่ chip เพื่อดูว่า Level นั้นมาจากอะไรบ้าง</p>
          </div>
        )}

        {unlocked.length > 0 && (
          <div className="rounded-xl border border-gold/40 bg-gold/5 p-3">
            <div className="mb-1 text-xs text-gold">ปลดล็อก Badge</div>
            <div className="flex flex-wrap gap-2">
              {unlocked.map((a) => (
                <span key={a!.id} className="rounded-full bg-panel px-2.5 py-1 text-sm">
                  {a!.icon} {a!.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {step && step.places.length > 0 && (
          <div>
            <div className="mb-1 text-xs text-muted">สถานที่</div>
            <div className="flex flex-wrap gap-1.5">
              {step.places.map((c) => (
                <span key={c} className={`rounded-full px-2.5 py-1 text-xs ${step.newPlaces.includes(c) ? "bg-cyan-500/20 text-cyan-300" : "bg-panel text-muted"}`}>
                  📍 {s.placeByCode.get(c)?.name_th ?? c}
                  {step.newPlaces.includes(c) && " · ครั้งแรก!"}
                </span>
              ))}
            </div>
          </div>
        )}

        {type && type.fields.some((f) => entry.details?.[f.key]) && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {type.fields
              .filter((f) => entry.details?.[f.key])
              .map((f) => (
                <div key={f.key} className="contents">
                  <dt className="text-muted">{f.label}</dt>
                  <dd className="break-words whitespace-pre-wrap">
                    {f.type === "url" ? (
                      <a href={entry.details[f.key]} target="_blank" rel="noreferrer" className="text-accent underline">
                        {entry.details[f.key]}
                      </a>
                    ) : (
                      entry.details[f.key]
                    )}
                  </dd>
                </div>
              ))}
          </dl>
        )}

        {entry.note && <p className="text-sm leading-relaxed whitespace-pre-wrap">{entry.note}</p>}

        {s.canEdit && log && log.length > 0 && (
          <div>
            <div className="mb-1 text-xs text-muted">ประวัติการแก้ไขรายการนี้</div>
            <div className="space-y-1.5">
              {log.map((r) => (
                <HistoryRow key={r.id} row={r} />
              ))}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
