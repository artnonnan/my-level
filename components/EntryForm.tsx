"use client";

import { useEffect, useMemo, useState } from "react";
import { today } from "@/lib/leveling";
import { useStore } from "@/lib/store";
import type { Entry, PlaceKind, Track } from "@/lib/types";
import { splitXp, suggestXp, weightsToTrackIds } from "@/lib/xp";
import { Button, Field, Sheet, Toggle, fmtNum, inputClass } from "./ui";

type AllocRow = { trackId: string; xp: string };

export function trackLabel(t: Track, byId: Map<string, Track>): string {
  const parent = t.parent_id ? byId.get(t.parent_id) : null;
  return `${t.icon} ${parent ? `${parent.name} › ` : ""}${t.name}`;
}

export function EntryForm({ entry, initialTypeId }: { entry: Entry | null; initialTypeId?: string }) {
  const s = useStore();
  const data = s.data!;
  const history = s.history!;
  const types = data.types.filter((t) => !t.archived || t.id === entry?.type_id);
  const existingStep = entry ? history.steps.find((x) => x.entryId === entry.id) : undefined;

  const [typeId, setTypeId] = useState(entry?.type_id ?? initialTypeId ?? types[0]?.id ?? "");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [date, setDate] = useState(entry?.date ?? today());
  const [amount, setAmount] = useState(entry?.amount != null ? String(entry.amount) : "");
  const [details, setDetails] = useState<Record<string, string>>(entry?.details ?? {});
  const [note, setNote] = useState(entry?.note ?? "");
  const [cover, setCover] = useState(entry?.cover_url ?? "");
  const [pr, setPr] = useState(entry?.pr ?? false);
  const [endorsed, setEndorsed] = useState(entry?.endorsed ?? false);
  const [priv, setPriv] = useState(entry?.private ?? false);
  const [places, setPlaces] = useState<string[]>(existingStep?.places ?? []);
  const [placeKind, setPlaceKind] = useState<PlaceKind>("province");
  const [placeQuery, setPlaceQuery] = useState("");
  const [manual, setManual] = useState(!!entry);
  const [alloc, setAlloc] = useState<AllocRow[]>(
    existingStep ? Object.entries(existingStep.gained).map(([trackId, xp]) => ({ trackId, xp: String(xp) })) : [],
  );
  const [busy, setBusy] = useState(false);

  const type = s.typeById.get(typeId);
  const activeTracks = data.tracks.filter((t) => !t.archived);

  const visitedBefore = useMemo(() => {
    const set = new Set<string>();
    for (const st of history.steps) if (st.entryId !== entry?.id && st.date <= date) for (const c of st.places) set.add(c);
    return set;
  }, [history, entry?.id, date]);

  const suggestion = type
    ? suggestXp(type, { amount: amount ? Number(amount) : null, pr, endorsed, places, visitedBefore })
    : { total: 0, breakdown: [] };

  const suggestedAlloc = useMemo<AllocRow[]>(() => {
    if (!type) return [];
    const split = splitXp(suggestion.total, weightsToTrackIds(type, data.tracks));
    return Object.entries(split).map(([trackId, xp]) => ({ trackId, xp: String(xp) }));
  }, [type, suggestion.total, data.tracks]);

  useEffect(() => {
    if (!manual) setAlloc(suggestedAlloc);
  }, [manual, suggestedAlloc]);

  const allocTotal = alloc.reduce((sum, r) => sum + (Number(r.xp) || 0), 0);
  const placeResults = useMemo(() => {
    const q = placeQuery.trim().toLowerCase();
    return data.places
      .filter((p) => p.kind === placeKind && !places.includes(p.code))
      .filter((p) => !q || p.name_th.includes(q) || p.name_en.toLowerCase().includes(q) || p.code.toLowerCase() === q)
      .slice(0, 14);
  }, [data.places, placeKind, placeQuery, places]);

  const close = () => s.open(null);

  const save = async () => {
    if (!type || !title.trim()) return;
    setBusy(true);
    const xp: Record<string, number> = {};
    for (const r of alloc) {
      const v = Math.round(Number(r.xp) || 0);
      if (r.trackId && v) xp[r.trackId] = (xp[r.trackId] ?? 0) + v;
    }
    const id = await s.saveEntry(
      {
        id: entry?.id,
        type_id: type.id,
        title: title.trim(),
        date,
        note,
        cover_url: cover.trim(),
        amount: amount === "" ? null : Number(amount),
        details: Object.fromEntries(Object.entries(details).filter(([, v]) => v?.trim())),
        pr,
        endorsed,
        private: priv,
      },
      xp,
      type.uses_places ? places : [],
    );
    setBusy(false);
    if (id) s.open({ kind: "entry", id });
  };

  return (
    <Sheet
      wide
      onClose={close}
      title={entry ? "✏️ แก้ไขรายการ" : "✨ เพิ่มรายการใหม่"}
      footer={
        <div className="flex items-center gap-3">
          <div className="flex-1 text-sm">
            รวม <span className="pixel text-gold">+{fmtNum(allocTotal)}</span> XP
          </div>
          <Button variant="gold" disabled={busy || !title.trim() || !type} onClick={() => void save()}>
            {busy ? "กำลังบันทึก…" : "บันทึก"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {types.map((t) => (
            <button
              key={t.id}
              onClick={() => setTypeId(t.id)}
              className={`rounded-full border px-3 py-1.5 text-sm transition ${t.id === typeId ? "border-gold bg-gold/15 text-gold" : "border-line bg-card text-muted hover:text-ink"}`}
            >
              {t.icon} {t.name}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
          <Field label="ชื่อ">
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type?.slug === "book" ? "เช่น Clean Code" : ""} />
          </Field>
          <Field label="วันที่">
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>

        {type?.unit && (
          <Field label={`จำนวน (${type.unit})`} hint={type.xp_per_unit ? `${type.xp_per_unit} XP ต่อ ${type.unit}` : undefined}>
            <input type="number" inputMode="decimal" className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        )}

        {type?.uses_places && (
          <div className="space-y-2 rounded-xl border border-line bg-card/50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">สถานที่ (ที่ใหม่ได้ {type.first_visit_xp} XP · ไปซ้ำ {type.revisit_xp} XP)</span>
              <div className="flex gap-1">
                {(["province", "country"] as const).map((k) => (
                  <button key={k} onClick={() => setPlaceKind(k)} className={`rounded-lg px-2 py-1 text-xs ${placeKind === k ? "bg-accent-soft text-ink" : "text-muted"}`}>
                    {k === "province" ? "จังหวัด" : "ประเทศ"}
                  </button>
                ))}
              </div>
            </div>
            {places.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {places.map((c) => (
                  <button key={c} onClick={() => setPlaces(places.filter((x) => x !== c))} className="rounded-full bg-cyan-500/20 px-2.5 py-1 text-xs text-cyan-200">
                    {visitedBefore.has(c) ? "🔁" : "🆕"} {s.placeByCode.get(c)?.name_th ?? c} ✕
                  </button>
                ))}
              </div>
            )}
            <input className={inputClass} placeholder="ค้นหาชื่อ…" value={placeQuery} onChange={(e) => setPlaceQuery(e.target.value)} />
            <div className="flex flex-wrap gap-1.5">
              {placeResults.map((p) => (
                <button
                  key={p.code}
                  onClick={() => {
                    setPlaces([...places, p.code]);
                    setPlaceQuery("");
                  }}
                  className="rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:border-cyan-400 hover:text-ink"
                >
                  {visitedBefore.has(p.code) ? "✓ " : ""}
                  {p.name_th}
                </button>
              ))}
            </div>
          </div>
        )}

        {type && type.fields.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {type.fields.map((f) => (
              <Field key={f.key} label={f.label}>
                {f.type === "textarea" ? (
                  <textarea className={inputClass} rows={3} value={details[f.key] ?? ""} onChange={(e) => setDetails({ ...details, [f.key]: e.target.value })} />
                ) : (
                  <input
                    type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "url" ? "url" : "text"}
                    className={inputClass}
                    value={details[f.key] ?? ""}
                    onChange={(e) => setDetails({ ...details, [f.key]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </div>
        )}

        <Field label="บันทึก / ความรู้สึก">
          <textarea className={inputClass} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Field label="รูปปก (URL)">
          <input className={inputClass} value={cover} onChange={(e) => setCover(e.target.value)} placeholder="https://…" />
        </Field>

        <div className="flex flex-wrap gap-2">
          {(type?.pr_bonus ?? 0) > 0 && <Toggle checked={pr} onChange={setPr} label={`🏆 Personal Record (+${type?.pr_bonus})`} />}
          <Toggle checked={endorsed} onChange={setEndorsed} label="❤️ แฟน / คนที่เกี่ยวข้องรับรอง" />
          <Toggle checked={priv} onChange={setPriv} label="🔒 ส่วนตัว (คนอื่นเห็นแค่ XP)" />
        </div>

        <div className="space-y-2 rounded-xl border border-gold/30 bg-gold/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-gold">XP ที่ได้</span>
            {manual ? (
              <button className="text-xs text-accent underline" onClick={() => setManual(false)}>
                {entry ? "คำนวณใหม่ตามเรตปัจจุบัน" : "ใช้ค่าแนะนำ"}
              </button>
            ) : (
              <span className="text-xs text-muted">คำนวณอัตโนมัติ (แก้ตัวเลขได้)</span>
            )}
          </div>
          {suggestion.breakdown.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[11px] text-muted">
              {suggestion.breakdown.map((b) => (
                <span key={b.label} className="rounded bg-panel px-1.5 py-0.5">
                  {b.label}: +{fmtNum(b.xp)}
                </span>
              ))}
              <span className="rounded bg-panel px-1.5 py-0.5 text-ink">แนะนำ {fmtNum(suggestion.total)}</span>
            </div>
          )}
          {entry && manual && <p className="text-[11px] text-muted">XP ของรายการเดิมถูกเก็บไว้ตามตอนบันทึก ประวัติ Level จะไม่เปลี่ยนเองถ้าไม่กดคำนวณใหม่</p>}
          {alloc.map((r, i) => (
            <div key={i} className="flex gap-2">
              <select
                className={inputClass}
                value={r.trackId}
                onChange={(e) => {
                  setManual(true);
                  setAlloc(alloc.map((x, j) => (j === i ? { ...x, trackId: e.target.value } : x)));
                }}
              >
                <option value="">— เลือกสาย —</option>
                {activeTracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {trackLabel(t, s.trackById)}
                  </option>
                ))}
              </select>
              <input
                type="number"
                className={`${inputClass} w-28`}
                value={r.xp}
                onChange={(e) => {
                  setManual(true);
                  setAlloc(alloc.map((x, j) => (j === i ? { ...x, xp: e.target.value } : x)));
                }}
              />
              <button
                className="px-2 text-muted hover:text-danger"
                onClick={() => {
                  setManual(true);
                  setAlloc(alloc.filter((_, j) => j !== i));
                }}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            className="text-xs text-accent"
            onClick={() => {
              setManual(true);
              setAlloc([...alloc, { trackId: "", xp: "10" }]);
            }}
          >
            + ให้ XP สายอื่นด้วย
          </button>
        </div>
      </div>
    </Sheet>
  );
}
