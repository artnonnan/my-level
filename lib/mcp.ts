import type { Data } from "./data";
import { ancestorsOf, childrenOf, daysBetween, progress, topTracks } from "./leveling";
import { OVERALL, band, buildHistory, ruleProgress, scopeLevel, streakNow, type History } from "./trace";
import type { ActivityType, Entry, FieldDef, Place } from "./types";
import { splitXp, suggestXp, weightsToTrackIds } from "./xp";

export type SaveFn = (entry: Partial<Entry> & { type_id: string; title: string; date: string }, xp: Record<string, number>, places: string[]) => Promise<string>;

export type NewActivityType = Omit<ActivityType, "id" | "archived">;
export type AddTypeFn = (type: NewActivityType) => Promise<string>;

export type ToolCtx = {
  load: () => Promise<Data>;
  save: SaveFn;
  addType: AddTypeFn;
  today: () => string;
  siteUrl?: string;
};

type JsonSchema = Record<string, unknown>;

export type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  annotations?: Record<string, boolean>;
  run: (args: Record<string, unknown>, ctx: ToolCtx) => Promise<unknown>;
};

function history(d: Data): History {
  return buildHistory({ ledger: d.ledger, tracks: d.tracks, types: d.types, places: d.places, achievements: d.achievements, curves: d.curves });
}

function finalLevels(h: History) {
  return h.steps.at(-1)?.levelAfter ?? { overall: 1, tracks: Object.fromEntries(h.ctx.tracks.map((t) => [t.id, 1])) };
}

function finalXp(h: History) {
  return h.steps.at(-1)?.after ?? { overall: 0, tracks: {} as Record<string, number> };
}

function resolveScope(d: Data, scope: unknown): string {
  if (!scope || scope === OVERALL) return OVERALL;
  const s = String(scope).toLowerCase();
  const t = d.tracks.find((x) => x.slug === s || x.name.toLowerCase() === s || x.id === s);
  if (!t) throw new Error(`ไม่พบสาย "${scope}" · สายที่มี: ${d.tracks.map((x) => x.slug).join(", ")}`);
  return t.id;
}

function scopeName(d: Data, scope: string): string {
  return scope === OVERALL ? "Level รวม" : (d.tracks.find((t) => t.id === scope)?.name ?? scope);
}

export function resolvePlaces(places: Place[], inputs: string[]): { codes: string[]; unknown: string[] } {
  const codes: string[] = [];
  const unknown: string[] = [];
  for (const raw of inputs) {
    const q = raw.trim();
    const lower = q.toLowerCase().replace(/^จังหวัด/, "").replace(/ province$/, "");
    const hit =
      places.find((p) => p.code.toLowerCase() === lower) ??
      places.find((p) => p.name_th === q || p.name_th === lower || p.name_en.toLowerCase() === lower) ??
      places.find((p) => p.kind === "province" && (p.name_th.includes(lower) || p.name_en.toLowerCase().includes(lower))) ??
      places.find((p) => p.name_th.includes(lower) || p.name_en.toLowerCase().includes(lower));
    if (hit) {
      if (!codes.includes(hit.code)) codes.push(hit.code);
    } else unknown.push(q);
  }
  return { codes, unknown };
}

