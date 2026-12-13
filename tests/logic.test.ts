import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { levelFromXp, progress, rollup, xpForLevel, weekIndex } from "@/lib/leveling";
import { OVERALL, band, buildHistory, contributions, impactOf, indexAtDate, levelUpsFor, stateAt, stateAtIndex, streakNow } from "@/lib/trace";
import { splitXp, suggestXp } from "@/lib/xp";
import type { Achievement, ActivityType, Curve, LedgerRow, Place, Rule, Track } from "@/lib/types";

const curve: Curve = { id: 1, base: 50, growth: "triangular", effective_from: "1900-01-01", note: "", created_at: "" };

function track(id: string, parent: string | null = null): Track {
  return { id, slug: id, name: id, icon: "", color: "#000", description: "", parent_id: parent, sort_order: 0, archived: false };
}
function type(id: string, extra: Partial<ActivityType> = {}): ActivityType {
  return {
    id, slug: id, name: id, icon: "", default_xp: 0, unit: null, xp_per_unit: 0, pr_bonus: 0, uses_places: false,
    first_visit_xp: 0, revisit_xp: 0, fields: [], default_tracks: {}, repeatable: false, sort_order: 0, archived: false, ...extra,
  };
}
function ach(id: string, rule: Rule): Achievement {
  return { id, slug: id, name: id, icon: "", description: "", rule, hidden: false, sort_order: 0, archived: false };
}
let seq = 0;
function row(date: string, typeId: string, xp: Record<string, number>, extra: Partial<LedgerRow> = {}): LedgerRow {
  seq++;
  return { id: `e${seq}`, date, created_at: `2026-01-01T00:00:${String(seq).padStart(2, "0")}Z`, type_id: typeId, private: false, pr: false, endorsed: false, amount: null, xp, places: [], ...extra };
}

const tracks = [track("knowledge"), track("health"), track("endurance", "health"), track("strength", "health"), track("explorer")];
const types = [type("book"), type("run", { unit: "km", xp_per_unit: 10, pr_bonus: 50 }), type("gym"), type("trip", { uses_places: true, default_xp: 20, first_visit_xp: 60, revisit_xp: 10 })];
const places: Place[] = [
  { code: "TH-50", kind: "province", name_th: "", name_en: "", region: "north", sort_order: 1 },
  { code: "TH-57", kind: "province", name_th: "", name_en: "", region: "north", sort_order: 2 },
  { code: "TH-83", kind: "province", name_th: "", name_en: "", region: "south", sort_order: 3 },
  { code: "JP", kind: "country", name_th: "", name_en: "", region: "", sort_order: 4 },
];

describe("XP curve", () => {
  it("needs base × level more XP for each next level", () => {
    expect(xpForLevel(1, curve)).toBe(0);
    expect(xpForLevel(2, curve)).toBe(50);
    expect(xpForLevel(3, curve)).toBe(150);
    expect(xpForLevel(10, curve)).toBe(2250);
  });

  it("finds the level exactly at each boundary", () => {
    for (let l = 1; l < 60; l++) {
      const at = xpForLevel(l, curve);
      expect(levelFromXp(at, curve)).toBe(l);
      if (at > 0) expect(levelFromXp(at - 1, curve)).toBe(l - 1);
    }
    expect(levelFromXp(0, curve)).toBe(1);
    expect(levelFromXp(-5, curve)).toBe(1);
  });

  it("supports a linear curve", () => {
    const lin = { base: 100, growth: "linear" as const };
    expect(levelFromXp(99, lin)).toBe(1);
    expect(levelFromXp(100, lin)).toBe(2);
    expect(progress(150, lin)).toMatchObject({ level: 2, into: 50, needed: 100, pct: 0.5 });
  });
});

describe("track tree", () => {
  it("rolls sub-track XP up into the parent", () => {
    const total = rollup(tracks, { endurance: 30, strength: 20, health: 5, knowledge: 7 });
    expect(total.health).toBe(55);
    expect(total.endurance).toBe(30);
    expect(total.knowledge).toBe(7);
    expect(total.explorer).toBe(0);
  });
});

