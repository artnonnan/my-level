"use client";

import { useMemo, useState } from "react";
import { heatmap, quickTypes, weekSummary, type HeatDay } from "@/lib/insights";
import { today } from "@/lib/leveling";
import { useStore } from "@/lib/store";
import { Card, SectionTitle, fmtDate, fmtNum } from "./ui";

const SHADES = ["bg-line/50", "bg-accent/30", "bg-accent/55", "bg-accent/80", "bg-gold"];
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** One-tap buttons for the activities logged most often lately. */
export function QuickLog() {
  const s = useStore();
  const h = s.history!;
  const types = useMemo(() => quickTypes(h.steps, s.data!.types, today()), [h, s.data]);
  if (!types.length) return null;
  return (
    <div>
      <div className="mb-1.5 text-xs text-muted">บันทึกด่วนวันนี้</div>
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {types.map((t) => (
          <button
            key={t.id}
            onClick={() => s.open({ kind: "form", entry: null, typeId: t.id })}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-card/80 px-3 py-2 text-sm transition hover:border-gold/60 active:scale-95"
          >
            <span className="text-lg leading-none">{t.icon}</span>
            <span>{t.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Delta({ now, before }: { now: number; before: number }) {
  if (before <= 0) return null;
  const pct = Math.round(((now - before) / before) * 100);
  const up = pct >= 0;
  return (
    <span className={`text-xs ${up ? "text-ok" : "text-muted"}`}>
      {up ? "▲" : "▼"} {Math.abs(pct)}% จากสัปดาห์ก่อน
    </span>
  );
}

/** This week's XP, streaks and a 26-week activity calendar. */
export function WeekAndHeatmap() {
  const s = useStore();
  const h = s.history!;
  const t = today();
  const week = useMemo(() => weekSummary(h.steps, s.data!.tracks, t), [h, s.data, t]);
  const grid = useMemo(() => heatmap(h.steps, t, 26), [h, t]);
  const [picked, setPicked] = useState<HeatDay | null>(null);
  const top = week.topTrackId ? s.trackById.get(week.topTrackId) : null;
  const activeDays = grid.flat().filter((d) => d.count > 0).length;

  return (
    <Card>
      <SectionTitle>สัปดาห์นี้</SectionTitle>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <div className="pixel text-xl text-gold">{fmtNum(week.xp)}</div>
          <div className="text-xs text-muted">XP สัปดาห์นี้</div>
          <Delta now={week.xp} before={week.lastXp} />
        </div>
        <div>
          <div className="text-xl font-bold">
            {week.activeDays}
            <span className="text-sm font-normal text-muted">/7 วัน</span>
          </div>
          <div className="text-xs text-muted">{week.entries} รายการ</div>
        </div>
        <div>
          <div className="text-xl font-bold">🔥 {week.dayStreak.current}</div>
          <div className="text-xs text-muted">วันติดต่อกัน · สูงสุด {week.dayStreak.best}</div>
        </div>
        <div>
          <div className="text-xl font-bold">📅 {week.weekStreak.current}</div>
          <div className="text-xs text-muted">สัปดาห์ติดต่อกัน · สูงสุด {week.weekStreak.best}</div>
        </div>
      </div>
      {top && (
        <div className="mt-3 text-xs text-muted">
          สายที่โตที่สุดสัปดาห์นี้:{" "}
          <span style={{ color: top.color }}>
            {top.icon} {top.name}
          </span>
        </div>
      )}

      <div className="mt-4 overflow-x-auto pb-1 [scrollbar-width:none]">
        <div className="flex w-max gap-[3px]">
          {grid.map((col, i) => {
            const first = col[0].date;
            const showMonth = i === 0 || first.slice(5, 7) !== grid[i - 1][0].date.slice(5, 7);
            return (
              <div key={first} className="flex flex-col gap-[3px]">
                <div className="h-3 text-[9px] leading-3 text-muted">{showMonth ? MONTHS[Number(first.slice(5, 7)) - 1] : ""}</div>
                {col.map((d) => (
                  <button
                    key={d.date}
                    disabled={d.future}
                    onClick={() => setPicked(picked?.date === d.date ? null : d)}
                    title={`${fmtDate(d.date)} · ${fmtNum(d.xp)} XP`}
                    aria-label={`${fmtDate(d.date)} ${fmtNum(d.xp)} XP`}
                    className={`size-3 rounded-[3px] ${d.future ? "opacity-0" : SHADES[d.level]} ${picked?.date === d.date ? "ring-1 ring-ink" : ""}`}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
        <span>
          {picked ? (
            <>
              {fmtDate(picked.date)} · {picked.count} รายการ · {fmtNum(picked.xp)} XP
            </>
          ) : (
            <>ทำกิจกรรม {activeDays} วันใน 26 สัปดาห์ล่าสุด</>
          )}
        </span>
        <span className="flex items-center gap-1">
          น้อย
          {SHADES.map((c) => (
            <span key={c} className={`inline-block size-2.5 rounded-[2px] ${c}`} />
          ))}
          มาก
        </span>
      </div>
    </Card>
  );
}
