import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asRole, migrate, migrationFiles, setPin, supabaseLikeDb } from "./pg";
import { buildHistory } from "@/lib/trace";
import type { Achievement, ActivityType, Curve, LedgerRow, Place, Track } from "@/lib/types";

let db: PGlite;
let token = "";

const iso = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

async function ledger(role: "anon" | "postgres", tok: string | null): Promise<LedgerRow[]> {
  const rows = await asRole(db, role, tok, async () => (await db.query<Record<string, unknown>>("select * from ledger()")).rows);
  return rows.map((r) => ({
    id: String(r.id),
    date: iso(r.date),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    type_id: String(r.type_id),
    private: Boolean(r.private),
    pr: Boolean(r.pr),
    endorsed: Boolean(r.endorsed),
    amount: r.amount == null ? null : Number(r.amount),
    xp: r.xp as Record<string, number>,
    places: (r.places as string[]) ?? [],
  }));
}

async function load() {
  const q = async <T>(sql: string) => (await db.query<T>(sql)).rows;
  const curves = (await q<Curve>("select * from xp_curves")).map((c) => ({ ...c, effective_from: iso(c.effective_from), id: Number(c.id) }));
  return {
    tracks: await q<Track>("select * from tracks"),
    types: (await q<ActivityType>("select * from activity_types")).map((t) => ({ ...t, xp_per_unit: Number(t.xp_per_unit) })),
    places: await q<Place>("select * from places"),
    achievements: await q<Achievement>("select * from achievements"),
    curves,
  };
}

async function trackId(slug: string): Promise<string> {
  return (await db.query<{ id: string }>("select id from tracks where slug = $1", [slug])).rows[0].id;
}
async function typeId(slug: string): Promise<string> {
  return (await db.query<{ id: string }>("select id from activity_types where slug = $1", [slug])).rows[0].id;
}

async function saveEntry(entry: Record<string, unknown>, xp: Record<string, number>, places: string[] = []): Promise<string> {
  return asRole(db, "anon", token, async () => {
    const r = await db.query<{ id: string }>("select save_entry($1::jsonb, $2::jsonb, $3::text[]) as id", [JSON.stringify(entry), JSON.stringify(xp), places]);
    return r.rows[0].id;
  });
}

beforeAll(async () => {
  db = await supabaseLikeDb();
  await migrate(db);
  await setPin(db, "246810");
}, 60_000);

describe("migrations", () => {
  it("apply once and are skipped the second time", async () => {
    expect(await migrate(db)).toEqual([]);
    const names = (await db.query<{ name: string }>("select name from _migrations order by name")).rows.map((r) => r.name);
    expect(names).toEqual(migrationFiles());
  });

  it("seed the starter data", async () => {
    const count = async (t: string) => Number((await db.query<{ n: number }>(`select count(*)::int as n from ${t}`)).rows[0].n);
    expect(await count("tracks")).toBe(12);
    expect(await count("activity_types")).toBe(16);
    expect(await count("places where kind = 'province'")).toBe(77);
    expect(await count("places where kind = 'country'")).toBeGreaterThan(240);
    expect(await count("xp_curves")).toBe(1);
    expect(await count("achievements")).toBeGreaterThan(30);
  });
});

describe("edit PIN and RLS", () => {
  it("rejects writes from a visitor", async () => {
    await expect(asRole(db, "anon", null, () => db.query("insert into tracks (slug, name) values ('hack', 'x')"))).rejects.toThrow();
    await expect(asRole(db, "anon", null, () => db.query("select save_entry('{}'::jsonb, '{}'::jsonb, '{}')"))).rejects.toThrow();
  });

  it("rejects a wrong PIN and accepts the right one", async () => {
    const bad = await asRole(db, "anon", null, async () => (await db.query<{ r: { ok: boolean } }>("select login_edit('000000', 'me') as r")).rows[0].r);
    expect(bad.ok).toBe(false);
    const good = await asRole(db, "anon", null, async () => (await db.query<{ r: { ok: boolean; token: string } }>("select login_edit('246810', 'me') as r")).rows[0].r);
    expect(good.ok).toBe(true);
    token = good.token;
    const editor = await asRole(db, "anon", token, async () => (await db.query<{ ok: boolean }>("select is_editor() as ok")).rows[0].ok);
    expect(editor).toBe(true);
  });

  it("hides private entries from visitors while their XP still counts", async () => {
    const partner = await trackId("partner");
    const book = await typeId("book");
    const knowledge = await trackId("knowledge");
    await saveEntry({ type_id: book, title: "Clean Code", date: "2026-01-10", amount: 464 }, { [knowledge]: 96 });
    await saveEntry({ type_id: await typeId("drive-partner"), title: "ส่งแฟน", date: "2026-01-11", private: true }, { [partner]: 5 });

    const visible = await asRole(db, "anon", null, async () => (await db.query<{ title: string }>("select title from entries")).rows);
    expect(visible.map((r) => r.title)).toEqual(["Clean Code"]);
    const privXp = await asRole(db, "anon", null, async () => (await db.query("select * from entry_xp where track_id = $1", [partner])).rows);
    expect(privXp).toHaveLength(0);

    const pub = await ledger("anon", null);
    expect(pub).toHaveLength(2);
    expect(pub.find((r) => r.private)?.xp[partner]).toBe(5);

    const sums = await asRole(db, "anon", null, async () => (await db.query<{ track_id: string; xp: number }>("select * from track_xp()")).rows);
    expect(Number(sums.find((s) => s.track_id === partner)?.xp)).toBe(5);

    const asEditor = await asRole(db, "anon", token, async () => (await db.query<{ title: string }>("select title from entries order by date")).rows);
    expect(asEditor.map((r) => r.title)).toEqual(["Clean Code", "ส่งแฟน"]);
  });

  it("keeps change history with before and after, and forbids rewriting it", async () => {
    const id = (await db.query<{ id: string }>("select id from entries where title = 'Clean Code'")).rows[0].id;
    await asRole(db, "anon", token, () => db.query("update entries set note = 'อ่านซ้ำได้' where id = $1", [id]));
    const log = (await db.query<{ actor: string; before: { note: string }; after: { note: string } }>(
      "select actor, before, after from change_log where table_name = 'entries' and op = 'update' and row_id = $1",
      [id],
    )).rows;
    expect(log.at(-1)?.actor).toBe("me");
    expect(log.at(-1)?.before.note).toBe("");
    expect(log.at(-1)?.after.note).toBe("อ่านซ้ำได้");
    await expect(db.query("delete from change_log")).rejects.toThrow();
    await expect(db.query("update xp_curves set base = 1")).rejects.toThrow();
  });

  it("soft deletes entries so they leave the ledger but stay in the table", async () => {
    const id = await saveEntry({ type_id: await typeId("book"), title: "Temp", date: "2026-02-01" }, { [await trackId("knowledge")]: 10 });
    expect((await ledger("anon", null)).some((r) => r.id === id)).toBe(true);
    await asRole(db, "anon", token, () => db.query("select set_entry_deleted($1, true)", [id]));
    expect((await ledger("anon", null)).some((r) => r.id === id)).toBe(false);
    expect((await db.query("select 1 from entries where id = $1", [id])).rows).toHaveLength(1);
  });
});

