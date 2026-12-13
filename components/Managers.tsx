"use client";

import { useMemo, useState } from "react";
import { levelFromXp, today } from "@/lib/leveling";
import { useStore } from "@/lib/store";
import { isUnlocked } from "@/lib/trace";
import type { Achievement, ActivityType, FieldDef, FieldType, Rule, Track } from "@/lib/types";
import { trackLabel } from "./EntryForm";
import { Button, Card, Field, SectionTitle, Toggle, fmtDate, inputClass } from "./ui";

const SLUG_RE = /^[a-z0-9-]+$/;

function SlugField({ value, onChange, locked }: { value: string; onChange: (v: string) => void; locked: boolean }) {
  return (
    <Field label="slug (ภาษาอังกฤษ ใช้อ้างอิงใน badge · ตั้งแล้วแก้ไม่ได้)">
      <input
        className={`${inputClass} ${locked ? "opacity-60" : ""}`}
        value={value}
        disabled={locked}
        onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
      />
    </Field>
  );
}

export function ProfileForm() {
  const s = useStore();
  const [v, setV] = useState(s.data!.settings);
  return (
    <Card className="space-y-3">
      <Field label="ชื่อที่แสดง">
        <input className={inputClass} value={v.display_name} onChange={(e) => setV({ ...v, display_name: e.target.value })} />
      </Field>
      <Field label="คำโปรย">
        <input className={inputClass} value={v.tagline} onChange={(e) => setV({ ...v, tagline: e.target.value })} />
      </Field>
      <Field label="รูปโปรไฟล์ (URL)">
        <input className={inputClass} value={v.avatar_url} onChange={(e) => setV({ ...v, avatar_url: e.target.value })} />
      </Field>
      <Button variant="gold" onClick={() => void s.upsert("settings", v)}>
        บันทึก
      </Button>
    </Card>
  );
}

const blankTrack = (): Partial<Track> => ({ slug: "", name: "", icon: "⭐", color: "#8b5cf6", description: "", parent_id: null, sort_order: 50, archived: false });

