// Checks that a stranger (the "anon" role with no login token) gets nothing
// personal from the database. Shared by scripts/verify-lock.mjs (production,
// run by CI) and tests/lock-checks.test.ts (PGlite).
// `query(sql)` must return { rows }. All anon checks run in a rolled-back transaction.

export const PERSONAL_TABLES = [
  "settings", "tracks", "activity_types", "entries", "entry_xp",
  "entry_places", "achievements", "xp_curves", "bucket_list", "change_log",
];

const count = async (query, sql) => Number((await query(sql)).rows[0].count);

export async function lockChecks(query) {
  const results = [];
  const check = (ok, label) => results.push({ ok, label });

  const applied = await query("select count(*) from _migrations where name = '006_owner_only.sql'");
  check(Number(applied.rows[0].count) === 1, "migration 006_owner_only.sql is recorded as applied");

  const kept = {};
  for (const t of PERSONAL_TABLES) kept[t] = await count(query, `select count(*) from public.${t}`);

  await query("begin");
  try {
    await query("set local role anon");
    await query("select set_config('request.headers', '{}', true)");
    for (const t of PERSONAL_TABLES) {
      check((await count(query, `select count(*) from public.${t}`)) === 0, `visitor reads 0 rows from ${t}`);
    }
    const provinces = await count(query, "select count(*) from public.places where kind = 'province'");
    check(provinces === 77, `visitor still sees the 77 provinces (${provinces})`);
    check((await count(query, "select count(*) from public.ledger()")) === 0, "visitor gets nothing from ledger()");
    check((await count(query, "select count(*) from public.track_xp()")) === 0, "visitor gets nothing from track_xp()");
    const editor = (await query("select public.is_editor() as e")).rows[0].e;
    check(editor === false, "visitor is not an editor");
  } finally {
    await query("rollback");
  }
  return { results, kept };
}
