"use client";

import { geoIdentity, geoNaturalEarth1, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { useEffect, useMemo, useState } from "react";
import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import { useStore } from "@/lib/store";

type Kind = "thailand" | "world";
type Shape = { id: string; d: string };

const cache = new Map<Kind, Promise<FeatureCollection<Geometry>>>();

function load(kind: Kind): Promise<FeatureCollection<Geometry>> {
  if (!cache.has(kind)) {
    cache.set(
      kind,
      fetch(`/maps/${kind}.json`)
        .then((r) => r.json())
        .then((j) => {
          if (kind === "thailand") return j as FeatureCollection<Geometry>;
          const topo = j as Topology;
          return feature(topo, topo.objects.countries) as unknown as FeatureCollection<Geometry>;
        }),
    );
  }
  return cache.get(kind)!;
}

const SIZE = { thailand: [300, 520], world: [960, 500] } as const;

export function GeoMap({
  kind,
  counts,
  fresh,
  onPick,
  color = "#06b6d4",
  className = "",
}: {
  kind: Kind;
  counts: Map<string, number>;
  fresh?: Set<string>;
  onPick?: (code: string) => void;
  color?: string;
  className?: string;
}) {
  const [fc, setFc] = useState<FeatureCollection<Geometry> | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void load(kind).then((x) => alive && setFc(x));
    return () => {
      alive = false;
    };
  }, [kind]);

  const shapes = useMemo<Shape[]>(() => {
    if (!fc) return [];
    const [w, h] = SIZE[kind];
    const projection = kind === "thailand" ? geoIdentity().reflectY(true).fitSize([w, h], fc) : geoNaturalEarth1().fitSize([w, h], fc);
    const path = geoPath(projection);
    return fc.features.map((f: Feature<Geometry>) => ({ id: String(f.id), d: path(f) ?? "" }));
  }, [fc, kind]);

  const max = Math.max(1, ...counts.values());
  const [w, h] = SIZE[kind];

  return (
    <div className={`relative ${className}`}>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full">
        {shapes.map((sh) => {
          const n = counts.get(sh.id) ?? 0;
          const isFresh = fresh?.has(sh.id);
          const alpha = n ? 0.45 + 0.55 * Math.min(1, n / max) : 0;
          return (
            <path
              key={sh.id}
              d={sh.d}
              className={`province ${onPick ? "cursor-pointer" : ""}`}
              fill={n ? color : "#28305a"}
              fillOpacity={n ? alpha : 1}
              stroke={isFresh ? "#fbbf24" : hover === sh.id ? "#eef0ff" : "#0d1020"}
              strokeWidth={isFresh ? 2 : kind === "thailand" ? 0.7 : 0.4}
              onMouseEnter={() => setHover(sh.id)}
              onMouseLeave={() => setHover((x) => (x === sh.id ? null : x))}
              onClick={() => onPick?.(sh.id)}
            />
          );
        })}
      </svg>
      {!fc && <div className="pixel absolute inset-0 flex items-center justify-center text-[10px] text-muted">LOADING MAP…</div>}
      {hover && <HoverLabel code={hover} count={counts.get(hover) ?? 0} />}
    </div>
  );
}

function HoverLabel({ code, count }: { code: string; count: number }) {
  const s = useStore();
  const p = s.placeByCode.get(code);
  return (
    <div className="pointer-events-none absolute top-2 left-2 rounded-lg border border-line bg-panel/90 px-2.5 py-1 text-xs">
      {p?.name_th ?? code} · {count ? `ไปแล้ว ${count} ครั้ง` : "ยังไม่เคยไป"}
    </div>
  );
}
