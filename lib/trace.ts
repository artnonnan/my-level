import { ancestorsOf, currentCurve, curveAt, levelFromXp, periodIndex, sumXp, topTracks, xpForLevel, type CurveRule } from "./leveling";
import type { Achievement, ActivityType, Curve, LedgerRow, Place, Rule, Track } from "./types";

export const OVERALL = "overall";

export type Levels = { overall: number; tracks: Record<string, number> };
export type XpState = { overall: number; tracks: Record<string, number> };

export type Step = {
  index: number;
  entryId: string;
  date: string;
  typeId: string;
  private: boolean;
  pr: boolean;
  gained: Record<string, number>;
  total: number;
  places: string[];
  newPlaces: string[];
  before: XpState;
  after: XpState;
  levelBefore: Levels;
  levelAfter: Levels;
  levelThen: number;
  unlocked: string[];
};

export type LevelUp = { scope: string; level: number; stepIndex: number; entryId: string; date: string };
export type Unlock = { achievementId: string; stepIndex: number; entryId: string; date: string };
export type FirstVisit = { code: string; stepIndex: number; entryId: string; date: string };
export type CurveEvent = { curve: Curve; stepIndex: number };

export type Ctx = {
  tracks: Track[];
  types: ActivityType[];
  places: Place[];
  typeIdBySlug: Map<string, string>;
  trackIdBySlug: Map<string, string>;
};

type StreakTracker = { last: number | null; run: number; best: number };

export type Acc = {
  count: number;
  countByType: Map<string, number>;
  countByTrack: Map<string, number>;
  sumByType: Map<string, number>;
  places: Map<string, number>;
  pr: number;
  endorsed: number;
  levels: Levels;
  streaks: Map<string, StreakTracker>;
};

export type History = {
  steps: Step[];
  levelUps: LevelUp[];
  unlocks: Unlock[];
  firstVisits: FirstVisit[];
  curveEvents: CurveEvent[];
  curve: Curve;
  ctx: Ctx;
  acc: Acc;
};

export type HistoryInput = {
  ledger: LedgerRow[];
  tracks: Track[];
  types: ActivityType[];
  places: Place[];
  achievements: Achievement[];
  curves: Curve[];
};

export function makeCtx(tracks: Track[], types: ActivityType[], places: Place[]): Ctx {
  return {
    tracks,
    types,
    places,
    typeIdBySlug: new Map(types.map((t) => [t.slug, t.id])),
    trackIdBySlug: new Map(tracks.map((t) => [t.slug, t.id])),
  };
}

export function emptyAcc(tracks: Track[]): Acc {
  const tl: Record<string, number> = {};
  for (const t of tracks) tl[t.id] = 1;
  return {
    count: 0,
    countByType: new Map(),
    countByTrack: new Map(),
    sumByType: new Map(),
    places: new Map(),
    pr: 0,
    endorsed: 0,
    levels: { overall: 1, tracks: tl },
    streaks: new Map(),
  };
}

function ids(slugs: string[] | undefined, map: Map<string, string>): string[] {
  return (slugs ?? []).map((s) => map.get(s)).filter((x): x is string => !!x);
}

export function placeTargets(rule: Extract<Rule, { kind: "places" }>, places: Place[]): string[] {
  const exclude = new Set(rule.exclude ?? []);
  if (rule.codes?.length) return rule.codes.filter((c) => !exclude.has(c));
  return places
    .filter((p) => (!rule.place_kind || p.kind === rule.place_kind) && (!rule.region || p.region === rule.region) && !exclude.has(p.code))
    .map((p) => p.code);
}