describe("XP suggestion", () => {
  it("adds base, amount, PR and endorsement", () => {
    const { total } = suggestXp(types[1], { amount: 10, pr: true, endorsed: false, places: [], visitedBefore: new Set() });
    expect(total).toBe(150);
    const e = suggestXp(type("date", { default_xp: 40 }), { amount: null, pr: false, endorsed: true, places: [], visitedBefore: new Set() });
    expect(e.total).toBe(60);
  });

  it("gives more XP to a first visit than a return visit", () => {
    const t = types[3];
    const fresh = suggestXp(t, { amount: null, pr: false, endorsed: false, places: ["TH-50"], visitedBefore: new Set() });
    const again = suggestXp(t, { amount: null, pr: false, endorsed: false, places: ["TH-50"], visitedBefore: new Set(["TH-50"]) });
    expect(fresh.total).toBe(80);
    expect(again.total).toBe(30);
  });

  it("splits XP across tracks and keeps the exact total", () => {
    const s = splitXp(101, { a: 60, b: 40 });
    expect(s.a + s.b).toBe(101);
    expect(s).toEqual({ a: 61, b: 40 });
    const t = splitXp(10, { a: 1, b: 1, c: 1 });
    expect(Object.values(t).reduce((x, y) => x + y, 0)).toBe(10);
  });
});

describe("history and trace", () => {
  const ledger = [
    row("2026-01-01", "book", { knowledge: 80 }),
    row("2026-01-05", "run", { endurance: 100 }, { amount: 10 }),
    row("2026-01-06", "gym", { strength: 30 }),
    row("2026-02-01", "book", { knowledge: 200 }),
    row("2026-02-10", "trip", { explorer: 80 }, { places: ["TH-50"] }),
    row("2026-03-01", "trip", { explorer: 30 }, { places: ["TH-50", "TH-57"] }),
    row("2026-03-02", "run", { endurance: 150 }, { amount: 10, pr: true }),
  ];
  const achievements = [
    ach("first", { kind: "count", min: 1 }),
    ach("books2", { kind: "count", types: ["book"], min: 2 }),
    ach("run20", { kind: "sum", types: ["run"], min: 20 }),
    ach("north", { kind: "places", place_kind: "province", region: "north" }),
    ach("pr", { kind: "pr", min: 1 }),
    ach("lv5", { kind: "level", min: 5 }),
    ach("health3", { kind: "track_level", track: "health", min: 3 }),
    ach("unknown", { kind: "count", types: ["does-not-exist"], min: 1 }),
  ];
  const h = buildHistory({ ledger, tracks, types, places, achievements, curves: [curve] });

  it("replay totals match a plain sum of the ledger", () => {
    const final = h.steps.at(-1)!.after;
    expect(final.overall).toBe(670);
    expect(final.tracks.knowledge).toBe(280);
    expect(final.tracks.health).toBe(280);
    expect(final.tracks.endurance).toBe(250);
    expect(final.tracks.explorer).toBe(110);
  });

  it("gives every level reached exactly one crossing entry", () => {
    for (const scope of [OVERALL, ...tracks.map((t) => t.id)]) {
      const ups = levelUpsFor(h, scope);
      const final = scope === OVERALL ? h.steps.at(-1)!.levelAfter.overall : h.steps.at(-1)!.levelAfter.tracks[scope];
      expect(ups.map((u) => u.level)).toEqual(Array.from({ length: final - 1 }, (_, i) => i + 2));
    }
  });

  it("splits each level band into contributions that add up to the band", () => {
    const finalOverall = h.steps.at(-1)!.levelAfter.overall;
    for (let l = 1; l < finalOverall; l++) {
      const sum = contributions(h, OVERALL, l).reduce((s, c) => s + c.xp, 0);
      expect(sum).toBe(xpForLevel(l + 1, curve) - xpForLevel(l, curve));
    }
    const cur = band(h, OVERALL, finalOverall);
    expect(cur.current).toBe(true);
    expect(cur.contributions.reduce((s, c) => s + c.xp, 0)).toBe(670 - xpForLevel(finalOverall, curve));
  });

  it("names the entry that crossed each level", () => {
    const b = band(h, OVERALL, 3);
    expect(b.reached?.entryId).toBe(ledger[1].id);
    expect(b.left?.entryId).toBe(ledger[3].id);
    expect(b.days).toBe(27);
  });

  it("unlocks achievements at the right entry and ignores unknown slugs", () => {
    const at = Object.fromEntries(h.unlocks.map((u) => [u.achievementId, u.entryId]));
    expect(at.first).toBe(ledger[0].id);
    expect(at.books2).toBe(ledger[3].id);
    expect(at.run20).toBe(ledger[6].id);
    expect(at.north).toBe(ledger[5].id);
    expect(at.pr).toBe(ledger[6].id);
    expect(at.unknown).toBeUndefined();
    expect(at.health3).toBeDefined();
  });

  it("records first visits only once", () => {
    expect(h.firstVisits.map((f) => f.code)).toEqual(["TH-50", "TH-57"]);
    expect(h.steps[5].newPlaces).toEqual(["TH-57"]);
  });

  it("state at today equals the live state and before the first entry is empty", () => {
    const now = stateAt(h, "2099-01-01");
    expect(now.xp).toEqual(h.steps.at(-1)!.after);
    expect(now.unlocked.size).toBe(h.unlocks.length);
    expect(now.places.get("TH-50")).toBe(2);
    const empty = stateAt(h, "2025-12-31");
    expect(empty.levels.overall).toBe(1);
    expect(empty.places.size).toBe(0);
    expect(empty.unlocked.size).toBe(0);
    expect(indexAtDate(h, "2026-02-01")).toBe(3);
    expect(stateAtIndex(h, 3).xp.overall).toBe(410);
  });

  it("shows the impact of one entry on each level", () => {
    const imp = impactOf(h, ledger[3].id)!;
    const overall = imp.impacts.find((i) => i.scope === OVERALL)!;
    expect(overall).toMatchObject({ before: 3, after: 4, xp: 200 });
    expect(imp.impacts.find((i) => i.scope === "knowledge")).toMatchObject({ xp: 200 });
  });

  it("keeps past level-ups when only the XP curve history grows", () => {
    const later: Curve = { ...curve, id: 2, base: 80, effective_from: "2026-03-01" };
    const h2 = buildHistory({ ledger, tracks, types, places, achievements, curves: [curve, later] });
    expect(h2.curveEvents).toHaveLength(1);
    expect(h2.curveEvents[0].stepIndex).toBe(5);
    expect(h2.steps[0].levelThen).toBe(h.steps[0].levelAfter.overall);
    expect(h2.steps.map((s) => s.after)).toEqual(h.steps.map((s) => s.after));
  });
});