export function TrackManager() {
  const s = useStore();
  const data = s.data!;
  const h = s.history!;
  const [edit, setEdit] = useState<Partial<Track> | null>(null);
  const final = h.steps.at(-1)?.after.tracks ?? {};
  const roots = data.tracks.filter((t) => !t.parent_id).sort((a, b) => a.sort_order - b.sort_order);

  const row = (t: Track, depth: number) => (
    <div key={t.id}>
      <button
        onClick={() => setEdit(t)}
        className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-panel ${t.archived ? "opacity-50" : ""}`}
        style={{ paddingLeft: 8 + depth * 22 }}
      >
        <span className="inline-block size-3 rounded-full" style={{ background: t.color }} />
        <span>{t.icon}</span>
        <span className="flex-1">{t.name}</span>
        {t.archived && <span className="text-[10px] text-muted">เก็บเข้ากรุ</span>}
        <span className="text-[11px] text-muted">{Math.round(final[t.id] ?? 0)} XP · Lv.{levelFromXp(final[t.id] ?? 0, h.curve)}</span>
      </button>
      {data.tracks
        .filter((c) => c.parent_id === t.id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((c) => row(c, depth + 1))}
    </div>
  );

  const valid = edit && edit.name?.trim() && edit.slug && SLUG_RE.test(edit.slug) && (edit.id || !data.tracks.some((t) => t.slug === edit.slug));

  return (
    <div className="space-y-3">
      <Card>
        <SectionTitle right={<Button onClick={() => setEdit(blankTrack())}>+ เพิ่มสาย</Button>}>สายทั้งหมด</SectionTitle>
        <p className="mb-2 text-xs text-muted">เพิ่มสายหรือสายย่อยได้ทุกเมื่อ ข้อมูลเดิมไม่ถูกแตะ · สายที่ไม่ใช้แล้วให้ “เก็บเข้ากรุ” แทนการลบ XP เดิมยังนับอยู่</p>
        {roots.map((t) => row(t, 0))}
      </Card>
      {edit && (
        <Card className="space-y-3 border-accent/50">
          <div className="font-semibold">{edit.id ? `แก้ไข ${edit.name}` : "สายใหม่"}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SlugField value={edit.slug ?? ""} onChange={(slug) => setEdit({ ...edit, slug })} locked={!!edit.id} />
            <Field label="ชื่อ">
              <input className={inputClass} value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="ไอคอน (emoji)">
              <input className={inputClass} value={edit.icon ?? ""} onChange={(e) => setEdit({ ...edit, icon: e.target.value })} />
            </Field>
            <Field label="สี">
              <input type="color" className="h-11 w-full rounded-xl border border-line bg-panel" value={edit.color ?? "#8b5cf6"} onChange={(e) => setEdit({ ...edit, color: e.target.value })} />
            </Field>
            <Field label="อยู่ใต้สาย (ว่าง = สายหลัก)">
              <select className={inputClass} value={edit.parent_id ?? ""} onChange={(e) => setEdit({ ...edit, parent_id: e.target.value || null })}>
                <option value="">— สายหลัก —</option>
                {data.tracks
                  .filter((t) => t.id !== edit.id)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {trackLabel(t, s.trackById)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="ลำดับ">
              <input type="number" className={inputClass} value={edit.sort_order ?? 0} onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) })} />
            </Field>
          </div>
          <Field label="คำอธิบาย">
            <input className={inputClass} value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          </Field>
          <Toggle checked={!!edit.archived} onChange={(archived) => setEdit({ ...edit, archived })} label="เก็บเข้ากรุ (ซ่อนจาก radar แต่ XP ยังนับ)" />
          <div className="flex gap-2">
            <Button variant="gold" disabled={!valid} onClick={() => void s.upsert("tracks", edit).then((ok) => ok && setEdit(null))}>
              บันทึก
            </Button>
            <Button variant="ghost" onClick={() => setEdit(null)}>
              ยกเลิก
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

const blankType = (): Partial<ActivityType> => ({
  slug: "",
  name: "",
  icon: "✨",
  default_xp: 20,
  unit: null,
  xp_per_unit: 0,
  pr_bonus: 0,
  uses_places: false,
  first_visit_xp: 0,
  revisit_xp: 0,
  fields: [],
  default_tracks: {},
  repeatable: false,
  sort_order: 50,
  archived: false,
});

export function TypeManager() {
  const s = useStore();
  const data = s.data!;
  const [edit, setEdit] = useState<Partial<ActivityType> | null>(null);
  const num = (k: keyof ActivityType) => (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit!, [k]: Number(e.target.value) });
  const valid = edit && edit.name?.trim() && edit.slug && SLUG_RE.test(edit.slug) && (edit.id || !data.types.some((t) => t.slug === edit.slug));
  const fields = edit?.fields ?? [];
  const weights = Object.entries(edit?.default_tracks ?? {});

  return (
    <div className="space-y-3">
      <Card>
        <SectionTitle right={<Button onClick={() => setEdit(blankType())}>+ เพิ่มประเภท</Button>}>ประเภทกิจกรรม</SectionTitle>
        <p className="mb-2 text-xs text-muted">ปรับเรต XP ได้ตลอด มีผลกับรายการใหม่เท่านั้น ประวัติเดิมไม่เปลี่ยน</p>
        <div className="grid gap-1 sm:grid-cols-2">
          {data.types.map((t) => (
            <button key={t.id} onClick={() => setEdit(t)} className={`flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-panel ${t.archived ? "opacity-50" : ""}`}>
              <span>{t.icon}</span>
              <span className="flex-1">{t.name}</span>
              <span className="text-[11px] text-muted">
                {t.default_xp}
                {t.unit ? ` + ${t.xp_per_unit}/${t.unit}` : ""} XP
              </span>
            </button>
          ))}
        </div>
      </Card>
      {edit && (
        <Card className="space-y-3 border-accent/50">
          <div className="font-semibold">{edit.id ? `แก้ไข ${edit.name}` : "ประเภทใหม่"}</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <SlugField value={edit.slug ?? ""} onChange={(slug) => setEdit({ ...edit, slug })} locked={!!edit.id} />
            <Field label="ชื่อ">
              <input className={inputClass} value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="ไอคอน">
              <input className={inputClass} value={edit.icon ?? ""} onChange={(e) => setEdit({ ...edit, icon: e.target.value })} />
            </Field>
            <Field label="XP พื้นฐาน">
              <input type="number" className={inputClass} value={edit.default_xp ?? 0} onChange={num("default_xp")} />
            </Field>
            <Field label="หน่วย (เช่น km, หน้า · ว่าง = ไม่มี)">
              <input className={inputClass} value={edit.unit ?? ""} onChange={(e) => setEdit({ ...edit, unit: e.target.value || null })} />
            </Field>
            <Field label="XP ต่อหน่วย">
              <input type="number" step="0.1" className={inputClass} value={edit.xp_per_unit ?? 0} onChange={num("xp_per_unit")} />
            </Field>
            <Field label="โบนัส PR">
              <input type="number" className={inputClass} value={edit.pr_bonus ?? 0} onChange={num("pr_bonus")} />
            </Field>
            <Field label="ลำดับ">
              <input type="number" className={inputClass} value={edit.sort_order ?? 0} onChange={num("sort_order")} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Toggle checked={!!edit.uses_places} onChange={(uses_places) => setEdit({ ...edit, uses_places })} label="📍 เลือกสถานที่ได้" />
            <Toggle checked={!!edit.repeatable} onChange={(repeatable) => setEdit({ ...edit, repeatable })} label="🔁 ทำซ้ำทุกวัน" />
            <Toggle checked={!!edit.archived} onChange={(archived) => setEdit({ ...edit, archived })} label="เก็บเข้ากรุ" />
          </div>
          {edit.uses_places && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="XP ที่ใหม่ (ต่อแห่ง)">
                <input type="number" className={inputClass} value={edit.first_visit_xp ?? 0} onChange={num("first_visit_xp")} />
              </Field>
              <Field label="XP ไปซ้ำ (ต่อแห่ง)">
                <input type="number" className={inputClass} value={edit.revisit_xp ?? 0} onChange={num("revisit_xp")} />
              </Field>
            </div>
          )}

          <div className="rounded-xl border border-line p-3">
            <div className="mb-2 text-xs text-muted">XP เข้าสายไหน (น้ำหนัก %)</div>
            {weights.map(([slug, w], i) => (
              <div key={i} className="mb-2 flex gap-2">
                <select
                  className={inputClass}
                  value={slug}
                  onChange={(e) => {
                    const next = [...weights];
                    next[i] = [e.target.value, w];
                    setEdit({ ...edit, default_tracks: Object.fromEntries(next) });
                  }}
                >
                  <option value="">— เลือก —</option>
                  {data.tracks.map((t) => (
                    <option key={t.id} value={t.slug}>
                      {trackLabel(t, s.trackById)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  className={`${inputClass} w-24`}
                  value={w}
                  onChange={(e) => {
                    const next = [...weights];
                    next[i] = [slug, Number(e.target.value)];
                    setEdit({ ...edit, default_tracks: Object.fromEntries(next) });
                  }}
                />
                <button className="px-2 text-muted" onClick={() => setEdit({ ...edit, default_tracks: Object.fromEntries(weights.filter((_, j) => j !== i)) })}>
                  ✕
                </button>
              </div>
            ))}
            <button className="text-xs text-accent" onClick={() => setEdit({ ...edit, default_tracks: { ...edit.default_tracks, "": 100 } })}>
              + เพิ่มสาย
            </button>
          </div>

          <div className="rounded-xl border border-line p-3">
            <div className="mb-2 text-xs text-muted">ช่องข้อมูลเพิ่มเติม (เก็บแบบยืดหยุ่น เพิ่มเมื่อไหร่ก็ได้)</div>
            {fields.map((f, i) => (
              <div key={i} className="mb-2 grid grid-cols-[1fr_1fr_7rem_auto] gap-2">
                <input
                  className={inputClass}
                  placeholder="key"
                  value={f.key}
                  onChange={(e) => setEdit({ ...edit, fields: fields.map((x, j) => (j === i ? { ...x, key: e.target.value.replace(/[^a-z0-9_]/gi, "_") } : x)) })}
                />
                <input className={inputClass} placeholder="ชื่อช่อง" value={f.label} onChange={(e) => setEdit({ ...edit, fields: fields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                <select className={inputClass} value={f.type} onChange={(e) => setEdit({ ...edit, fields: fields.map((x, j) => (j === i ? { ...x, type: e.target.value as FieldType } : x)) })}>
                  {["text", "textarea", "number", "url", "date"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <button className="px-2 text-muted" onClick={() => setEdit({ ...edit, fields: fields.filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </div>
            ))}
            <button className="text-xs text-accent" onClick={() => setEdit({ ...edit, fields: [...fields, { key: "", label: "", type: "text" } as FieldDef] })}>
              + เพิ่มช่อง
            </button>
          </div>

          <div className="flex gap-2">
            <Button
              variant="gold"
              disabled={!valid}
              onClick={() =>
                void s
                  .upsert("activity_types", {
                    ...edit,
                    default_tracks: Object.fromEntries(weights.filter(([k, w]) => k && w > 0)),
                    fields: fields.filter((f) => f.key && f.label),
                  })
                  .then((ok) => ok && setEdit(null))
              }
            >
              บันทึก
            </Button>
            <Button variant="ghost" onClick={() => setEdit(null)}>
              ยกเลิก
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

const RULE_TEMPLATES: { label: string; rule: Rule }[] = [
  { label: "นับจำนวนรายการ", rule: { kind: "count", types: ["book"], min: 10 } },
  { label: "ผลรวมจำนวน", rule: { kind: "sum", types: ["run"], min: 100 } },
  { label: "ทำติดกัน", rule: { kind: "streak", types: ["gym"], period: "week", min: 4 } },
  { label: "สถานที่", rule: { kind: "places", place_kind: "province", region: "north" } },
  { label: "Level รวม", rule: { kind: "level", min: 10 } },
  { label: "Level สาย", rule: { kind: "track_level", track: "health", min: 5 } },
  { label: "ทุกสายถึง", rule: { kind: "all_tracks_level", min: 5 } },
  { label: "จำนวน PR", rule: { kind: "pr", min: 5 } },
  { label: "ได้รับรอง", rule: { kind: "endorsed", min: 10 } },
];

const blankAch = (): Partial<Achievement> => ({ slug: "", name: "", icon: "🏅", description: "", rule: RULE_TEMPLATES[0].rule, hidden: false, sort_order: 100, archived: false });

export function AchievementManager() {
  const s = useStore();
  const data = s.data!;
  const h = s.history!;
  const [edit, setEdit] = useState<Partial<Achievement> | null>(null);
  const [ruleText, setRuleText] = useState("");
  const parsed = useMemo(() => {
    try {
      const r = JSON.parse(ruleText) as Rule;
      if (!r || typeof r !== "object" || !("kind" in r)) return { error: "ต้องมี kind" };
      return { rule: r };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [ruleText]);
  const open = (a: Partial<Achievement>) => {
    setEdit(a);
    setRuleText(JSON.stringify(a.rule, null, 2));
  };
  const valid = edit && edit.name?.trim() && edit.slug && SLUG_RE.test(edit.slug) && parsed.rule && (edit.id || !data.achievements.some((a) => a.slug === edit.slug));
  const unlocked = new Set(h.unlocks.map((u) => u.achievementId));

  return (
    <div className="space-y-3">
      <Card>
        <SectionTitle right={<Button onClick={() => open(blankAch())}>+ เพิ่ม Badge</Button>}>Badge</SectionTitle>
        <div className="grid gap-1 sm:grid-cols-2">
          {data.achievements.map((a) => (
            <button key={a.id} onClick={() => open(a)} className={`flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-panel ${a.archived ? "opacity-50" : ""}`}>
              <span>{a.icon}</span>
              <span className="flex-1">{a.name}</span>
              {unlocked.has(a.id) && <span className="text-[10px] text-gold">ได้แล้ว</span>}
              {a.hidden && <span className="text-[10px] text-muted">ลับ</span>}
            </button>
          ))}
        </div>
      </Card>
      {edit && (
        <Card className="space-y-3 border-accent/50">
          <div className="grid gap-3 sm:grid-cols-3">
            <SlugField value={edit.slug ?? ""} onChange={(slug) => setEdit({ ...edit, slug })} locked={!!edit.id} />
            <Field label="ชื่อ">
              <input className={inputClass} value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="ไอคอน">
              <input className={inputClass} value={edit.icon ?? ""} onChange={(e) => setEdit({ ...edit, icon: e.target.value })} />
            </Field>
          </div>
          <Field label="คำอธิบาย">
            <input className={inputClass} value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {RULE_TEMPLATES.map((t) => (
              <button key={t.label} className="rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:text-ink" onClick={() => setRuleText(JSON.stringify(t.rule, null, 2))}>
                {t.label}
              </button>
            ))}
          </div>
          <Field label="เงื่อนไข (JSON) · types/tracks ใช้ slug" hint={parsed.error ?? (parsed.rule && isUnlocked(parsed.rule, h.acc, h.ctx, edit.id ?? "") ? "✅ ตอนนี้ผ่านเงื่อนไขแล้ว" : "ยังไม่ผ่านเงื่อนไข")}>
            <textarea className={`${inputClass} font-mono text-xs`} rows={6} value={ruleText} onChange={(e) => setRuleText(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Toggle checked={!!edit.hidden} onChange={(hidden) => setEdit({ ...edit, hidden })} label="Badge ลับ" />
            <Toggle checked={!!edit.archived} onChange={(archived) => setEdit({ ...edit, archived })} label="เก็บเข้ากรุ" />
          </div>
          <div className="flex gap-2">
            <Button variant="gold" disabled={!valid} onClick={() => void s.upsert("achievements", { ...edit, rule: parsed.rule }).then((ok) => ok && setEdit(null))}>
              บันทึก
            </Button>
            <Button variant="ghost" onClick={() => setEdit(null)}>
              ยกเลิก
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

export function CurveManager() {
  const s = useStore();
  const h = s.history!;
  const data = s.data!;
  const [base, setBase] = useState(h.curve.base);
  const [growth, setGrowth] = useState(h.curve.growth);
  const [from, setFrom] = useState(today());
  const [note, setNote] = useState("");
  const xp = h.steps.at(-1)?.after.overall ?? 0;
  const before = levelFromXp(xp, h.curve);
  const after = levelFromXp(xp, { base, growth });

  return (
    <div className="space-y-3">
      <Card>
        <SectionTitle>ประวัติกติกา Level (เพิ่มได้อย่างเดียว ไม่มีการแก้ของเก่า)</SectionTitle>
        <ul className="space-y-1 text-sm">
          {data.curves.map((c) => (
            <li key={c.id} className="flex gap-2">
              <span className="text-muted">{c.effective_from === "1900-01-01" ? "เริ่มต้น" : fmtDate(c.effective_from)}</span>
              <span>
                base {c.base} · {c.growth}
              </span>
              {c.note && <span className="text-muted">· {c.note}</span>}
            </li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-3">
        <div className="font-semibold">ตั้งกติกาใหม่</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="base XP">
            <input type="number" className={inputClass} value={base} onChange={(e) => setBase(Math.max(1, Number(e.target.value)))} />
          </Field>
          <Field label="รูปแบบ">
            <select className={inputClass} value={growth} onChange={(e) => setGrowth(e.target.value as "triangular" | "linear")}>
              <option value="triangular">triangular (ยิ่งสูงยิ่งยาก)</option>
              <option value="linear">linear (เท่ากันทุก Level)</option>
            </select>
          </Field>
          <Field label="มีผลตั้งแต่">
            <input type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
        </div>
        <Field label="เหตุผล">
          <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className="text-sm">
          ตัวอย่าง: Level รวมตอนนี้ <b className="pixel text-xs">{before}</b> → ด้วยกติกาใหม่ <b className="pixel text-xs text-gold">{after}</b>
        </p>
        <Button variant="gold" onClick={() => void s.addCurve({ base, growth, effective_from: from, note })}>
          เพิ่มกติกาใหม่
        </Button>
      </Card>
    </div>
  );
}

export function Trash() {
  const s = useStore();
  const deleted = s.data!.entries.filter((e) => e.deleted_at);
  return (
    <Card>
      <SectionTitle>🗑️ รายการที่ลบแล้ว ({deleted.length})</SectionTitle>
      <div className="space-y-1">
        {deleted.map((e) => (
          <div key={e.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm">
            <span>{s.typeById.get(e.type_id)?.icon}</span>
            <span className="flex-1">{e.title}</span>
            <span className="text-[11px] text-muted">{fmtDate(e.date)}</span>
            <Button className="min-h-8 px-2 text-xs" onClick={() => void s.setDeleted(e.id, false)}>
              ♻️ กู้คืน
            </Button>
          </div>
        ))}
        {!deleted.length && <p className="text-sm text-muted">ว่าง</p>}
      </div>
    </Card>
  );
}
