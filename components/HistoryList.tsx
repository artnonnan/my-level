"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import type { ChangeLogRow } from "@/lib/types";
import { Button, inputClass } from "./ui";

const TABLE_LABEL: Record<string, string> = {
  entries: "รายการ",
  entry_xp: "XP ของรายการ",
  entry_places: "สถานที่ของรายการ",
  tracks: "สาย",
  activity_types: "ประเภทกิจกรรม",
  achievements: "Badge",
  xp_curves: "กติกา Level",
  bucket_list: "Bucket list",
  settings: "โปรไฟล์",
};
const OP_LABEL = { insert: "เพิ่ม", update: "แก้ไข", delete: "ลบ" } as const;
const SKIP = new Set(["updated_at", "created_at"]);

function show(v: unknown): string {
  if (v == null) return "—";
  if (typeof v === "string") return v.length > 80 ? `${v.slice(0, 80)}…` : v;
  return JSON.stringify(v);
}

function label(row: ChangeLogRow, s: ReturnType<typeof useStore>): string {
  const r = (row.after ?? row.before ?? {}) as Record<string, unknown>;
  if (typeof r.title === "string") return r.title;
  if (typeof r.name === "string") return r.name;
  if (row.table_name === "entry_xp") {
    const e = s.entryById.get(String(r.entry_id));
    const t = s.trackById.get(String(r.track_id));
    return `${e?.title ?? "รายการ"} → ${t?.name ?? "สาย"} ${r.xp} XP`;
  }
  if (row.table_name === "entry_places") {
    const e = s.entryById.get(String(r.entry_id));
    return `${e?.title ?? "รายการ"} → ${s.placeByCode.get(String(r.place_code))?.name_th ?? r.place_code}`;
  }
  if (row.table_name === "xp_curves") return `base ${r.base} (${r.growth}) ตั้งแต่ ${r.effective_from}`;
  return row.row_id;
}

export function HistoryRow({ row }: { row: ChangeLogRow }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const before = (row.before ?? {}) as Record<string, unknown>;
  const after = (row.after ?? {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (k) => !SKIP.has(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]),
  );
  const color = { insert: "text-ok", update: "text-gold", delete: "text-danger" }[row.op];
  return (
    <div className="rounded-xl border border-line bg-card/60 px-3 py-2 text-sm">
      <button className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(!open)}>
        <span className={`shrink-0 text-xs ${color}`}>{OP_LABEL[row.op]}</span>
        <span className="shrink-0 text-xs text-muted">{TABLE_LABEL[row.table_name] ?? row.table_name}</span>
        <span className="min-w-0 flex-1 truncate">{label(row, s)}</span>
        <span className="shrink-0 text-[11px] text-muted">{new Date(row.at).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-1 border-t border-line pt-2 text-xs">
          <div className="text-muted">โดย {row.actor}</div>
          {row.op === "update" ? (
            keys.length ? (
              keys.map((k) => (
                <div key={k} className="grid grid-cols-[7rem_1fr] gap-2">
                  <span className="text-muted">{k}</span>
                  <span>
                    <span className="text-danger line-through">{show(before[k])}</span> → <span className="text-ok">{show(after[k])}</span>
                  </span>
                </div>
              ))
            ) : (
              <div className="text-muted">ไม่มีค่าที่เปลี่ยน</div>
            )
          ) : (
            <pre className="overflow-x-auto rounded bg-panel p-2 text-[11px] text-muted">{JSON.stringify(row.after ?? row.before, null, 2)}</pre>
          )}
        </div>
      )}
    </div>
  );
}

export function HistoryList() {
  const s = useStore();
  const [table, setTable] = useState("");
  const [rows, setRows] = useState<ChangeLogRow[] | null>(null);
  const [limit, setLimit] = useState(100);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRows(null);
    s.changeLog({ table: table || undefined, limit })
      .then(setRows)
      .catch((e: Error) => setError(e.message));
  }, [table, limit, s.data]);

  return (
    <div className="space-y-3">
      <select className={inputClass} value={table} onChange={(e) => setTable(e.target.value)}>
        <option value="">ทุกตาราง</option>
        {Object.entries(TABLE_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      {error && <div className="text-sm text-danger">{error}</div>}
      {!rows ? (
        <div className="text-sm text-muted">กำลังโหลด…</div>
      ) : (
        <div className="space-y-1.5">
          {rows.map((r) => (
            <HistoryRow key={r.id} row={r} />
          ))}
          {rows.length >= limit && (
            <Button className="w-full" onClick={() => setLimit(limit + 200)}>
              โหลดเพิ่ม
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