describe("streaks", () => {
  it("counts daily and weekly runs", () => {
    const days = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-05", "2026-01-06"];
    expect(streakNow(days, "day", "2026-01-06")).toEqual({ current: 2, best: 3 });
    expect(streakNow(days, "day", "2026-01-09")).toEqual({ current: 0, best: 3 });
    const weeks = ["2026-01-05", "2026-01-14", "2026-01-21", "2026-02-09"];
    expect(streakNow(weeks, "week", "2026-02-10")).toEqual({ current: 1, best: 3 });
    expect(weekIndex("2026-01-05")).toBe(weekIndex("2026-01-11"));
    expect(weekIndex("2026-01-12")).toBe(weekIndex("2026-01-11") + 1);
  });

  it("unlocks a daily streak badge only after enough days in a row", () => {
    const t = [type("drive")];
    const a = [ach("driver", { kind: "streak", types: ["drive"], period: "day", min: 3 })];
    const l = [row("2026-01-01", "drive", {}), row("2026-01-02", "drive", {}), row("2026-01-04", "drive", {}), row("2026-01-05", "drive", {}), row("2026-01-06", "drive", {})];
    const h = buildHistory({ ledger: l, tracks, types: t, places, achievements: a, curves: [curve] });
    expect(h.unlocks).toEqual([expect.objectContaining({ achievementId: "driver", entryId: l[4].id })]);
  });

  it("keeps a weekly streak through rest days", () => {
    const t = [type("gym")];
    const a = [ach("w3", { kind: "streak", types: ["gym"], period: "week", min: 3 })];
    const l = [row("2026-01-05", "gym", {}), row("2026-01-16", "gym", {}), row("2026-01-19", "gym", {})];
    const h = buildHistory({ ledger: l, tracks, types: t, places, achievements: a, curves: [curve] });
    expect(h.unlocks.map((u) => u.entryId)).toEqual([l[2].id]);
  });
});

describe("map data", () => {
  it("has one map shape for every province in the places migration", () => {
    const sql = readFileSync(join(import.meta.dirname, "..", "supabase", "migrations", "004_places.sql"), "utf8");
    const codes = [...sql.matchAll(/\('(TH-\d\d)', 'province'/g)].map((m) => m[1]).sort();
    const map = JSON.parse(readFileSync(join(import.meta.dirname, "..", "public", "maps", "thailand.json"), "utf8")) as { features: { id: string }[] };
    expect(codes).toHaveLength(77);
    expect(map.features.map((f) => f.id).sort()).toEqual(codes);
  });

  it("has world shapes keyed by country codes that exist in places", () => {
    const sql = readFileSync(join(import.meta.dirname, "..", "supabase", "migrations", "004_places.sql"), "utf8");
    const codes = new Set([...sql.matchAll(/\('([A-Z]{2})', 'country'/g)].map((m) => m[1]));
    const world = JSON.parse(readFileSync(join(import.meta.dirname, "..", "public", "maps", "world.json"), "utf8")) as { objects: { countries: { geometries: { id: string }[] } } };
    const ids = world.objects.countries.geometries.map((g) => g.id);
    expect(ids.filter((id) => !codes.has(id))).toEqual([]);
    for (const c of ["TH", "JP", "SG", "LA"]) expect(ids).toContain(c);
  });
});
