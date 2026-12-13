import type { SupabaseClient } from "@supabase/supabase-js";
import { must } from "./supabase";
import type { Achievement, ActivityType, BucketItem, Curve, Entry, LedgerRow, Place, Settings, Track } from "./types";

export type Data = {
  settings: Settings;
  tracks: Track[];
  types: ActivityType[];
  places: Place[];
  achievements: Achievement[];
  curves: Curve[];
  bucket: BucketItem[];
  entries: Entry[];
  ledger: LedgerRow[];
};

function normLedger(rows: LedgerRow[]): LedgerRow[] {
  return rows.map((r) => ({
    ...r,
    date: String(r.date).slice(0, 10),
    amount: r.amount == null ? null : Number(r.amount),
    xp: Object.fromEntries(Object.entries(r.xp ?? {}).map(([k, v]) => [k, Number(v)])),
    places: r.places ?? [],
  }));
}

export async function fetchData(c: SupabaseClient): Promise<Data> {
  const [settings, tracks, types, places, achievements, curves, bucket, entries, ledger] = await Promise.all([
    c.from("settings").select("*").eq("id", 1).single(),
    c.from("tracks").select("*").order("sort_order"),
    c.from("activity_types").select("*").order("sort_order"),
    c.from("places").select("*").order("sort_order"),
    c.from("achievements").select("*").order("sort_order"),
    c.from("xp_curves").select("*").order("effective_from").order("id"),
    c.from("bucket_list").select("*").order("created_at"),
    c.from("entries").select("*").order("date").order("created_at"),
    c.rpc("ledger"),
  ]);
  return {
    settings: must(settings) as Settings,
    tracks: must(tracks) as Track[],
    types: (must(types) as ActivityType[]).map((t) => ({ ...t, xp_per_unit: Number(t.xp_per_unit) })),
    places: must(places) as Place[],
    achievements: must(achievements) as Achievement[],
    curves: (must(curves) as Curve[]).map((x) => ({ ...x, id: Number(x.id) })),
    bucket: must(bucket) as BucketItem[],
    entries: (must(entries) as Entry[]).map((e) => ({ ...e, amount: e.amount == null ? null : Number(e.amount) })),
    ledger: normLedger(must(ledger) as LedgerRow[]),
  };
}
