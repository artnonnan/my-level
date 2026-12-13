"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { EntryCard } from "@/components/EntryCard";
import { GeoMap } from "@/components/GeoMap";
import { QuickLog, WeekAndHeatmap } from "@/components/Insights";
import { RadarStats } from "@/components/RadarStats";
import { TimeMachine } from "@/components/TimeMachine";
import { XpBar } from "@/components/XpBar";
import { Card, Empty, SectionTitle, fmtNum } from "@/components/ui";
import { childrenOf, levelFromXp, topTracks } from "@/lib/leveling";
import { useStore } from "@/lib/store";
import { stateAtIndex } from "@/lib/trace";

export default function CharacterSheet() {
  const s = useStore();
  const router = useRouter();
  const h = s.history!;
  const data = s.data!;
  const [index, setIndex] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ id: number; level: number } | null>(null);
  const view = useMemo(() => stateAtIndex(h, index ?? h.steps.length - 1), [h, index]);
  const top = topTracks(data.tracks);
  const provinces = data.places.filter((p) => p.kind === "province");
  const visitedProvinces = provinces.filter((p) => view.places.has(p.code)).length;
  const recent = h.steps.slice(0, view.index + 1).slice(-6).reverse();
  const unlocked = h.unlocks.filter((u) => view.unlocked.has(u.achievementId)).slice(-8).reverse();
  const freshPlaces = index !== null && view.index >= 0 ? new Set(h.steps[view.index].newPlaces) : undefined;

  const onLevelUp = useCallback((level: number) => {
    setFlash({ id: Date.now(), level });
    setTimeout(() => setFlash((f) => (f && Date.now() - f.id > 1200 ? null : f)), 1300);
  }, []);

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-gold/60 bg-panel text-4xl shadow-lg shadow-gold/10">
            {data.settings.avatar_url ? <img src={data.settings.avatar_url} alt="" className="size-full object-cover" /> : "🧙"}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-bold">{data.settings.display_name}</div>
            {data.settings.tagline && <div className="text-sm text-muted">{data.settings.tagline}</div>}
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
              <span>📜 {view.index + 1} รายการ</span>
              <span>🏅 {view.unlocked.size} badge</span>
              <span>📍 {visitedProvinces}/77 จังหวัด</span>
              <span>✨ {fmtNum(view.xp.overall)} XP</span>
            </div>
          </div>
          <Link href="/journey" className="text-center" title="ดูเส้นทางว่ามาถึงตรงนี้ได้ยังไง">
            <div className="text-[10px] text-muted">LEVEL</div>
            <div key={view.levels.overall} className="pop pixel text-5xl text-gold glow-gold">
              {view.levels.overall}
            </div>
          </Link>
        </div>
        <div className="relative mt-4">
          <XpBar xp={view.xp.overall} curve={h.curve} size="lg" />
        </div>
      </Card>

      <QuickLog />

      <WeekAndHeatmap />

      <TimeMachine history={h} index={index} onChange={setIndex} onLevelUp={onLevelUp} />

      {flash && (
        <div key={flash.id} className="pop pointer-events-none fixed top-24 left-1/2 z-40 -translate-x-1/2 rounded-full border border-gold bg-panel px-5 py-2 shadow-xl">
          <span className="pixel text-xs text-gold">LEVEL UP! {flash.level}</span>
        </div>
      )}

      {h.steps.length === 0 && (
        <Empty>
          ยังไม่มีรายการ · กดปุ่ม + มุมขวาล่างเพื่อเพิ่มรายการแรก
        </Empty>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card>
          <SectionTitle>Stats</SectionTitle>
          <RadarStats tracks={top} levels={view.levels.tracks} onPick={(t) => router.push(`/t/${t.slug}`)} />
        </Card>
        <div className="grid gap-3 sm:grid-cols-2">
          {top.map((t) => {
            const kids = childrenOf(data.tracks, t.id);
            const xp = view.xp.tracks[t.id] ?? 0;
            return (
              <Link key={t.id} href={`/t/${t.slug}`} className="group rounded-2xl border border-line bg-card/70 p-3 transition hover:border-accent/60">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{t.icon}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                  <span className="pixel text-xs" style={{ color: t.color }}>
                    Lv.{levelFromXp(xp, h.curve)}
                  </span>
                </div>
                <div className="mt-2">
                  <XpBar xp={xp} curve={h.curve} color={t.color} size="sm" showNumbers={false} />
                </div>
                {kids.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
                    {kids.map((k) => (
                      <span key={k.id}>
                        {k.icon} {k.name} <span style={{ color: k.color }}>Lv.{levelFromXp(view.xp.tracks[k.id] ?? 0, h.curve)}</span>
                      </span>
                    ))}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <SectionTitle right={<Link href="/log" className="text-xs text-accent">ดูทั้งหมด →</Link>}>
            {index === null ? "ล่าสุด" : "ณ ช่วงเวลานั้น"}
          </SectionTitle>
          <div className="space-y-2">
            {recent.map((st) => (
              <EntryCard key={st.entryId} step={st} />
            ))}
            {!recent.length && <div className="text-sm text-muted">—</div>}
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <SectionTitle right={<Link href="/map" className="text-xs text-accent">แผนที่ →</Link>}>
              นักสำรวจ · {visitedProvinces}/77
            </SectionTitle>
            <div className="mx-auto max-w-[220px]">
              <GeoMap kind="thailand" counts={view.places} fresh={freshPlaces} />
            </div>
          </Card>
          <Card>
            <SectionTitle right={<Link href="/achievements" className="text-xs text-accent">ทั้งหมด →</Link>}>Badge ล่าสุด</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {unlocked.map((u) => {
                const a = data.achievements.find((x) => x.id === u.achievementId);
                return (
                  <span key={u.achievementId} className="pop rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-sm" title={a?.description}>
                    {a?.icon} {a?.name}
                  </span>
                );
              })}
              {!unlocked.length && <span className="text-sm text-muted">ยังไม่มี</span>}
            </div>
          </Card>
        </div>
      </div>
      <p className="pt-2 text-center text-[11px] text-muted">
        ⭐ Level รวมคิดจาก XP ทุกสายรวมกัน · กติกาปัจจุบัน base {h.curve.base} ({h.curve.growth})
      </p>
    </div>
  );
}
