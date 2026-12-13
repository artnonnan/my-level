import { dayIndex, weekIndex } from "./leveling";
import { streakNow, type Step } from "./trace";
import type { ActivityType, Track } from "./types";

export type HeatDay = { date: string; xp: number; count: number; level: 0 | 1 | 2 | 3 | 4; future: boolean };

function isoFromDay(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

/** XP and entry count per day. */
export function dailyTotals(steps: Step[]): Map<string, { xp: number; count: number }> {
  const m = new Map<string, { xp: number; count: number }>();
  for (const s of steps) {
    const d = m.get(s.date) ?? { xp: 0, count: 0 };
    d.xp += s.total;
    d.count += 1;
    m.set(s.date, d);
  }
  return m;
}

/**
 * A GitHub-style grid: one column per week (Monday first), `weeks` columns ending with the week of `todayDate`.
 * Shades follow each day's rank among the active days shown, so one huge day does not wash out the rest.
 */
export function heatmap(steps: Step[], todayDate: string, weeks = 26): HeatDay[][] {
  const totals = dailyTotals(steps);
  const end = dayIndex(todayDate);
  const thisMonday = end - ((end + 3) % 7);
  const start = thisMonday - (weeks - 1) * 7;
  const shown: number[] = [];
  for (let d = start; d <= end; d++) {
    const xp = totals.get(isoFromDay(d))?.xp ?? 0;
    if (xp > 0) shown.push(xp);
  }
  shown.sort((a, b) => a - b);
  const rank = (xp: number) => {
    let lo = 0;
    let hi = shown.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (shown[mid] <= xp) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const shade = (xp: number): HeatDay["level"] =>
    xp <= 0 ? 0 : (Math.min(4, Math.max(1, Math.ceil((4 * rank(xp)) / shown.length))) as HeatDay["level"]);

  const cols: HeatDay[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatDay[] = [];
    for (let i = 0; i < 7; i++) {
      const d = start + w * 7 + i;
      const date = isoFromDay(d);
      const t = totals.get(date);
      col.push({ date, xp: t?.xp ?? 0, count: t?.count ?? 0, level: d > end ? 0 : shade(t?.xp ?? 0), future: d > end });
    }
    cols.push(col);
  }
  return cols;
}

export type WeekSummary = {
  xp: number;
  lastXp: number;
  entries: number;
  activeDays: number;
  topTrackId: string | null;
  dayStreak: { current: number; best: number };
  weekStreak: { current: number; best: number };
};

/** This week (Monday to today) compared with the whole of last week. `tracks` picks top-level tracks for the "top track". */
export function weekSummary(steps: Step[], tracks: Track[], todayDate: string): WeekSummary {
  const wk = weekIndex(todayDate);
  const top = new Set(tracks.filter((t) => !t.parent_id).map((t) => t.id));
  let xp = 0;
  let lastXp = 0;
  let entries = 0;
  const days = new Set<string>();
  const byTrack = new Map<string, number>();
  for (const s of steps) {
    const w = weekIndex(s.date);
    if (w === wk && s.date <= todayDate) {
      xp += s.total;
      entries += 1;
      days.add(s.date);
      for (const [id, v] of Object.entries(s.gained)) if (top.has(id)) byTrack.set(id, (byTrack.get(id) ?? 0) + v);
    } else if (w === wk - 1) lastXp += s.total;
  }
  let topTrackId: string | null = null;
  for (const [id, v] of byTrack) if (!topTrackId || v > (byTrack.get(topTrackId) ?? 0)) topTrackId = id;
  const dates = steps.map((s) => s.date).filter((d) => d <= todayDate);
  return {
    xp,
    lastXp,
    entries,
    activeDays: days.size,
    topTrackId,
    dayStreak: streakNow(dates, "day", todayDate),
    weekStreak: streakNow(dates, "week", todayDate),
  };
}

/** The activity types worth one-tap logging: most used in the last 60 days, then the usual order. */
export function quickTypes(steps: Step[], types: ActivityType[], todayDate: string, limit = 6): ActivityType[] {
  const active = types.filter((t) => !t.archived);
  const since = dayIndex(todayDate) - 60;
  const uses = new Map<string, { n: number; last: number }>();
  for (const s of steps) {
    const d = dayIndex(s.date);
    if (d < since) continue;
    const u = uses.get(s.typeId) ?? { n: 0, last: 0 };
    u.n += 1;
    u.last = Math.max(u.last, d);
    uses.set(s.typeId, u);
  }
  const used = active
    .filter((t) => uses.has(t.id))
    .sort((a, b) => uses.get(b.id)!.n - uses.get(a.id)!.n || uses.get(b.id)!.last - uses.get(a.id)!.last);
  const rest = active.filter((t) => !uses.has(t.id) && t.repeatable).sort((a, b) => a.sort_order - b.sort_order);
  return [...used, ...rest].slice(0, limit);
}
