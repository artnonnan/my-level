import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asRole, loadData, migrate, setPin, supabaseLikeDb } from "./pg";
import { handleRpc, resolvePlaces, type ToolCtx } from "@/lib/mcp";

let db: PGlite;
let ctx: ToolCtx;
let day = "2026-12-01";

async function call(name: string, args: Record<string, unknown> = {}) {
  const res = await handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, ctx);
  const result = res!.result as { content: { text: string }[]; isError?: boolean; structuredContent?: unknown };
  if (result.isError) throw new Error(result.content[0].text);
  return JSON.parse(result.content[0].text);
}

beforeAll(async () => {
  db = await supabaseLikeDb();
  await migrate(db);
  await setPin(db, "135790");
  const token = await asRole(db, "anon", null, async () => (await db.query<{ r: { token: string } }>("select login_edit('135790', 'claude-duet') as r")).rows[0].r.token);
  ctx = {
    load: () => loadData(db),
    save: (entry, xp, places) =>
      asRole(db, "anon", token, async () => (await db.query<{ id: string }>("select save_entry($1::jsonb, $2::jsonb, $3::text[]) as id", [JSON.stringify(entry), JSON.stringify(xp), places])).rows[0].id),
    addType: (type) =>
      asRole(db, "anon", token, async () => (await db.query<{ id: string }>("insert into activity_types (slug, name, icon, default_xp, unit, xp_per_unit, pr_bonus, uses_places, first_visit_xp, revisit_xp, fields, default_tracks, repeatable, sort_order) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13, $14) returning id", [type.slug, type.name, type.icon, type.default_xp, type.unit, type.xp_per_unit, type.pr_bonus, type.uses_places, type.first_visit_xp, type.revisit_xp, JSON.stringify(type.fields), JSON.stringify(type.default_tracks), type.repeatable, type.sort_order])).rows[0].id),
    today: () => day,
    siteUrl: "https://example.test",
  };
}, 60_000);

describe("MCP protocol", () => {
  it("initializes, lists tools and ignores notifications", async () => {
    const init = await handleRpc({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "duet", version: "1" } } }, ctx);
    expect(init?.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "my-level" } });
    expect(await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, ctx)).toBeNull();
    const list = await handleRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }, ctx);
    const names = (list?.result as { tools: { name: string }[] }).tools.map((t) => t.name);
    expect(names).toEqual(["get_status", "list_activity_types", "log_activity", "explain_level", "search_entries", "find_places", "add_activity_type"]);
    expect((await handleRpc({ jsonrpc: "2.0", id: 3, method: "nope" }, ctx))?.error?.code).toBe(-32601);
  });

  it("reports tool errors as isError results", async () => {
    const res = await handleRpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "log_activity", arguments: { type: "unknown", title: "x" } } }, ctx);
    expect((res?.result as { isError: boolean }).isError).toBe(true);
  });
});