export function nudges(d: Data, h: History, todayDate: string): string[] {
  const out: string[] = [];
  for (const t of d.types.filter((x) => x.repeatable && !x.archived)) {
    const dates = h.steps.filter((s) => s.typeId === t.id).map((s) => s.date);
    if (!dates.length) continue;
    const last = dates.at(-1)!;
    const { current, best } = streakNow(dates, "day", todayDate);
    const gap = daysBetween(last, todayDate);
    if (current >= 2 && gap === 1) out.push(`🔥 ${t.icon} ${t.name} ติดกัน ${current} วันแล้ว ยังไม่ได้บันทึกของวันนี้ บันทึกวันนี้เพื่อไม่ให้ streak ขาด (สถิติสูงสุด ${best} วัน)`);
  }
  for (const a of d.achievements.filter((x) => !x.archived && !x.hidden)) {
    if (h.unlocks.some((u) => u.achievementId === a.id)) continue;
    const p = ruleProgress(a.rule, h.acc, h.ctx, a.id);
    if (p.target > 1 && p.value / p.target >= 0.8) out.push(`🏅 ใกล้ได้ badge "${a.icon} ${a.name}" แล้ว (${Math.floor(p.value)}/${p.target}) · ${a.description}`);
  }
  const pr = progress(finalXp(h).overall, h.curve);
  if (pr.needed - pr.into <= Math.max(20, pr.needed * 0.15)) out.push(`⭐ อีก ${Math.ceil(pr.needed - pr.into)} XP จะถึง Level รวม ${pr.level + 1}`);
  for (const t of topTracks(d.tracks)) {
    const tp = progress(finalXp(h).tracks[t.id] ?? 0, h.curve);
    if (tp.xp > 0 && tp.needed - tp.into <= Math.max(10, tp.needed * 0.1)) out.push(`${t.icon} ${t.name} อีก ${Math.ceil(tp.needed - tp.into)} XP จะถึง Lv.${tp.level + 1}`);
  }
  const last = h.steps.at(-1)?.date;
  if (last && daysBetween(last, todayDate) >= 7) out.push(`💤 ไม่ได้บันทึกอะไรมา ${daysBetween(last, todayDate)} วันแล้ว`);
  return out;
}

const statusTool: Tool = {
  name: "get_status",
  title: "ดู Level ปัจจุบัน",
  description:
    "Read the owner's life-RPG character sheet: overall Level, XP, Level of every life track (knowledge, job, relationship, health, creative, explorer and any added later), current streaks, recent entries, badges close to unlocking, and 'nudges' worth messaging the owner about (for example a streak that breaks unless something is logged today). Call this during periodic check-ins.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
  run: async (_args, ctx) => {
    const d = await ctx.load();
    const h = history(d);
    const lv = finalLevels(h);
    const xp = finalXp(h);
    const pr = progress(xp.overall, h.curve);
    const track = (id: string) => {
      const t = d.tracks.find((x) => x.id === id)!;
      const p = progress(xp.tracks[id] ?? 0, h.curve);
      return { slug: t.slug, name: t.name, icon: t.icon, level: lv.tracks[id] ?? 1, xp: p.xp, xp_to_next: p.needed - p.into };
    };
    const streaks = d.types
      .filter((t) => t.repeatable && !t.archived)
      .map((t) => {
        const dates = h.steps.filter((s) => s.typeId === t.id).map((s) => s.date);
        return { type: t.slug, name: t.name, last: dates.at(-1) ?? null, ...streakNow(dates, "day", ctx.today()) };
      })
      .filter((s) => s.last);
    return {
      name: d.settings.display_name,
      overall: { level: lv.overall, xp: xp.overall, xp_to_next: pr.needed - pr.into },
      tracks: topTracks(d.tracks).map((t) => ({ ...track(t.id), sub_tracks: childrenOf(d.tracks, t.id).map((c) => track(c.id)) })),
      streaks,
      recent: h.steps
        .slice(-5)
        .reverse()
        .map((s) => ({ date: s.date, title: d.entries.find((e) => e.id === s.entryId)?.title ?? "(private)", type: d.types.find((t) => t.id === s.typeId)?.slug, xp: s.total })),
      badges_unlocked: h.unlocks.length,
      provinces_visited: d.places.filter((p) => p.kind === "province" && h.acc.places.has(p.code)).length,
      nudges: nudges(d, h, ctx.today()),
      url: ctx.siteUrl,
    };
  },
};