export function ruleProgress(rule: Rule, acc: Acc, ctx: Ctx, key: string): { value: number; target: number } {
  switch (rule.kind) {
    case "count": {
      const typeIds = ids(rule.types, ctx.typeIdBySlug);
      const trackIds = ids(rule.tracks, ctx.trackIdBySlug);
      if (rule.types?.length && !typeIds.length) return { value: 0, target: rule.min };
      if (rule.tracks?.length && !trackIds.length) return { value: 0, target: rule.min };
      let value = acc.count;
      if (typeIds.length) value = typeIds.reduce((s, id) => s + (acc.countByType.get(id) ?? 0), 0);
      if (trackIds.length) value = Math.max(...trackIds.map((id) => acc.countByTrack.get(id) ?? 0));
      return { value, target: rule.min };
    }
    case "sum": {
      const typeIds = ids(rule.types, ctx.typeIdBySlug);
      return { value: typeIds.reduce((s, id) => s + (acc.sumByType.get(id) ?? 0), 0), target: rule.min };
    }
    case "streak":
      return { value: acc.streaks.get(key)?.best ?? 0, target: rule.min };
    case "places": {
      const targets = placeTargets(rule, ctx.places);
      const value = targets.filter((c) => acc.places.has(c)).length;
      return { value, target: rule.min ?? targets.length };
    }
    case "level":
      return { value: acc.levels.overall, target: rule.min };
    case "track_level": {
      const id = ctx.trackIdBySlug.get(rule.track);
      return { value: id ? acc.levels.tracks[id] ?? 1 : 0, target: rule.min };
    }
    case "all_tracks_level": {
      const top = topTracks(ctx.tracks);
      if (!top.length) return { value: 0, target: rule.min };
      return { value: Math.min(...top.map((t) => acc.levels.tracks[t.id] ?? 1)), target: rule.min };
    }
    case "pr":
      return { value: acc.pr, target: rule.min };
    case "endorsed":
      return { value: acc.endorsed, target: rule.min };
    default:
      return { value: 0, target: 1 };
  }
}

export function isUnlocked(rule: Rule, acc: Acc, ctx: Ctx, key: string): boolean {
  const { value, target } = ruleProgress(rule, acc, ctx, key);
  return target > 0 && value >= target;
}

function levelsOf(xp: XpState, tracks: Track[], curve: CurveRule): Levels {
  const out: Record<string, number> = {};
  for (const t of tracks) out[t.id] = levelFromXp(xp.tracks[t.id] ?? 0, curve);
  return { overall: levelFromXp(xp.overall, curve), tracks: out };
}