describe("adding tracks never disturbs existing data", () => {
  it("keeps every XP total and Level after a new track, sub-track and activity type", async () => {
    const trip = await typeId("trip");
    await saveEntry({ type_id: trip, title: "เชียงใหม่", date: "2026-03-01" }, { [await trackId("explorer")]: 80 }, ["TH-50"]);
    await saveEntry({ type_id: await typeId("run"), title: "10K", date: "2026-03-02", amount: 10, pr: true }, { [await trackId("endurance")]: 150 });

    const ledgerBefore = await ledger("postgres", null);
    const sumsBefore = (await db.query("select * from track_xp() order by track_id")).rows;
    const histBefore = buildHistory({ ledger: ledgerBefore, ...(await load()) });

    await asRole(db, "anon", token, async () => {
      await db.query("insert into tracks (slug, name, icon) values ('finance', 'การเงิน', '💰')");
      await db.query("insert into tracks (slug, name, parent_id) select 'coworkers', 'เพื่อนร่วมงาน', id from tracks where slug = 'relationship'");
      await db.query("insert into activity_types (slug, name, default_xp, default_tracks) values ('invest', 'ลงทุน', 30, '{\"finance\":100}')");
    });

    const ledgerAfter = await ledger("postgres", null);
    const sumsAfter = (await db.query("select * from track_xp() order by track_id")).rows;
    expect(ledgerAfter).toEqual(ledgerBefore);
    expect(sumsAfter).toEqual(sumsBefore);

    const data = await load();
    const histAfter = buildHistory({ ledger: ledgerAfter, ...data });
    expect(histAfter.steps.at(-1)!.levelAfter.overall).toBe(histBefore.steps.at(-1)!.levelAfter.overall);
    for (const [id, lvl] of Object.entries(histBefore.steps.at(-1)!.levelAfter.tracks)) {
      expect(histAfter.steps.at(-1)!.levelAfter.tracks[id]).toBe(lvl);
    }
    expect(histAfter.levelUps).toEqual(histBefore.levelUps);
    const finance = data.tracks.find((t) => t.slug === "finance")!;
    expect(histAfter.steps.at(-1)!.levelAfter.tracks[finance.id]).toBe(1);

    await saveEntry({ type_id: await typeId("invest"), title: "เปิดพอร์ต", date: "2026-03-05" }, { [finance.id]: 30 });
    const histNew = buildHistory({ ledger: await ledger("postgres", null), ...(await load()) });
    expect(histNew.steps.at(-1)!.after.tracks[finance.id]).toBe(30);
    expect(histNew.steps.slice(0, histAfter.steps.length).map((s) => s.after)).toEqual(histAfter.steps.map((s) => s.after));
  });

  it("does not change past XP when an activity rate changes", async () => {
    const before = await ledger("postgres", null);
    await asRole(db, "anon", token, () => db.query("update activity_types set xp_per_unit = 99 where slug = 'run'"));
    expect(await ledger("postgres", null)).toEqual(before);
  });

  it("adds a new XP curve as a new row and shows it as a rules-changed event", async () => {
    await asRole(db, "anon", token, () => db.query("insert into xp_curves (base, growth, effective_from, note) values (60, 'triangular', '2026-03-02', 'ปรับ')"));
    const h = buildHistory({ ledger: await ledger("postgres", null), ...(await load()) });
    expect(h.curve.base).toBe(60);
    expect(h.curveEvents).toHaveLength(1);
    expect(h.steps[h.curveEvents[0].stepIndex].date).toBe("2026-03-02");
  });
});
