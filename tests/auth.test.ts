import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { migrate, setPin, supabaseLikeDb } from "./pg";

const PIN = "482915";
let db: PGlite;

type LoginResult = { ok: boolean; token?: string; error?: string; remember?: boolean };

async function asVisitor<T>(headers: Record<string, string>, fn: () => Promise<T>): Promise<T> {
  await db.query("select set_config('request.headers', $1, false)", [JSON.stringify(headers)]);
  await db.exec("set role anon");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.headers', '{}', false)");
  }
}

const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<{ r: T }>(sql, params)).rows[0].r;

function login(pin: string, remember: boolean, ip = "10.0.0.1") {
  return asVisitor({ "x-forwarded-for": ip }, () => one<LoginResult>("select login_owner($1, $2) as r", [pin, remember]));
}

function check(token: string) {
  return asVisitor({ "x-edit-token": token }, () => one<string | null>("select check_edit_session() as r"));
}

async function expiry(token: string): Promise<Date | null> {
  const r = await db.query<{ expires_at: Date | null }>(
    "select expires_at from private.edit_sessions where token_hash = encode(extensions.digest($1, 'sha256'), 'hex')",
    [token],
  );
  return r.rows[0]?.expires_at ?? null;
}

const days = (d: Date | null) => (d ? (d.getTime() - Date.now()) / 86_400_000 : NaN);

beforeAll(async () => {
  db = await supabaseLikeDb();
  await migrate(db);
  await setPin(db, PIN);
}, 60_000);

beforeEach(async () => {
  await db.exec("delete from private.pin_failures");
});

describe("owner-only site", () => {
  it("lets a visitor read nothing personal, but the province list stays readable", async () => {
    for (const t of ["settings", "tracks", "activity_types", "entries", "entry_xp", "entry_places", "achievements", "xp_curves", "bucket_list", "change_log"]) {
      const rows = await asVisitor({}, async () => (await db.query(`select * from ${t}`)).rows);
      expect(rows, t).toHaveLength(0);
    }
    const places = await asVisitor({}, async () => (await db.query("select * from places")).rows);
    expect(places.length).toBeGreaterThan(77);
  });

  it("lets the owner read everything after logging in", async () => {
    const r = await login(PIN, true);
    expect(r.ok).toBe(true);
    const n = await asVisitor({ "x-edit-token": r.token! }, async () => (await db.query<{ n: number }>("select count(*)::int as n from tracks")).rows[0].n);
    expect(n).toBe(12);
  });

  it("does not accept a made-up token", async () => {
    expect(await check("deadbeef")).toBeNull();
    const n = await asVisitor({ "x-edit-token": "deadbeef" }, async () => (await db.query("select * from settings")).rows.length);
    expect(n).toBe(0);
  });
});

describe("remember me", () => {
  it("keeps a remembered login for 180 days and renews it on every visit", async () => {
    const r = await login(PIN, true);
    expect(r.remember).toBe(true);
    expect(days(await expiry(r.token!))).toBeGreaterThan(179);
    await db.query("update private.edit_sessions set expires_at = now() + interval '3 days' where token_hash = encode(extensions.digest($1, 'sha256'), 'hex')", [r.token]);
    expect(await check(r.token!)).toBe("owner");
    expect(days(await expiry(r.token!))).toBeGreaterThan(179);
  });

  it("ends a login that is not remembered after 12 hours and does not extend it", async () => {
    const r = await login(PIN, false);
    expect(r.remember).toBe(false);
    const d = days(await expiry(r.token!));
    expect(d).toBeGreaterThan(0.49);
    expect(d).toBeLessThan(0.51);
    expect(await check(r.token!)).toBe("owner");
    expect(days(await expiry(r.token!))).toBeLessThan(0.51);
  });

  it("rejects an expired session", async () => {
    const r = await login(PIN, true);
    await db.query("update private.edit_sessions set expires_at = now() - interval '1 minute' where token_hash = encode(extensions.digest($1, 'sha256'), 'hex')", [r.token]);
    expect(await check(r.token!)).toBeNull();
  });

  it("keeps sessions made before this change working and gives them an expiry", async () => {
    const r = await login(PIN, true);
    await db.query("update private.edit_sessions set expires_at = null where token_hash = encode(extensions.digest($1, 'sha256'), 'hex')", [r.token]);
    expect(await check(r.token!)).toBe("owner");
    expect(days(await expiry(r.token!))).toBeGreaterThan(179);
  });

  it("logs every device out when the PIN changes", async () => {
    const r = await login(PIN, true);
    await setPin(db, PIN);
    expect(await check(r.token!)).toBeNull();
  });

  it("ends the session on logout", async () => {
    const r = await login(PIN, true);
    await asVisitor({ "x-edit-token": r.token! }, () => db.query("select logout_edit()"));
    expect(await check(r.token!)).toBeNull();
  });
});

describe("PIN guessing", () => {
  it("locks one IP after 5 wrong PINs, even for the right PIN", async () => {
    for (let i = 0; i < 5; i++) expect((await login("000000", true, "1.1.1.1")).ok).toBe(false);
    const r = await login(PIN, true, "1.1.1.1");
    expect(r.ok).toBe(false);
    expect(r.error).toContain("15 นาที");
    expect((await login(PIN, true, "2.2.2.2")).ok).toBe(true);
  });

  it("locks everyone after 20 wrong PINs in an hour from many IPs", async () => {
    for (let i = 0; i < 20; i++) expect((await login("000000", true, `9.9.9.${i}`)).ok).toBe(false);
    const r = await login(PIN, true, "8.8.8.8");
    expect(r.ok).toBe(false);
    expect(r.error).toContain("1 ชั่วโมง");
    await db.exec("update private.pin_failures set at = now() - interval '61 minutes'");
    expect((await login(PIN, true, "8.8.8.8")).ok).toBe(true);
  });

  it("still lets the Claude connector log in with the old function", async () => {
    const r = await asVisitor({}, () => one<LoginResult>("select login_edit($1, 'claude-duet') as r", [PIN]));
    expect(r.ok).toBe(true);
    expect(await check(r.token!)).toBe("claude-duet");
  });

  it("hides the PIN hash and sessions from visitors", async () => {
    await expect(asVisitor({}, () => db.query("select * from private.edit_pin"))).rejects.toThrow();
    await expect(asVisitor({}, () => db.query("select private.pin_login('1', 'x', true)"))).rejects.toThrow();
  });
});
