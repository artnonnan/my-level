import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { fetchData, type Data } from "./data";
import type { AddTypeFn, SaveFn } from "./mcp";
import { must } from "./supabase";

let token: string | null = null;

function make(t: string | null): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase env vars are missing");
  return createClient(url, key, { auth: { persistSession: false }, global: { headers: t ? { "x-edit-token": t } : {} } });
}

export async function editorClient(): Promise<SupabaseClient> {
  if (token) {
    const c = make(token);
    const { data } = await c.rpc("check_edit_session");
    if (typeof data === "string" && data) return c;
    token = null;
  }
  const pin = process.env.EDIT_PIN;
  if (!pin) throw new Error("EDIT_PIN is not set on the server");
  const res = must(await make(null).rpc("login_edit", { p_pin: pin, p_name: "claude-duet" })) as { ok: boolean; token?: string; error?: string };
  if (!res.ok || !res.token) throw new Error(res.error ?? "login failed");
  token = res.token;
  return make(token);
}

export async function loadAsEditor(): Promise<Data> {
  return fetchData(await editorClient());
}

export const saveAsEditor: SaveFn = async (entry, xp, places) => {
  const c = await editorClient();
  return must(await c.rpc("save_entry", { p_entry: entry, p_xp: xp, p_places: places })) as string;
};

export const addTypeAsEditor: AddTypeFn = async (type) => {
  const c = await editorClient();
  const row = must(await c.from("activity_types").insert(type).select("id").single()) as { id: string };
  return row.id;
};
