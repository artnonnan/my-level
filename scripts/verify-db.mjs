import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY missing");
const anon = createClient(url, key, { auth: { persistSession: false } });
let failed = 0;
const check = (ok, label) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}`);
  if (!ok) failed++;
};

for (const t of ["settings", "tracks", "activity_types", "entries", "entry_xp", "entry_places", "achievements", "xp_curves", "bucket_list"]) {
  const r = await anon.from(t).select("*").limit(1);
  check(!r.error && r.data.length === 0, `visitor cannot read ${t}`);
}
const places = await anon.from("places").select("code", { count: "exact", head: true }).eq("kind", "province");
check(places.count === 77, `77 provinces (${places.count})`);
const ledger = await anon.rpc("ledger");
check(!ledger.error && ledger.data.length === 0, `visitor gets nothing from ledger() (${ledger.data?.length ?? 0})`);
const sums = await anon.rpc("track_xp");
check(!sums.error && sums.data.length === 0, `visitor gets nothing from track_xp() (${sums.data?.length ?? 0})`);
const login = await anon.rpc("login_owner", { p_pin: "x", p_remember: false });
check(!login.error, "login_owner() exists (migration 006 applied)");
const ins = await anon.from("tracks").insert({ slug: "hack-test", name: "x" });
check(!!ins.error, "visitor cannot write");
const log = await anon.from("change_log").select("id").limit(1);
check(!log.error && log.data.length === 0, "visitor cannot read change history");
const editor = await anon.rpc("is_editor");
check(editor.data === false, "visitor is not an editor");
process.exit(failed ? 1 : 0);
