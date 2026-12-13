import type { Curve, Track } from "./types";

export type CurveRule = Pick<Curve, "base" | "growth">;

export function xpForLevel(level: number, curve: CurveRule): number {
  const l = Math.max(1, Math.floor(level));
  if (curve.growth === "linear") return curve.base * (l - 1);
  return (curve.base * (l - 1) * l) / 2;
}

export function levelFromXp(xp: number, curve: CurveRule): number {
  if (xp <= 0) return 1;
  let level =
    curve.growth === "linear"
      ? Math.floor(xp / curve.base) + 1
      : Math.floor((1 + Math.sqrt(1 + (8 * xp) / curve.base)) / 2);
  while (xpForLevel(level + 1, curve) <= xp) level++;
  while (level > 1 && xpForLevel(level, curve) > xp) level--;
  return level;
}

export type Progress = { level: number; xp: number; floor: number; next: number; into: number; needed: number; pct: number };

export function progress(xp: number, curve: CurveRule): Progress {
  const level = levelFromXp(xp, curve);
  const floor = xpForLevel(level, curve);
  const next = xpForLevel(level + 1, curve);
  const into = xp - floor;
  const needed = next - floor;
  return { level, xp, floor, next, into, needed, pct: needed > 0 ? Math.min(1, into / needed) : 0 };
}

export function curveAt(curves: Curve[], date: string): Curve {
  const sorted = [...curves].sort((a, b) => a.effective_from.localeCompare(b.effective_from) || a.id - b.id);
  let current = sorted[0];
  for (const c of sorted) if (c.effective_from <= date) current = c;
  return current;
}

export function currentCurve(curves: Curve[]): Curve {
  return [...curves].sort((a, b) => a.effective_from.localeCompare(b.effective_from) || a.id - b.id).at(-1)!;
}

export function childrenOf(tracks: Track[], parentId: string | null, includeArchived = false): Track[] {
  return tracks
    .filter((t) => t.parent_id === parentId && (includeArchived || !t.archived))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

export function topTracks(tracks: Track[], includeArchived = false): Track[] {
  return childrenOf(tracks, null, includeArchived);
}

export function ancestorsOf(tracks: Track[], trackId: string): string[] {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const out: string[] = [];
  const seen = new Set<string>();
  let cur = byId.get(trackId)?.parent_id ?? null;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    out.push(cur);
    cur = byId.get(cur)?.parent_id ?? null;
  }
  return out;
}

export function rollup(tracks: Track[], direct: Record<string, number>): Record<string, number> {
  const total: Record<string, number> = {};
  for (const t of tracks) total[t.id] = 0;
  for (const [trackId, xp] of Object.entries(direct)) {
    total[trackId] = (total[trackId] ?? 0) + xp;
    for (const a of ancestorsOf(tracks, trackId)) total[a] = (total[a] ?? 0) + xp;
  }
  return total;
}

export function sumXp(xp: Record<string, number>): number {
  let s = 0;
  for (const v of Object.values(xp)) s += v;
  return s;
}

export function dayIndex(date: string): number {
  return Math.floor(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / 86_400_000);
}

export function weekIndex(date: string): number {
  return Math.floor((dayIndex(date) + 3) / 7);
}

export function periodIndex(date: string, period: "day" | "week"): number {
  return period === "day" ? dayIndex(date) : weekIndex(date);
}

export function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function daysBetween(a: string, b: string): number {
  return dayIndex(b) - dayIndex(a);
}
