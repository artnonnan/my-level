"use client";

import { useMemo, useState } from "react";
import { GeoMap } from "@/components/GeoMap";
import { Button, Card, Field, SectionTitle, fmtDate, inputClass } from "@/components/ui";
import { useStore } from "@/lib/store";
import { REGION_LABEL } from "@/lib/types";

export default function MapPage() {
  const s = useStore();
  const h = s.history!;
  const data = s.data!;
  const [tab, setTab] = useState<"thailand" | "world">("thailand");
  const [picked, setPicked] = useState<string | null>(null);
  const counts = h.acc.places;
  const provinces = data.places.filter((p) => p.kind === "province");
  const countries = data.places.filter((p) => p.kind === "country");
  const visitedProvinces = provinces.filter((p) => counts.has(p.code));
  const visitedCountries = countries.filter((p) => counts.has(p.code));
  const regions = Object.keys(REGION_LABEL).map((r) => {
    const all = provinces.filter((p) => p.region === r);
    return { r, all: all.length, done: all.filter((p) => counts.has(p.code)).length };
  });
  const stamps = h.firstVisits.filter((f) => s.placeByCode.get(f.code)?.kind === (tab === "thailand" ? "province" : "country")).slice().reverse();
  const visits = picked ? h.steps.filter((st) => st.places.includes(picked)).reverse() : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-2xl font-bold">🧭 แผนที่นักสำรวจ</h1>
        <div className="flex gap-1 rounded-xl border border-line bg-panel p-1">
          {(["thailand", "world"] as const).map((k) => (
            <button
              key={k}
              onClick={() => {
                setTab(k);
                setPicked(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm ${tab === k ? "bg-accent-soft text-ink" : "text-muted"}`}
            >
              {k === "thailand" ? `🇹🇭 ไทย ${visitedProvinces.length}/77` : `🌍 โลก ${visitedCountries.length}`}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid gap-4 ${tab === "thailand" ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}>
        <Card>
          <div className={tab === "thailand" ? "mx-auto max-w-[360px]" : ""}>
            <GeoMap kind={tab} counts={counts} onPick={setPicked} color={tab === "thailand" ? "#06b6d4" : "#22c55e"} />
          </div>
          <p className="mt-2 text-center text-[10px] text-muted">
            {tab === "thailand" ? "ขอบเขตจังหวัด: geoBoundaries (CC BY 4.0)" : "ขอบเขตประเทศ: Natural Earth via world-atlas"} · สีเข้ม = ไปบ่อย
          </p>
        </Card>
        {tab === "thailand" && (
          <Card>
            <SectionTitle>ความคืบหน้าแต่ละภาค</SectionTitle>
            <div className="space-y-2.5">
              {regions.map((g) => (
                <div key={g.r}>
                  <div className="flex justify-between text-sm">
                    <span>{REGION_LABEL[g.r]}</span>
                    <span className={g.done === g.all ? "text-gold" : "text-muted"}>
                      {g.done}/{g.all} {g.done === g.all && "✨"}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/40">
                    <div className="h-full rounded-full bg-cyan-400" style={{ width: `${(g.done / g.all) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      {picked && (
        <Card>
          <SectionTitle right={<button className="text-xs text-muted" onClick={() => setPicked(null)}>✕</button>}>
            📍 {s.placeByCode.get(picked)?.name_th ?? picked}
          </SectionTitle>
          {visits.length ? (
            <div className="space-y-1">
              {visits.map((st) => {
                const e = s.entryById.get(st.entryId);
                return (
                  <button
                    key={st.entryId}
                    disabled={!e}
                    onClick={() => e && s.open({ kind: "entry", id: e.id })}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-panel"
                  >
                    <span>{st.newPlaces.includes(picked) ? "🆕" : "🔁"}</span>
                    <span className="min-w-0 flex-1 truncate">{e?.title ?? "🔒 รายการส่วนตัว"}</span>
                    <span className="text-[11px] text-muted">{fmtDate(st.date)}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted">ยังไม่เคยไป</p>
          )}
        </Card>
      )}

      <Card>
        <SectionTitle>🛂 พาสปอร์ต ({stamps.length})</SectionTitle>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
          {stamps.map((f, i) => {
            const p = s.placeByCode.get(f.code);
            return (
              <button
                key={f.code}
                onClick={() => s.entryById.get(f.entryId) && s.open({ kind: "entry", id: f.entryId })}
                className="flex aspect-square flex-col items-center justify-center rounded-full border-2 border-dashed p-1 text-center transition hover:scale-105"
                style={{ borderColor: ["#06b6d4", "#ec4899", "#fbbf24", "#22c55e", "#8b5cf6"][i % 5], transform: `rotate(${((i * 37) % 17) - 8}deg)` }}
              >
                <span className="line-clamp-2 text-[11px] leading-tight font-semibold">{p?.name_th ?? f.code}</span>
                <span className="text-[9px] text-muted">{fmtDate(f.date)}</span>
              </button>
            );
          })}
        </div>
        {!stamps.length && <p className="text-sm text-muted">ยังไม่มีตราประทับ</p>}
      </Card>

      <BucketList />
    </div>
  );
}

function BucketList() {
  const s = useStore();
  const data = s.data!;
  const h = s.history!;
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const items = data.bucket.filter((b) => !b.deleted_at);
  const options = useMemo(() => [...data.places].sort((a, b) => a.sort_order - b.sort_order), [data.places]);

  return (
    <Card>
      <SectionTitle>🎯 Bucket list</SectionTitle>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((b) => {
          const done = b.place_code ? h.acc.places.has(b.place_code) : false;
          return (
            <div key={b.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${done ? "border-gold/50 bg-gold/10" : "border-line bg-panel/60"}`}>
              <span>{done ? "🔓" : "🔒"}</span>
              <span className="min-w-0 flex-1">
                <span className={done ? "text-gold" : ""}>{b.title}</span>
                {b.place_code && <span className="ml-1 text-xs text-muted">· {s.placeByCode.get(b.place_code)?.name_th}</span>}
              </span>
              {s.canEdit && (
                <button className="text-xs text-muted hover:text-danger" onClick={() => void s.upsert("bucket_list", { ...b, deleted_at: new Date().toISOString() })}>
                  ✕
                </button>
              )}
            </div>
          );
        })}
        {!items.length && <p className="text-sm text-muted">ยังไม่มีที่อยากไป</p>}
      </div>
      {s.canEdit && (
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="อยากไป / อยากทำ">
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น ดูแสงเหนือ" />
          </Field>
          <Field label="ผูกกับสถานที่ (ปลดล็อกอัตโนมัติเมื่อไปถึง)">
            <select className={inputClass} value={code} onChange={(e) => setCode(e.target.value)}>
              <option value="">— ไม่ผูก —</option>
              {options.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.kind === "province" ? "🇹🇭" : "🌍"} {p.name_th}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            <Button
              variant="gold"
              disabled={!title.trim()}
              onClick={() =>
                void s.upsert("bucket_list", { title: title.trim(), place_code: code || null }).then((ok) => {
                  if (ok) {
                    setTitle("");
                    setCode("");
                  }
                })
              }
            >
              เพิ่ม
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