const typesTool: Tool = {
  name: "list_activity_types",
  title: "ประเภทกิจกรรม",
  description: "List the activity types that can be logged (slug, name, unit, how XP is worked out, and which tracks get the XP). Use the slug with log_activity.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
  run: async (_args, ctx) => {
    const d = await ctx.load();
    const slugOf = (id: string) => d.tracks.find((t) => t.id === id)?.slug;
    return d.types
      .filter((t) => !t.archived)
      .map((t) => ({
        slug: t.slug,
        name: t.name,
        icon: t.icon,
        repeatable: t.repeatable,
        unit: t.unit,
        xp: { base: t.default_xp, per_unit: t.xp_per_unit, pr_bonus: t.pr_bonus, first_visit: t.uses_places ? t.first_visit_xp : undefined, revisit: t.uses_places ? t.revisit_xp : undefined },
        tracks: Object.fromEntries(Object.entries(weightsToTrackIds(t, d.tracks)).map(([id, w]) => [slugOf(id), w])),
        uses_places: t.uses_places,
        extra_fields: t.fields.map((f) => f.key),
      }));
  },
};

const logTool: Tool = {
  name: "log_activity",
  title: "บันทึกกิจกรรม",
  description:
    "Log something the owner did (finished a book, ran 5 km, drove their partner to work, a trip, a project…). XP is worked out from the activity type the same way the website does, saved with a full change history, and the reply says which Levels went up and which badges unlocked. Confirm with the owner before logging anything they did not clearly say they did.",
  inputSchema: {
    type: "object",
    properties: {
      type: { type: "string", description: "Activity type slug from list_activity_types, e.g. book, run, drive-partner, trip" },
      title: { type: "string", description: "Short title, e.g. the book name or 'ส่งแฟนไปทำงาน'" },
      date: { type: "string", description: "YYYY-MM-DD, defaults to today" },
      amount: { type: "number", description: "Amount in the type's unit (km, pages, minutes…)" },
      note: { type: "string" },
      places: { type: "array", items: { type: "string" }, description: "Thai provinces or countries by Thai/English name or code (TH-50, JP)" },
      pr: { type: "boolean", description: "Personal record" },
      endorsed: { type: "boolean", description: "Partner or the person involved confirmed it" },
      private: { type: "boolean", description: "Mark as private. The site is owner-only now, so this only tags the entry (XP still counts)" },
      details: { type: "object", additionalProperties: { type: "string" }, description: "Extra fields of the type, e.g. {author: '...'}" },
    },
    required: ["type", "title"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  run: async (args, ctx) => {
    const d = await ctx.load();
    const key = String(args.type ?? "").toLowerCase();
    const type = d.types.find((t) => !t.archived && (t.slug === key || t.name.toLowerCase() === key));
    if (!type) throw new Error(`ไม่พบประเภท "${args.type}" · ใช้ list_activity_types ดูรายการ`);
    const title = String(args.title ?? "").trim();
    if (!title) throw new Error("ต้องมี title");
    const date = args.date ? String(args.date).slice(0, 10) : ctx.today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("date ต้องเป็น YYYY-MM-DD");
    const amount = args.amount == null ? null : Number(args.amount);
    const { codes, unknown } = resolvePlaces(d.places, Array.isArray(args.places) ? args.places.map(String) : []);
    if (unknown.length) throw new Error(`ไม่รู้จักสถานที่: ${unknown.join(", ")}`);

    const before = history(d);
    const visitedBefore = new Set<string>();
    for (const s of before.steps) if (s.date <= date) for (const c of s.places) visitedBefore.add(c);
    const { total, breakdown } = suggestXp(type, { amount, pr: !!args.pr, endorsed: !!args.endorsed, places: type.uses_places ? codes : [], visitedBefore });
    const xp = splitXp(total, weightsToTrackIds(type, d.tracks));

    const id = await ctx.save(
      {
        type_id: type.id,
        title,
        date,
        note: String(args.note ?? ""),
        amount,
        details: (args.details as Record<string, string>) ?? {},
        pr: !!args.pr,
        endorsed: !!args.endorsed,
        private: !!args.private,
      },
      xp,
      type.uses_places ? codes : [],
    );

    const after = history(await ctx.load());
    const step = after.steps.find((s) => s.entryId === id);
    const lb = finalLevels(before);
    const la = finalLevels(after);
    const levelUps: string[] = [];
    if (la.overall > lb.overall) levelUps.push(`⭐ Level รวม ${lb.overall} → ${la.overall}`);
    for (const t of d.tracks) if ((la.tracks[t.id] ?? 1) > (lb.tracks[t.id] ?? 1)) levelUps.push(`${t.icon} ${t.name} ${lb.tracks[t.id] ?? 1} → ${la.tracks[t.id]}`);
    const had = new Set(before.unlocks.map((u) => u.achievementId));
    const badges = after.unlocks.filter((u) => !had.has(u.achievementId)).map((u) => d.achievements.find((a) => a.id === u.achievementId)).map((a) => `${a?.icon} ${a?.name}`);
    return {
      saved: true,
      entry_id: id,
      xp_gained: total,
      xp_breakdown: breakdown,
      xp_by_track: Object.fromEntries(Object.entries(xp).map(([tid, v]) => [d.tracks.find((t) => t.id === tid)?.slug, v])),
      new_places: step?.newPlaces.map((c) => d.places.find((p) => p.code === c)?.name_th ?? c) ?? [],
      level_ups: levelUps,
      badges_unlocked: badges,
      overall_level: la.overall,
    };
  },
};

const explainTool: Tool = {
  name: "explain_level",
  title: "ทำไมถึง Level นี้",
  description:
    "Trace how the owner reached a Level: when it was reached, which entry crossed it, how many days it took, every entry that filled that Level band and the badges unlocked in it. scope is 'overall' or a track slug; level defaults to the current one.",
  inputSchema: {
    type: "object",
    properties: {
      scope: { type: "string", description: "overall (default) or a track slug such as knowledge, health, partner" },
      level: { type: "integer", minimum: 1 },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
  run: async (args, ctx) => {
    const d = await ctx.load();
    const h = history(d);
    const scope = resolveScope(d, args.scope);
    const current = scopeLevel(finalLevels(h), scope);
    const level = Math.min(current, Math.max(1, Number(args.level ?? current)));
    const b = band(h, scope, level);
    const title = (id: string) => d.entries.find((e) => e.id === id)?.title ?? "(private)";
    const from = b.reached?.stepIndex ?? 0;
    const to = b.left?.stepIndex ?? Number.MAX_SAFE_INTEGER;
    return {
      scope: scopeName(d, scope),
      level,
      current_level: current,
      reached_on: b.reached?.date ?? h.steps[0]?.date ?? null,
      reached_by: b.reached ? title(b.reached.entryId) : null,
      left_on: b.left?.date ?? null,
      left_by: b.left ? title(b.left.entryId) : null,
      days_in_level: b.days,
      band_xp: { from: b.lo, to: b.hi },
      contributions: b.contributions.map((c) => ({ date: h.steps[c.stepIndex].date, title: title(c.entryId), xp: c.xp })),
      badges_in_band: h.unlocks.filter((u) => u.stepIndex >= from && u.stepIndex < to).map((u) => d.achievements.find((a) => a.id === u.achievementId)?.name),
      journey_url: ctx.siteUrl ? `${ctx.siteUrl}/journey` : undefined,
    };
  },
};

const searchTool: Tool = {
  name: "search_entries",
  title: "ค้นหารายการ",
  description: "Search logged entries by text, activity type, track and date range. Newest first.",
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string" },
      type: { type: "string", description: "activity type slug" },
      track: { type: "string", description: "track slug, includes its sub-tracks" },
      from: { type: "string", description: "YYYY-MM-DD" },
      to: { type: "string", description: "YYYY-MM-DD" },
      limit: { type: "integer", minimum: 1, maximum: 100 },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
  run: async (args, ctx) => {
    const d = await ctx.load();
    const h = history(d);
    const q = String(args.query ?? "").toLowerCase();
    const typeId = args.type ? d.types.find((t) => t.slug === args.type)?.id : undefined;
    const trackId = args.track ? resolveScope(d, args.track) : undefined;
    const limit = Math.min(100, Number(args.limit ?? 20));
    return h.steps
      .filter((s) => !typeId || s.typeId === typeId)
      .filter((s) => !trackId || Object.keys(s.gained).some((id) => id === trackId || ancestorsOf(d.tracks, id).includes(trackId)))
      .filter((s) => (!args.from || s.date >= String(args.from)) && (!args.to || s.date <= String(args.to)))
      .map((s) => ({ s, e: d.entries.find((e) => e.id === s.entryId) }))
      .filter(({ e }) => !q || (e && (e.title.toLowerCase().includes(q) || e.note.toLowerCase().includes(q))))
      .reverse()
      .slice(0, limit)
      .map(({ s, e }) => ({
        date: s.date,
        type: d.types.find((t) => t.id === s.typeId)?.slug,
        title: e?.title ?? "(private)",
        amount: e?.amount ?? null,
        xp: s.total,
        places: s.places.map((c) => d.places.find((p) => p.code === c)?.name_th ?? c),
        note: e?.note || undefined,
      }));
  },
};

const placesTool: Tool = {
  name: "find_places",
  title: "ค้นหาสถานที่",
  description: "Find Thai provinces or countries by name and show whether the owner has been there and how many times.",
  inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false },
  annotations: { readOnlyHint: true },
  run: async (args, ctx) => {
    const d = await ctx.load();
    const h = history(d);
    const q = String(args.query ?? "").toLowerCase();
    return d.places
      .filter((p) => p.code.toLowerCase() === q || p.name_th.includes(q) || p.name_en.toLowerCase().includes(q))
      .slice(0, 20)
      .map((p) => ({ code: p.code, kind: p.kind, name_th: p.name_th, name_en: p.name_en, visits: h.acc.places.get(p.code) ?? 0 }));
  },
};

const FIELD_TYPES = ["text", "textarea", "number", "url", "date"];

const addTypeTool: Tool = {
  name: "add_activity_type",
  title: "เพิ่มประเภทกิจกรรม",
  description:
    "Add a new activity type that the owner can log (for example a podcast or a reading session). Create only: it never changes or removes an existing type, and past entries keep their XP. XP per entry = base + amount × per_unit. tracks maps track slugs to weights, e.g. {knowledge: 100}. Only add a type the owner asked for.",
  inputSchema: {
    type: "object",
    properties: {
      slug: { type: "string", description: "Lowercase a-z, 0-9 and -, e.g. podcast" },
      name: { type: "string", description: "Display name, e.g. ฟัง podcast" },
      icon: { type: "string", description: "One emoji" },
      unit: { type: "string", description: "Unit of amount, e.g. นาที, หน้า, km. Omit for none" },
      base_xp: { type: "integer", minimum: 0, maximum: 1000 },
      per_unit: { type: "number", minimum: 0, maximum: 1000 },
      pr_bonus: { type: "integer", minimum: 0, maximum: 1000 },
      tracks: { type: "object", additionalProperties: { type: "number" }, description: "Track slug → weight, e.g. {knowledge: 100}" },
      repeatable: { type: "boolean", description: "A habit logged often (counts toward daily streaks)" },
      fields: {
        type: "array",
        items: { type: "object", properties: { key: { type: "string" }, label: { type: "string" }, type: { type: "string", enum: FIELD_TYPES } }, required: ["key", "label"] },
        description: "Extra fields stored in details",
      },
      sort_order: { type: "integer" },
    },
    required: ["slug", "name", "tracks"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  run: async (args, ctx) => {
    const d = await ctx.load();
    const slug = String(args.slug ?? "").trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("slug ใช้ได้แค่ a-z 0-9 และ -");
    if (d.types.some((t) => t.slug === slug)) throw new Error(`มีประเภท "${slug}" อยู่แล้ว · เครื่องมือนี้เพิ่มได้อย่างเดียว แก้ของเดิมที่หน้า ⚙️ จัดการ`);
    const name = String(args.name ?? "").trim();
    if (!name) throw new Error("ต้องมี name");
    const num = (v: unknown, label: string) => {
      const n = v == null ? 0 : Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 1000) throw new Error(`${label} ต้องอยู่ระหว่าง 0-1000`);
      return n;
    };
    const tracks: Record<string, number> = {};
    for (const [k, v] of Object.entries((args.tracks as Record<string, unknown>) ?? {})) {
      const t = d.tracks.find((x) => x.slug === k.toLowerCase() && !x.archived);
      if (!t) throw new Error(`ไม่พบสาย "${k}" · สายที่มี: ${d.tracks.map((x) => x.slug).join(", ")}`);
      const w = num(v, "น้ำหนักสาย");
      if (w > 0) tracks[t.slug] = w;
    }
    if (!Object.keys(tracks).length) throw new Error("ต้องระบุอย่างน้อยหนึ่งสาย เช่น {knowledge: 100}");
    const fields: FieldDef[] = (Array.isArray(args.fields) ? (args.fields as Record<string, unknown>[]) : []).map((f) => {
      const key = String(f.key ?? "").trim();
      const label = String(f.label ?? "").trim();
      const type = String(f.type ?? "text");
      if (!/^[a-z0-9_]+$/i.test(key) || !label || !FIELD_TYPES.includes(type)) throw new Error(`ช่องข้อมูลไม่ถูกต้อง: ${JSON.stringify(f)}`);
      return { key, label, type: type as FieldDef["type"] };
    });
    const unit = args.unit == null || String(args.unit).trim() === "" ? null : String(args.unit).trim();
    const row: NewActivityType = {
      slug,
      name,
      icon: String(args.icon ?? "").trim() || "✨",
      default_xp: Math.round(num(args.base_xp, "base_xp")),
      unit,
      xp_per_unit: unit ? num(args.per_unit, "per_unit") : 0,
      pr_bonus: Math.round(num(args.pr_bonus, "pr_bonus")),
      uses_places: false,
      first_visit_xp: 0,
      revisit_xp: 0,
      fields,
      default_tracks: tracks,
      repeatable: !!args.repeatable,
      sort_order: args.sort_order == null ? Math.max(0, ...d.types.map((t) => t.sort_order)) + 1 : Math.round(Number(args.sort_order)),
    };
    const id = await ctx.addType(row);
    return { added: true, id, slug, name: row.name, icon: row.icon, unit, xp: { base: row.default_xp, per_unit: row.xp_per_unit }, tracks, repeatable: row.repeatable };
  },
};

export const TOOLS: Tool[] = [statusTool, typesTool, logTool, explainTool, searchTool, placesTool, addTypeTool];

export const SERVER_INSTRUCTIONS =
  "My Level is the owner's personal life-RPG. Everything they learn or do earns XP in life tracks and raises Levels. " +
  "During check-ins call get_status and tell the owner about its nudges (streaks about to break, badges or Levels almost reached). " +
  "When the owner says they did something (finished a book, exercised, drove their partner to work, travelled), offer to log it with log_activity and celebrate any level_ups or badges_unlocked in the reply. " +
  "Use explain_level when they ask how they got to a Level.";

export type RpcMessage = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };
export type RpcResponse = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

export async function handleRpc(msg: RpcMessage, ctx: ToolCtx): Promise<RpcResponse | null> {
  const id = msg.id ?? null;
  const isNotification = msg.id === undefined;
  try {
    switch (msg.method) {
      case "initialize":
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "2025-06-18",
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: "my-level", title: "My Level", version: "0.1.0" },
            instructions: SERVER_INSTRUCTIONS,
          },
        };
      case "ping":
        return { jsonrpc: "2.0", id, result: {} };
      case "tools/list":
        return {
          jsonrpc: "2.0",
          id,
          result: { tools: TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations })) },
        };
      case "tools/call": {
        const name = String(msg.params?.name ?? "");
        const tool = TOOLS.find((t) => t.name === name);
        if (!tool) return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${name}` } };
        try {
          const out = await tool.run((msg.params?.arguments as Record<string, unknown>) ?? {}, ctx);
          const structured = Array.isArray(out) ? { items: out } : out;
          return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: structured } };
        } catch (e) {
          return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true } };
        }
      }
      default:
        if (isNotification) return null;
        return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
    }
  } catch (e) {
    if (isNotification) return null;
    return { jsonrpc: "2.0", id, error: { code: -32603, message: e instanceof Error ? e.message : String(e) } };
  }
}
