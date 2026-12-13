import { describe, expect, it } from "vitest";
import { heatmap, quickTypes, weekSummary } from "@/lib/insights";
import type { Step } from "@/lib/trace";
import type { ActivityType, Track } from "@/lib/types";

const step = (date: string, total: number, typeId = "t1", gained: Record<string, number> = { a: total }) => ({ date, total, typeId, gained }) as unknown as Step;
const tracks = [{ id: "a", parent_id: null }, { id: "b", parent_id: null }, { id: "a1", parent_id: "a" }] as Track[];
const type = (id: string, sort_order: number, repeatable = true, archived = false) => ({ id, sort_order, repeatable, archived }) as ActivityType;

describe("heatmap", () => {
  // 2026-12-13 is a Sunday, so its week starts on Monday 2026-12-07.
  const grid = heatmap([step("2026-12-07", 10), step("2026-12-07", 5), step("2026-12-10", 100), step("2026-06-01", 1)], "2026-12-13", 4);

  it("has one Monday-first column per week, ending with this week", () => {
    expect(grid).toHaveLength(4);
    expect(grid.every((c) => c.length === 7)).toBe(true);
    expect(grid[3][0].date).toBe("2026-12-07");
    expect(grid[3][6].date).toBe("2026-12-13");
    expect(grid[0][0].date).toBe("2026-11-16");
  });

  it("adds up a day's entries and shades the busiest day darkest", () => {
    const mon = grid[3][0];
    expect(mon).toMatchObject({ xp: 15, count: 2 });
    expect(grid[3][3].level).toBe(4);
    expect(mon.level).toBeGreaterThan(0);
    expect(grid[3][1].level).toBe(0);
  });

  it("marks days after today as future", () => {
    const g = heatmap([], "2026-12-09", 1);
    expect(g[0].map((d) => d.future)).toEqual([false, false, false, true, true, true, true]);
  });
});

describe("weekSummary", () => {
  it("compares this week with last week and finds the top track", () => {
    const steps = [
      step("2026-12-01", 40, "t1", { b: 40 }),
      step("2026-12-06", 60, "t1", { a: 60 }),
      step("2026-12-07", 30, "t1", { a: 10, a1: 10, b: 20 }),
      step("2026-12-12", 20, "t1", { a: 20 }),
      step("2026-12-13", 5, "t1", { b: 5 }),
    ];
    const w = weekSummary(steps, tracks, "2026-12-13");
    expect(w).toMatchObject({ xp: 55, lastXp: 100, entries: 3, activeDays: 3 });
    expect(w.topTrackId).toBe("a");
    expect(w.dayStreak).toEqual({ current: 2, best: 2 });
    expect(w.weekStreak.current).toBe(2);
  });
});

describe("quickTypes", () => {
  it("puts the most used recent types first, then repeatable ones in order", () => {
    const types = [type("x", 1), type("y", 2), type("z", 3, false), type("old", 4, true, true), type("w", 5)];
    const steps = [step("2026-12-01", 1, "y"), step("2026-12-02", 1, "y"), step("2026-12-03", 1, "w"), step("2026-01-01", 1, "x"), step("2026-12-05", 1, "old")];
    expect(quickTypes(steps, types, "2026-12-13", 3).map((t) => t.id)).toEqual(["y", "w", "x"]);
  });
});
