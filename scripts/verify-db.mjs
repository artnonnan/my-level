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

const tracks = await anon.from("tracks").select("slug");
check(!tracks.error && tracks.data.length >= 6, `visitor can read tracks (${tracks.data?.length ?? 0})`);
const places = await anon.from("places").select("code", { count: "exact", head: true }).eq("kind", "province");
check(places.count === 77, `77 provinces (${places.count})`);
const ledger = await anon.rpc("ledger");
check(!ledger.error, `ledger() works (${ledger.data?.length ?? 0} entries)`);
const priv = await anon.from("entries").select("id").eq("private", true);
check(!priv.error && priv.data.length === 0, "visitor cannot see private entries");
const ins = await anon.from("tracks").insert({ slug: "hack-test", name: "x" });
check(!!ins.error, "visitor cannot write");
const log = await anon.from("change_log").select("id").limit(1);
check(!log.error && log.data.length === 0, "visitor cannot read change history");
const editor = await anon.rpc("is_editor");
check(editor.data === false, "visitor is not an editor");
process.exit(failed ? 1 : 0);
