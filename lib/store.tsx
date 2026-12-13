"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fetchData, type Data } from "./data";
import { db, must, setEditToken } from "./supabase";
import { OVERALL, buildHistory, type History } from "./trace";
import type { ActivityType, ChangeLogRow, Curve, Entry, Place, Track } from "./types";

export type { Data };


export type SheetRef =
  | { kind: "entry"; id: string }
  | { kind: "form"; entry: Entry | null; typeId?: string }
  | { kind: "level"; scope: string; level: number };

export type Celebration = { id: number; lines: { scope: string; level: number }[] };

export type AuthState = "checking" | "out" | "in";

export type Store = {
  auth: AuthState;
  data: Data | null;
  history: History | null;
  error: string | null;
  editor: string | null;
  canEdit: boolean;
  sheet: SheetRef | null;
  open: (s: SheetRef | null) => void;
  toast: string | null;
  notify: (msg: string) => void;
  celebration: Celebration | null;
  celebrate: (lines: Celebration["lines"]) => void;
  clearCelebration: () => void;
  login: (pin: string, remember: boolean) => Promise<string | null>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  saveEntry: (entry: Partial<Entry> & { type_id: string; title: string; date: string }, xp: Record<string, number>, places: string[]) => Promise<string | null>;
  setDeleted: (id: string, deleted: boolean) => Promise<boolean>;
  upsert: (table: "tracks" | "activity_types" | "achievements" | "bucket_list" | "settings", row: Record<string, unknown>) => Promise<boolean>;
  addCurve: (c: Pick<Curve, "base" | "growth" | "effective_from" | "note">) => Promise<boolean>;
  changeLog: (filter?: { table?: string; rowId?: string; limit?: number }) => Promise<ChangeLogRow[]>;
  trackById: Map<string, Track>;
  typeById: Map<string, ActivityType>;
  entryById: Map<string, Entry>;
  placeByCode: Map<string, Place>;
  scopeName: (scope: string) => string;
  scopeColor: (scope: string) => string;
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}

const TOKEN_KEY = "editToken";