describe("tools", () => {
  it("logs activities with the same XP rules as the website and reports level-ups", async () => {
    const r = await call("log_activity", { type: "book", title: "Atomic Habits", amount: 320, date: "2026-11-20" });
    expect(r.xp_gained).toBe(82);
    expect(r.xp_by_track).toEqual({ knowledge: 82 });
    expect(r.level_ups).toContain("⭐ Level รวม 1 → 2");
    expect(r.badges_unlocked).toContain("🌱 ก้าวแรก");
  });

  it("resolves places by Thai name and gives first-visit XP once", async () => {
    const first = await call("log_activity", { type: "trip", title: "เที่ยวเหนือ", places: ["เชียงใหม่", "Chiang Rai"], date: "2026-11-22" });
    expect(first.xp_gained).toBe(20 + 60 * 2);
    expect(first.new_places).toEqual(["เชียงใหม่", "เชียงราย"]);
    const again = await call("log_activity", { type: "trip", title: "กลับเชียงใหม่", places: ["TH-50"], date: "2026-11-25" });
    expect(again.xp_gained).toBe(30);
    expect(again.new_places).toEqual([]);
    expect(resolvePlaces((await ctx.load()).places, ["จังหวัดภูเก็ต", "ญี่ปุ่น", "atlantis"])).toEqual({ codes: ["TH-83", "JP"], unknown: ["atlantis"] });
  });

  it("nudges about a daily streak that breaks unless something is logged today", async () => {
    for (const d of ["2026-11-28", "2026-11-29", "2026-11-30"]) await call("log_activity", { type: "drive-partner", title: "ส่งแฟนไปทำงาน", date: d, private: true });
    day = "2026-12-01";
    const s = await call("get_status");
    expect(s.streaks.find((x: { type: string }) => x.type === "drive-partner")).toMatchObject({ current: 3, best: 3 });
    expect(s.nudges.some((n: string) => n.includes("ส่งแฟนไปทำงาน") && n.includes("3 วัน"))).toBe(true);
    expect(s.tracks.map((t: { slug: string }) => t.slug)).toEqual(["knowledge", "job", "relationship", "health", "creative", "explorer"]);
    const rel = s.tracks.find((t: { slug: string }) => t.slug === "relationship");
    expect(rel.sub_tracks.find((t: { slug: string }) => t.slug === "partner").xp).toBe(15);
  });

  it("explains how a Level was reached", async () => {
    const e = await call("explain_level", { scope: "overall", level: 2 });
    expect(e.reached_by).toBe("Atomic Habits");
    expect(e.contributions.reduce((s: number, c: { xp: number }) => s + c.xp, 0)).toBe(e.band_xp.to - e.band_xp.from);
    const k = await call("explain_level", { scope: "knowledge" });
    expect(k.contributions[0].title).toBe("Atomic Habits");
  });

  it("picks up a track added later without any code change", async () => {
    await db.query("insert into tracks (slug, name, icon, sort_order) values ('finance', 'การเงิน', '💰', 7)");
    await db.query("insert into activity_types (slug, name, default_xp, default_tracks) values ('invest', 'ลงทุน', 30, '{\"finance\":100}')");
    const types = await call("list_activity_types");
    expect(types.find((t: { slug: string }) => t.slug === "invest").tracks).toEqual({ finance: 100 });
    const r = await call("log_activity", { type: "invest", title: "DCA" });
    expect(r.xp_by_track).toEqual({ finance: 30 });
    const s = await call("get_status");
    expect(s.tracks.find((t: { slug: string }) => t.slug === "finance")).toMatchObject({ xp: 30 });
  });

  it("adds a new activity type without touching existing ones", async () => {
    const before = (await ctx.load()).types.find((t) => t.slug === "book");
    const r = await call("add_activity_type", { slug: "podcast", name: "ฟัง podcast", icon: "🎧", unit: "นาที", per_unit: 0.3, tracks: { knowledge: 100 }, repeatable: true, fields: [{ key: "show", label: "รายการ", type: "text" }] });
    expect(r).toMatchObject({ added: true, slug: "podcast", xp: { base: 0, per_unit: 0.3 }, tracks: { knowledge: 100 }, repeatable: true });
    const logged = await call("log_activity", { type: "podcast", title: "ep 1", amount: 40, date: "2026-11-26" });
    expect(logged.xp_by_track).toEqual({ knowledge: 12 });
    await expect(call("add_activity_type", { slug: "book", name: "x", tracks: { knowledge: 100 } })).rejects.toThrow("มีประเภท");
    await expect(call("add_activity_type", { slug: "bad slug", name: "x", tracks: { knowledge: 100 } })).rejects.toThrow("slug");
    await expect(call("add_activity_type", { slug: "nope", name: "x", tracks: { atlantis: 100 } })).rejects.toThrow("ไม่พบสาย");
    expect((await ctx.load()).types.find((t) => t.slug === "book")).toEqual(before);
  });

  it("searches entries and finds places", async () => {
    const found = await call("search_entries", { track: "explorer" });
    expect(found.map((x: { title: string }) => x.title)).toEqual(["กลับเชียงใหม่", "เที่ยวเหนือ"]);
    const places = await call("find_places", { query: "เชียง" });
    expect(places.find((p: { code: string }) => p.code === "TH-50").visits).toBe(2);
  });

  it("records Duet as the actor in the change history", async () => {
    const rows = (await db.query<{ actor: string }>("select distinct actor from change_log where table_name = 'entries'")).rows.map((r) => r.actor);
    expect(rows).toEqual(["claude-duet"]);
  });
});
