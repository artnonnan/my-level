import { describe, expect, it } from "vitest";
import { migrate, supabaseLikeDb } from "./pg";
// @ts-expect-error plain JS module shared with scripts/verify-lock.mjs
import { lockChecks } from "../scripts/lock-checks.mjs";

describe("production lock checks (scripts/verify-lock.mjs)", () => {
  it("all pass on a freshly migrated database", async () => {
    const db = await supabaseLikeDb();
    await migrate(db);
    const { results } = await lockChecks((sql: string) => db.query(sql));
    expect(results.filter((r: { ok: boolean }) => !r.ok)).toEqual([]);
    expect(results.length).toBeGreaterThan(10);
  });
});
