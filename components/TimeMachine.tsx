"use client";

import { useEffect, useRef, useState } from "react";
import type { History } from "@/lib/trace";
import { fmtDate } from "./ui";

const SPEEDS = [
  { label: "1×", ms: 700 },
  { label: "10×", ms: 140 },
  { label: "100×", ms: 30 },
];

export function TimeMachine({
  history,
  index,
  onChange,
  onLevelUp,
}: {
  history: History;
  index: number | null;
  onChange: (i: number | null) => void;
  onLevelUp?: (level: number) => void;
}) {
  const last = history.steps.length - 1;
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0);
  const cur = index ?? last;
  const curRef = useRef(cur);
  curRef.current = cur;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const next = curRef.current + 1;
      if (next > last) {
        setPlaying(false);
        onChange(null);
        return;
      }
      const step = history.steps[next];
      if (step.levelAfter.overall > step.levelBefore.overall) onLevelUp?.(step.levelAfter.overall);
      onChange(next);
    }, SPEEDS[speed].ms);
    return () => clearInterval(t);
  }, [playing, speed, last, history, onChange, onLevelUp]);

  if (last < 0) return null;
  const date = cur >= 0 ? history.steps[cur].date : null;
  const live = index === null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel/80 px-3 py-2">
      <button
        onClick={() => {
          if (playing) setPlaying(false);
          else {
            if (live || cur >= last) onChange(-1);
            setPlaying(true);
          }
        }}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold text-bg"
        title={playing ? "หยุด" : "เล่นย้อนตั้งแต่วันแรก"}
      >
        {playing ? "❚❚" : "▶"}
      </button>
      <div className="flex shrink-0 gap-1">
        {SPEEDS.map((sp, i) => (
          <button key={sp.label} onClick={() => setSpeed(i)} className={`rounded-md px-1.5 py-0.5 text-[11px] ${i === speed ? "bg-accent-soft text-ink" : "text-muted"}`}>
            {sp.label}
          </button>
        ))}
      </div>
      <input
        type="range"
        min={-1}
        max={last}
        value={cur}
        onChange={(e) => {
          setPlaying(false);
          const v = Number(e.target.value);
          onChange(v >= last ? null : v);
        }}
        className="min-w-[8rem] flex-1"
        aria-label="ย้อนเวลา"
      />
      <div className="w-36 shrink-0 text-right text-xs">
        {live ? (
          <span className="text-ok">● ปัจจุบัน</span>
        ) : (
          <span className="text-gold">⏳ {date ? fmtDate(date) : "ก่อนเริ่ม"}</span>
        )}
      </div>
      {!live && (
        <button
          onClick={() => {
            setPlaying(false);
            onChange(null);
          }}
          className="shrink-0 text-xs text-accent underline"
        >
          กลับปัจจุบัน
        </button>
      )}
    </div>
  );
}
