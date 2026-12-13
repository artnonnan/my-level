"use client";

import { useMemo, useState } from "react";
import { EntryCard } from "@/components/EntryCard";
import { trackLabel } from "@/components/EntryForm";
import { Empty, inputClass } from "@/components/ui";
import { ancestorsOf } from "@/lib/leveling";
import { useStore } from "@/lib/store";

export default function LogPage() {
  const s = useStore();
  const h = s.history!;
  const data = s.data!;
  const [trackId, setTrackId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [q, setQ] = useState("");

  const steps = useMemo(() => {
    const query = q.trim().toLowerCase();
    return h.steps
      .filter((st) => !typeId || st.typeId === typeId)
      .filter((st) => !trackId || Object.keys(st.gained).some((id) => id === trackId || ancestorsOf(data.tracks, id).includes(trackId)))
      .filter((st) => {
        if (!query) return true;
        const e = s.entryById.get(st.entryId);
        return !!e && (e.title.toLowerCase().includes(query) || e.note.toLowerCase().includes(query));
      })
      .reverse();
  }, [h, typeId, trackId, q, data.tracks, s.entryById]);

  const byMonth = useMemo(() => {
    const groups: { month: string; items: typeof steps }[] = [];
    for (const st of steps) {
      const m = st.date.slice(0, 7);
      if (groups.at(-1)?.month !== m) groups.push({ month: m, items: [] });
      groups.at(-1)!.items.push(st);
    }
    return groups;
  }, [steps]);

  const months = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">📜 บันทึกการผจญภัย</h1>
      <div className="grid gap-2 sm:grid-cols-3">
        <input className={inputClass} placeholder="ค้นหา…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={inputClass} value={trackId} onChange={(e) => setTrackId(e.target.value)}>
          <option value="">ทุกสาย</option>
          {data.tracks
            .filter((t) => !t.archived)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {trackLabel(t, s.trackById)}
              </option>
            ))}
        </select>
        <select className={inputClass} value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          <option value="">ทุกประเภท</option>
          {data.types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.icon} {t.name}
            </option>
          ))}
        </select>
      </div>
      {byMonth.map((g) => (
        <div key={g.month}>
          <div className="sticky top-12 z-10 -mx-1 mb-2 bg-bg/80 px-1 py-1 text-sm font-semibold text-muted backdrop-blur">
            {months[Number(g.month.slice(5, 7)) - 1]} {g.month.slice(0, 4)} · {g.items.length} รายการ
          </div>
          <div className="space-y-2">
            {g.items.map((st) => (
              <EntryCard key={st.entryId} step={st} />
            ))}
          </div>
        </div>
      ))}
      {!steps.length && <Empty>ไม่มีรายการ</Empty>}
    </div>
  );
}
