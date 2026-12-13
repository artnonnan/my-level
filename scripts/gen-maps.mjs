import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import countries from "i18n-iso-countries";

const require = createRequire(import.meta.url);
const root = join(import.meta.dirname, "..");
const out = join(root, "public", "maps");
mkdirSync(out, { recursive: true });

const world = JSON.parse(readFileSync(require.resolve("world-atlas/countries-50m.json"), "utf8"));
for (const g of world.objects.countries.geometries) {
  const alpha2 = g.id ? countries.numericToAlpha2(g.id) : undefined;
  g.id = alpha2 ?? null;
  g.properties = {};
}
world.objects.countries.geometries = world.objects.countries.geometries.filter((g) => g.id);
delete world.objects.land;
writeFileSync(join(out, "world.json"), JSON.stringify(world));
console.log(`world.json: ${world.objects.countries.geometries.length} countries`);
