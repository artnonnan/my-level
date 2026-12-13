import type { ActivityType, Track } from "./types";

export const ENDORSE_MULTIPLIER = 1.5;

export type XpInput = {
  amount: number | null;
  pr: boolean;
  endorsed: boolean;
  places: string[];
  visitedBefore: Set<string>;
};

export type XpBreakdown = { label: string; xp: number }[];

export function suggestXp(type: ActivityType, input: XpInput): { total: number; breakdown: XpBreakdown } {
  const breakdown: XpBreakdown = [];
  if (type.default_xp) breakdown.push({ label: "พื้นฐาน", xp: type.default_xp });
  if (type.unit && type.xp_per_unit && input.amount) {
    breakdown.push({ label: `${input.amount} ${type.unit} × ${type.xp_per_unit}`, xp: Math.round(input.amount * type.xp_per_unit) });
  }
  if (input.pr && type.pr_bonus) breakdown.push({ label: "🏆 PR", xp: type.pr_bonus });
  if (type.uses_places) {
    const fresh = input.places.filter((p) => !input.visitedBefore.has(p)).length;
    const again = input.places.length - fresh;
    if (fresh) breakdown.push({ label: `ที่ใหม่ ${fresh} แห่ง`, xp: fresh * type.first_visit_xp });
    if (again) breakdown.push({ label: `ไปซ้ำ ${again} แห่ง`, xp: again * type.revisit_xp });
  }
  let total = breakdown.reduce((s, b) => s + b.xp, 0);
  if (input.endorsed) {
    const bonus = Math.round(total * (ENDORSE_MULTIPLIER - 1));
    if (bonus) breakdown.push({ label: `❤️ รับรอง ×${ENDORSE_MULTIPLIER}`, xp: bonus });
    total += bonus;
  }
  return { total, breakdown };
}

export function weightsToTrackIds(type: ActivityType, tracks: Track[]): Record<string, number> {
  const bySlug = new Map(tracks.map((t) => [t.slug, t]));
  const out: Record<string, number> = {};
  for (const [slug, w] of Object.entries(type.default_tracks ?? {})) {
    const t = bySlug.get(slug);
    if (t && w > 0) out[t.id] = (out[t.id] ?? 0) + w;
  }
  return out;
}

export function splitXp(total: number, weights: Record<string, number>): Record<string, number> {
  const ids = Object.keys(weights).filter((k) => weights[k] > 0);
  const sumW = ids.reduce((s, k) => s + weights[k], 0);
  if (!ids.length || sumW <= 0 || total === 0) return {};
  const raw = ids.map((k) => ({ k, exact: (total * weights[k]) / sumW }));
  const out: Record<string, number> = {};
  let assigned = 0;
  for (const r of raw) {
    out[r.k] = Math.floor(r.exact);
    assigned += out[r.k];
  }
  const rest = raw.sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)) || a.k.localeCompare(b.k));
  for (let i = 0; i < total - assigned; i++) out[rest[i % rest.length].k] += 1;
  for (const k of Object.keys(out)) if (out[k] === 0) delete out[k];
  return out;
}