export function buildHistory(input: HistoryInput): History {
  const { tracks, types, places, achievements, curves } = input;
  const ctx = makeCtx(tracks, types, places);
  const curve = currentCurve(curves);
  const ledger = [...input.ledger].sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at));
  const ancestors = new Map(tracks.map((t) => [t.id, ancestorsOf(tracks, t.id)]));
  const active = achievements.filter((a) => !a.archived);
  const acc = emptyAcc(tracks);

  const steps: Step[] = [];
  const levelUps: LevelUp[] = [];
  const unlocks: Unlock[] = [];
  const firstVisits: FirstVisit[] = [];
  const unlocked = new Set<string>();

  let xp: XpState = { overall: 0, tracks: Object.fromEntries(tracks.map((t) => [t.id, 0])) };
  let levels = levelsOf(xp, tracks, curve);

  for (const a of active) if (isUnlocked(a.rule, acc, ctx, a.id)) unlocked.add(a.id);

  ledger.forEach((row, index) => {
    const gained = Object.fromEntries(Object.entries(row.xp ?? {}).map(([k, v]) => [k, Number(v)]));
    const total = sumXp(gained);
    const nextTracks = { ...xp.tracks };
    const touched = new Set<string>();
    for (const [trackId, v] of Object.entries(gained)) {
      nextTracks[trackId] = (nextTracks[trackId] ?? 0) + v;
      touched.add(trackId);
      for (const a of ancestors.get(trackId) ?? []) {
        nextTracks[a] = (nextTracks[a] ?? 0) + v;
        touched.add(a);
      }
    }
    const after: XpState = { overall: xp.overall + total, tracks: nextTracks };
    const levelAfter = levelsOf(after, tracks, curve);

    acc.count += 1;
    acc.countByType.set(row.type_id, (acc.countByType.get(row.type_id) ?? 0) + 1);
    for (const t of touched) acc.countByTrack.set(t, (acc.countByTrack.get(t) ?? 0) + 1);
    if (row.amount != null) acc.sumByType.set(row.type_id, (acc.sumByType.get(row.type_id) ?? 0) + Number(row.amount));
    if (row.pr) acc.pr += 1;
    if (row.endorsed) acc.endorsed += 1;
    const newPlaces: string[] = [];
    for (const code of row.places ?? []) {
      if (!acc.places.has(code)) {
        newPlaces.push(code);
        firstVisits.push({ code, stepIndex: index, entryId: row.id, date: row.date });
      }
      acc.places.set(code, (acc.places.get(code) ?? 0) + 1);
    }
    acc.levels = levelAfter;
    for (const a of active) {
      if (a.rule.kind !== "streak") continue;
      const typeIds = ids(a.rule.types, ctx.typeIdBySlug);
      if (!typeIds.includes(row.type_id)) continue;
      const p = periodIndex(row.date, a.rule.period);
      const s = acc.streaks.get(a.id) ?? { last: null, run: 0, best: 0 };
      if (s.last === p) continue;
      s.run = s.last !== null && p === s.last + 1 ? s.run + 1 : 1;
      s.last = p;
      s.best = Math.max(s.best, s.run);
      acc.streaks.set(a.id, s);
    }

    const stepUnlocked: string[] = [];
    for (const a of active) {
      if (unlocked.has(a.id)) continue;
      if (isUnlocked(a.rule, acc, ctx, a.id)) {
        unlocked.add(a.id);
        stepUnlocked.push(a.id);
        unlocks.push({ achievementId: a.id, stepIndex: index, entryId: row.id, date: row.date });
      }
    }

    for (let l = levels.overall + 1; l <= levelAfter.overall; l++) {
      levelUps.push({ scope: OVERALL, level: l, stepIndex: index, entryId: row.id, date: row.date });
    }
    for (const t of tracks) {
      for (let l = (levels.tracks[t.id] ?? 1) + 1; l <= (levelAfter.tracks[t.id] ?? 1); l++) {
        levelUps.push({ scope: t.id, level: l, stepIndex: index, entryId: row.id, date: row.date });
      }
    }

    steps.push({
      index,
      entryId: row.id,
      date: row.date,
      typeId: row.type_id,
      private: row.private,
      pr: row.pr,
      gained,
      total,
      places: row.places ?? [],
      newPlaces,
      before: xp,
      after,
      levelBefore: levels,
      levelAfter,
      levelThen: levelFromXp(after.overall, curveAt(curves, row.date)),
      unlocked: stepUnlocked,
    });
    xp = after;
    levels = levelAfter;
  });

  const sortedCurves = [...curves].sort((a, b) => a.effective_from.localeCompare(b.effective_from) || a.id - b.id);
  const curveEvents: CurveEvent[] = sortedCurves.slice(1).map((c) => {
    const i = steps.findIndex((s) => s.date >= c.effective_from);
    return { curve: c, stepIndex: i < 0 ? steps.length : i };
  });

  return { steps, levelUps, unlocks, firstVisits, curveEvents, curve, ctx, acc };
}

export type StateAt = {
  index: number;
  date: string | null;
  xp: XpState;
  levels: Levels;
  places: Map<string, number>;
  unlocked: Set<string>;
};

export function stateAtIndex(h: History, index: number): StateAt {
  const zeroTracks = Object.fromEntries(h.ctx.tracks.map((t) => [t.id, 0]));
  const zeroLevels = Object.fromEntries(h.ctx.tracks.map((t) => [t.id, 1]));
  const places = new Map<string, number>();
  const unlocked = new Set<string>();
  if (index < 0 || !h.steps.length) {
    return { index: -1, date: null, xp: { overall: 0, tracks: zeroTracks }, levels: { overall: 1, tracks: zeroLevels }, places, unlocked };
  }
  const last = Math.min(index, h.steps.length - 1);
  for (let i = 0; i <= last; i++) {
    for (const c of h.steps[i].places) places.set(c, (places.get(c) ?? 0) + 1);
    for (const a of h.steps[i].unlocked) unlocked.add(a);
  }
  const s = h.steps[last];
  return { index: last, date: s.date, xp: s.after, levels: s.levelAfter, places, unlocked };
}

