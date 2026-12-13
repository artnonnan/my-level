import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const input = process.argv[2];
if (!input) throw new Error("usage: node scripts/gen-thai-map.mjs <geoBoundaries-THA-ADM1.geojson>");
const tolerance = Number(process.argv[3] ?? 0.004);

function perpDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function simplify(points, tol) {
  if (points.length <= 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = perpDist(points[i], points[s], points[e]);
      if (d > max) {
        max = d;
        idx = i;
      }
    }
    if (max > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const round = (n) => Math.round(n * 1e4) / 1e4;

function ring(r) {
  const s = simplify(r, tolerance).map(([x, y]) => [round(x), round(y)]);
  if (s.length < 4) return null;
  return s;
}

function polygon(rings) {
  const out = rings.map(ring).filter(Boolean);
  return out.length ? out : null;
}

const src = JSON.parse(readFileSync(input, "utf8"));
const features = [];
for (const f of src.features) {
  const code = f.properties.shapeISO;
  if (!/^TH-\d\d$/.test(code)) continue;
  const g = f.geometry;
  let geometry = null;
  if (g.type === "Polygon") {
    const p = polygon(g.coordinates);
    if (p) geometry = { type: "Polygon", coordinates: p };
  } else if (g.type === "MultiPolygon") {
    const ps = g.coordinates.map(polygon).filter(Boolean);
    if (ps.length) geometry = { type: "MultiPolygon", coordinates: ps };
  }
  if (!geometry) throw new Error(`no geometry left for ${code}`);
  features.push({ type: "Feature", id: code, properties: {}, geometry });
}

features.sort((a, b) => a.id.localeCompare(b.id));
const out = join(import.meta.dirname, "..", "public", "maps", "thailand.json");
writeFileSync(out, JSON.stringify({ type: "FeatureCollection", features }));
console.log(`thailand.json: ${features.length} provinces`);
