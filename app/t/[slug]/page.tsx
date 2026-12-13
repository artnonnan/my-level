"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { EntryCard } from "@/components/EntryCard";
import { WhyThisLevel } from "@/components/WhyThisLevel";
import { XpBar } from "@/components/XpBar";
import { Card, Empty, SectionTitle, fmtDate } from "@/components/ui";
import { ancestorsOf, childrenOf, levelFromXp } from "@/lib/leveling";
import { useStore } from "@/lib/store";
import { levelUpsFor, ruleProgress } from "@/lib/trace";

export default function TrackPage() {
  const { slug } = useParams<{ slug: string }>();
  const s = useStore();
  const h = s.history!;
  const data = s.data!;
  const track = data.tracks.find((t) => t.slug === slug);
  if (!track) return <Empty>ไม่พบสายนี้</Empty>;

  const parent = track.parent_id ? s.trackById.get(track.parent_id) : null;
  const kids = childrenOf(data.tracks, track.id);
  const final = h.steps.at(-1)?.after ?? { overall: 0, tracks: {} };
  const xp = final.tracks[track.id] ?? 0;
  const level = levelFromXp(xp, h.curve);
  const inScope = (id: string) => id === track.id || ancestorsOf(data.tracks, id).includes(track.id);
  const steps = h.steps.filter((st) => Object.keys(st.gained).some(inScope)).reverse();
  const ups = levelUpsFor(h, track.id).slice().reverse();
  const related = data.achievements.filter((a) => {
    if (a.archived) return false;
    const r = a.rule;
    if (r.kind === "track_level") return r.track === track.slug;
    if (r.kind === "count" && r.tracks) return r.tracks.includes(track.slug);
    const types = "types" in r && r.types ? r.types : [];
    return types.some((t) => {
      const ty = data.types.find((x) => x.slug === t);
      return ty && Object.keys(ty.default_tracks).some((sl) => {
        const tr = data.tracks.find((x) => x.slug === sl);
        return tr && inScope(tr.id);
      });
    });
  });
  const unlockedIds = new Set(h.unlocks.map((u) => u.achievementId));

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full blur-3xl" style={{ background: `${track.color}33` }} />
        <div className="relative flex items-center gap-4">
          <div className="text-5xl">{track.icon}</div>
          <div className="min-w-0 flex-1">
            {parent && (
              <Link href={`/t/${parent.slug}`} className="text-xs text-muted hover:text-ink">
                {parent.icon} {parent.name} ›
              </Link>
            )}
            <h1 className="text-2xl font-bold">{track.name}</h1>
            {track.description && <p className="text-sm text-muted">{track.description}</p>}
          </div>
          <button onClick={() => s.open({ kind: "level", scope: track.id, level })} className="text-center" title="ดูว่า Level นี้มาจากอะไร">
            <div className="text-[10px] text-muted">LEVEL</div>
            <div className="pixel text-4xl" style={{ color: track.color }}>
              {level}
            </div>
          </button>
        </div>
        <div className="relative mt-4">
          <XpBar xp={xp} curve={h.curve} color={track.color} size="lg" />
        </div>
        {kids.length > 0 && (
          <div className="relative mt-4 grid gap-2 sm:grid-cols-3">
            {kids.map((k) => (
              <Link key={k.id} href={`/t/${k.slug}`} className="rounded-xl border border-line bg-panel/70 p-2.5 hover:border-accent/60">
                <div className="flex items-center gap-1.5 text-sm">
                  <span>{k.icon}</span>
                  <span className="min-w-0 flex-1 truncate">{k.name}</span>
                  <span className="pixel text-[10px]" style={{ color: k.color }}>
                    Lv.{levelFromXp(final.tracks[k.id] ?? 0, h.curve)}
                  </span>
                </div>
                <div className="mt-1.5">
                  <XpBar xp={final.tracks[k.id] ?? 0} curve={h.curve} color={k.color} size="sm" showNumbers={false} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <WhyThisLevel scope={track.id} />
        <Card>
          <SectionTitle>📈 Level up ในสายนี้</SectionTitle>
          <div className="space-y-1">
            {ups.map((u) => {
              const e = s.entryById.get(u.entryId);
              return (
                <button
                  key={u.level}
                  onClick={() => s.open({ kind: "level", scope: track.id, level: u.level })}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-panel"
                >
                  <span className="pixel w-12 text-[10px]" style={{ color: track.color }}>
                    Lv.{u.level}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{e ? e.title : <span className="text-muted">🔒 รายการส่วนตัว</span>}</span>
                  <span className="text-[11px] text-muted">{fmtDate(u.date)}</span>
                </button>
              );
            })}
            {!ups.length && <p className="text-sm text-muted">ยังไม่เคย Level up</p>}
          </div>
          {related.length > 0 && (
            <>
              <div className="mt-4 mb-2 text-xs text-muted">Badge ที่เกี่ยวข้อง</div>
              <div className="flex flex-wrap gap-1.5">
                {related.map((a) => {
                  const done = unlockedIds.has(a.id);
                  const p = ruleProgress(a.rule, h.acc, h.ctx, a.id);
                  return (
                    <span
                      key={a.id}
                      title={a.description}
                      className={`rounded-full border px-2.5 py-1 text-xs ${done ? "border-gold/50 bg-gold/10" : "border-line text-muted grayscale"}`}
                    >
                      {a.icon} {a.hidden && !done ? "???" : a.name}
                      {!done && ` ${Math.min(p.value, p.target)}/${p.target}`}
                    </span>
                  );
                })}
              </div>
            </>
          )}
        </Card>
      </div>

      <div>
        <SectionTitle>รายการในสายนี้ ({steps.length})</SectionTitle>
        <div className="space-y-2">
          {steps.map((st) => (
            <EntryCard key={st.entryId} step={st} />
          ))}
          {!steps.length && <Empty>ยังไม่มีรายการ</Empty>}
        </div>
      </div>
    </div>
  );
}