export function indexAtDate(h: History, date: string): number {
  let idx = -1;
  for (const s of h.steps) {
    if (s.date <= date) idx = s.index;
    else break;
  }
  return idx;
}

export function stateAt(h: History, date: string): StateAt {
  return stateAtIndex(h, indexAtDate(h, date));
}

export function scopeXp(state: XpState, scope: string): number {
  return scope === OVERALL ? state.overall : state.tracks[scope] ?? 0;
}

export function scopeLevel(levels: Levels, scope: string): number {
  return scope === OVERALL ? levels.overall : levels.tracks[scope] ?? 1;
}

export function levelUpsFor(h: History, scope: string): LevelUp[] {
  return h.levelUps.filter((l) => l.scope === scope);
}

export type Contribution = { stepIndex: number; entryId: string; xp: number };

export function contributions(h: History, scope: string, level: number): Contribution[] {
  const lo = xpForLevel(level, h.curve);
  const hi = xpForLevel(level + 1, h.curve);
  const out: Contribution[] = [];
  for (const s of h.steps) {
    const b = scopeXp(s.before, scope);
    const a = scopeXp(s.after, scope);
    const overlap = Math.min(a, hi) - Math.max(b, lo);
    if (overlap > 0) out.push({ stepIndex: s.index, entryId: s.entryId, xp: overlap });
  }
  return out.sort((x, y) => y.xp - x.xp || x.stepIndex - y.stepIndex);
}

export type Band = {
  scope: string;
  level: number;
  reached: LevelUp | null;
  left: LevelUp | null;
  lo: number;
  hi: number;
  contributions: Contribution[];
  days: number | null;
  current: boolean;
};

export function band(h: History, scope: string, level: number): Band {
  const ups = levelUpsFor(h, scope);
  const reached = ups.find((u) => u.level === level) ?? null;
  const left = ups.find((u) => u.level === level + 1) ?? null;
  const startDate = reached?.date ?? h.steps[0]?.date ?? null;
  const endDate = left?.date ?? null;
  const days = startDate && endDate ? Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86_400_000) : null;
  const finalLevel = scopeLevel(h.steps.at(-1)?.levelAfter ?? { overall: 1, tracks: {} }, scope);
  return {
    scope,
    level,
    reached,
    left,
    lo: xpForLevel(level, h.curve),
    hi: xpForLevel(level + 1, h.curve),
    contributions: contributions(h, scope, level),
    days,
    current: level === finalLevel,
  };
}

export type Impact = { scope: string; before: number; after: number; xp: number };

export function impactOf(h: History, entryId: string): { step: Step; impacts: Impact[] } | null {
  const step = h.steps.find((s) => s.entryId === entryId);
  if (!step) return null;
  const impacts: Impact[] = [];
  if (step.levelAfter.overall > step.levelBefore.overall || step.total) {
    impacts.push({ scope: OVERALL, before: step.levelBefore.overall, after: step.levelAfter.overall, xp: step.total });
  }
  for (const t of h.ctx.tracks) {
    const xp = (step.after.tracks[t.id] ?? 0) - (step.before.tracks[t.id] ?? 0);
    if (!xp) continue;
    impacts.push({ scope: t.id, before: step.levelBefore.tracks[t.id] ?? 1, after: step.levelAfter.tracks[t.id] ?? 1, xp });
  }
  return { step, impacts };
}

export function streakNow(dates: string[], period: "day" | "week", todayDate: string): { current: number; best: number } {
  const ps = [...new Set(dates.map((d) => periodIndex(d, period)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const p of ps) {
    run = prev !== null && p === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = p;
  }
  const now = periodIndex(todayDate, period);
  const current = prev !== null && prev >= now - 1 ? run : 0;
  return { current, best };
}
