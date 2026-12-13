import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

export const MIGRATIONS_DIR = join(import.meta.dirname, "..", "supabase", "migrations");

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

export async function supabaseLikeDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema extensions;
    create extension pgcrypto schema extensions;
    grant usage on schema public, extensions to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create publication supabase_realtime;
    alter database template1 set search_path = public, extensions;
    set search_path = public, extensions;
  `);
  return db;
}

export async function migrate(db: PGlite): Promise<string[]> {
  await db.exec("create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())");
  const done = new Set((await db.query<{ name: string }>("select name from _migrations")).rows.map((r) => r.name));
  const applied: string[] = [];
  for (const file of migrationFiles()) {
    if (done.has(file)) continue;
    await db.transaction(async (tx) => {
      await tx.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
      await tx.query("insert into _migrations (name) values ($1)", [file]);
    });
    applied.push(file);
  }
  return applied;
}

export async function asRole<T>(db: PGlite, role: "anon" | "postgres", token: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query("select set_config('request.headers', $1, false)", [JSON.stringify(token ? { "x-edit-token": token } : {})]);
  await db.exec(role === "anon" ? "set role anon" : "reset role");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.headers', '{}', false)");
  }
}

export async function setPin(db: PGlite, pin: string): Promise<void> {
  await db.query("update private.edit_pin set pin_hash = extensions.crypt($1, extensions.gen_salt('bf')), pin_version = pin_version + 1 where id = 1", [pin]);
}

const iso = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

export async function loadData(db: PGlite): Promise<import("@/lib/data").Data> {
  const q = async <T>(sql: string) => (await db.query<T>(sql)).rows as T[];
  const ledger = (await q<Record<string, unknown>>("select * from ledger()")).map((r) => ({
    id: String(r.id),
    date: iso(r.date),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    type_id: String(r.type_id),
    private: Boolean(r.private),
    pr: Boolean(r.pr),
    endorsed: Boolean(r.endorsed),
    amount: r.amount == null ? null : Number(r.amount),
    xp: Object.fromEntries(Object.entries((r.xp as Record<string, number>) ?? {}).map(([k, v]) => [k, Number(v)])),
    places: (r.places as string[]) ?? [],
  }));
  return {
    settings: (await q<import("@/lib/types").Settings>("select * from settings"))[0],
    tracks: await q("select * from tracks order by sort_order"),
    types: (await q<import("@/lib/types").ActivityType>("select * from activity_types order by sort_order")).map((t) => ({ ...t, xp_per_unit: Number(t.xp_per_unit) })),
    places: await q("select * from places order by sort_order"),
    achievements: await q("select * from achievements order by sort_order"),
    curves: (await q<import("@/lib/types").Curve>("select * from xp_curves")).map((c) => ({ ...c, id: Number(c.id), effective_from: iso(c.effective_from) })),
    bucket: await q("select * from bucket_list"),
    entries: (await q<import("@/lib/types").Entry>("select * from entries where deleted_at is null")).map((e) => ({ ...e, date: iso(e.date), amount: e.amount == null ? null : Number(e.amount) })),
    ledger,
  };
}