// A remembered login lives in localStorage (kept across restarts, the server slides it 180 days).
// Otherwise it lives in sessionStorage (gone when the browser closes, the server ends it after 12 hours).
function storeToken(token: string | null, remember = true) {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (token) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {}
}

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>("checking");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetRef | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCelebrate = useRef(false);
  const prevLevels = useRef<History["steps"][number]["levelAfter"] | null>(null);

  const dropEditor = useCallback(() => {
    setEditToken(null);
    storeToken(null);
    setEditor(null);
    setData(null);
    setAuth("out");
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const authRef = useRef<AuthState>("checking");
  authRef.current = auth;

  const refresh = useCallback(async () => {
    if (authRef.current !== "in") return;
    try {
      const [name, next] = await Promise.all([
        db().rpc("check_edit_session").then(({ data: n }) => (typeof n === "string" && n ? n : null)),
        fetchData(db()).catch((e: unknown) => e),
      ]);
      if (!name) {
        dropEditor();
        return;
      }
      if (next instanceof Error || !(next && typeof next === "object" && "settings" in next)) throw next;
      setData(next as Data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [dropEditor]);

  useEffect(() => {
    const token = readToken();
    if (!token) {
      setAuth("out");
      return;
    }
    setEditToken(token);
    db()
      .rpc("check_edit_session")
      .then(({ data: name, error: err }) => {
        if (typeof name === "string" && name) {
          setEditor(name);
          authRef.current = "in";
          setAuth("in");
          void refresh();
        } else if (err) {
          // Network or server trouble: keep the token and let the person retry.
          setError(err.message);
          setAuth("out");
        } else dropEditor();
      });
  }, [dropEditor, refresh]);

  useEffect(() => {
    if (auth !== "in") return;
    const onFocus = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [auth, refresh]);

  const history = useMemo(() => {
    if (!data || !data.curves.length) return null;
    return buildHistory({
      ledger: data.ledger,
      tracks: data.tracks,
      types: data.types,
      places: data.places,
      achievements: data.achievements,
      curves: data.curves,
    });
  }, [data]);

  const celebrate = useCallback((lines: Celebration["lines"]) => {
    if (lines.length) setCelebration({ id: Date.now(), lines });
  }, []);

  useEffect(() => {
    if (!history) return;
    const now = history.steps.at(-1)?.levelAfter ?? { overall: 1, tracks: {} };
    const prev = prevLevels.current;
    prevLevels.current = now;
    if (!prev || !pendingCelebrate.current) return;
    pendingCelebrate.current = false;
    const lines: Celebration["lines"] = [];
    if (now.overall > prev.overall) lines.push({ scope: OVERALL, level: now.overall });
    for (const [id, lvl] of Object.entries(now.tracks)) if (lvl > (prev.tracks[id] ?? 1)) lines.push({ scope: id, level: lvl });
    celebrate(lines);
  }, [history, celebrate]);

  const trackById = useMemo(() => new Map((data?.tracks ?? []).map((t) => [t.id, t])), [data]);
  const typeById = useMemo(() => new Map((data?.types ?? []).map((t) => [t.id, t])), [data]);
  const entryById = useMemo(() => new Map((data?.entries ?? []).map((e) => [e.id, e])), [data]);
  const placeByCode = useMemo(() => new Map((data?.places ?? []).map((p) => [p.code, p])), [data]);

  const run = useCallback(
    async (fn: () => Promise<void>, okMsg?: string): Promise<boolean> => {
      try {
        await fn();
        if (okMsg) notify(okMsg);
        await refresh();
        return true;
      } catch (e) {
        notify(`ผิดพลาด: ${e instanceof Error ? e.message : String(e)}`);
        return false;
      }
    },
    [notify, refresh],
  );

  const store: Store = {
    auth,
    data,
    history,
    error,
    editor,
    canEdit: editor !== null,
    sheet,
    open: setSheet,
    toast,
    notify,
    celebration,
    celebrate,
    clearCelebration: () => setCelebration(null),
    refresh,
    login: async (pin, remember) => {
      let { data: res, error: err } = await db().rpc("login_owner", { p_pin: pin, p_remember: remember });
      // Until migration 006 is applied the database only has login_edit, which works the same way
      // except that the server does not end sessions by itself.
      if (err && (err.code === "PGRST202" || /login_owner/.test(err.message))) {
        ({ data: res, error: err } = await db().rpc("login_edit", { p_pin: pin, p_name: "owner" }));
      }
      if (err) return err.message;
      const r = res as { ok: boolean; token?: string; name?: string; error?: string };
      if (!r.ok || !r.token) return r.error ?? "เข้าสู่ระบบไม่สำเร็จ";
      setEditToken(r.token);
      storeToken(r.token, remember);
      setEditor(r.name ?? "owner");
      setError(null);
      authRef.current = "in";
      setAuth("in");
      await refresh();
      return null;
    },
    logout: async () => {
      await db().rpc("logout_edit");
      dropEditor();
      setSheet(null);
    },
    saveEntry: async (entry, xp, places) => {
      let id: string | null = null;
      pendingCelebrate.current = true;
      const ok = await run(async () => {
        id = must(await db().rpc("save_entry", { p_entry: entry, p_xp: xp, p_places: places })) as string;
      }, entry.id ? "บันทึกการแก้ไขแล้ว" : "เพิ่มรายการแล้ว");
      if (!ok) pendingCelebrate.current = false;
      return ok ? id : null;
    },
    setDeleted: (id, deleted) =>
      run(async () => {
        must(await db().rpc("set_entry_deleted", { p_id: id, p_deleted: deleted }));
      }, deleted ? "ลบรายการแล้ว (กู้คืนได้จากประวัติ)" : "กู้คืนรายการแล้ว"),
    upsert: (table, row) =>
      run(async () => {
        must(await db().from(table).upsert(row).select());
      }, "บันทึกแล้ว"),
    addCurve: (c) =>
      run(async () => {
        must(await db().from("xp_curves").insert(c).select());
      }, "เพิ่มกติกาใหม่แล้ว"),
    changeLog: async (filter) => {
      let q = db().from("change_log").select("*").order("id", { ascending: false }).limit(filter?.limit ?? 200);
      if (filter?.table) q = q.eq("table_name", filter.table);
      if (filter?.rowId) q = q.eq("row_id", filter.rowId);
      const { data: rows, error: err } = await q;
      if (err) throw new Error(err.message);
      return (rows ?? []) as ChangeLogRow[];
    },
    trackById,
    typeById,
    entryById,
    placeByCode,
    scopeName: (scope) => (scope === OVERALL ? "Level รวม" : (trackById.get(scope)?.name ?? "?")),
    scopeColor: (scope) => (scope === OVERALL ? "#fbbf24" : (trackById.get(scope)?.color ?? "#8b5cf6")),
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
