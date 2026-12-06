import { world } from "../src/data/world.js";
import { FeatureIndex } from "../src/core/feature-index.js";
import { resolveScope } from "../src/core/scope.js";
import type { CountryFeature } from "../src/data/types.js";

const assert: (condition: unknown, message: string) => asserts condition = (condition, message) => {
  if (!condition) throw new Error(message);
};

const unique = (values: string[]) => new Set(values).size === values.length;
const ids = world.features.map((feature) => feature.id);
const iso2 = world.features.flatMap((feature) => feature.properties.iso2 ? [feature.properties.iso2] : []);
assert(unique(ids), "Duplicate stable country IDs found.");
assert(unique(iso2), "Duplicate ISO2 codes found.");
assert(world.features.length >= 170, "The world dataset is unexpectedly small.");

function validateCoordinates(feature: CountryFeature) {
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const child of value) visit(child);
      return;
    }
    if (typeof value === "number") assert(Number.isFinite(value), `Invalid coordinate in ${feature.id}.`);
  };
  const geometry = feature.geometry;
  assert(
    geometry.type === "Polygon" || geometry.type === "MultiPolygon",
    `${feature.id} has unsupported geometry ${geometry.type}.`,
  );
  visit(geometry.coordinates);
}

world.features.forEach(validateCoordinates);
const index = new FeatureIndex(world);
assert(index.get("FR") === index.get("fr"), "ID lookup must be case-insensitive.");
assert(index.get("FRA") === index.get("250"), "ISO3 and numeric aliases must resolve consistently.");
assert(resolveScope({ type: "world" }, index).length === world.features.length, "World scope mismatch.");
assert(resolveScope({ type: "continent", id: "europe" }, index).some((feature) => feature.id === "FR"), "France missing from Europe.");
assert(resolveScope({ type: "area", id: "western-europe" }, index).some((feature) => feature.id === "FR"), "France missing from Western Europe.");
assert(resolveScope({ type: "area", countries: ["US", "CA"] }, index).length === 2, "Custom area resolution failed.");
assert(resolveScope({ type: "countries", ids: ["FRA", "DE"] }, index).length === 2, "Country aliases failed.");

console.log(`Validated ${world.features.length} features, ${iso2.length} ISO2 codes, and all scope types.`);
