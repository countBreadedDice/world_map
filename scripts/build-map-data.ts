import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { feature } from "topojson-client";
import countries from "world-countries";
import type { CountryFeature, MapDataset } from "../src/data/types.js";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const generated = path.join(root, "src", "data", "generated");

type CountryMetadata = (typeof countries)[number];
type Topology = Parameters<typeof feature>[0];

const slugify = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const continentFor = (metadata?: CountryMetadata, fallbackName?: string) => {
  if (fallbackName === "Somaliland") return "Africa";
  if (fallbackName === "N. Cyprus") return "Asia";
  if (!metadata) return undefined;
  if (metadata.region === "Americas") {
    return metadata.subregion === "South America" ? "South America" : "North America";
  }
  if (metadata.region === "Antarctic") return "Antarctica";
  return metadata.region || undefined;
};

const subregionFor = (metadata?: CountryMetadata, fallbackName?: string) => {
  if (fallbackName === "Somaliland") return "Eastern Africa";
  if (fallbackName === "N. Cyprus") return "Western Asia";
  return metadata?.subregion || metadata?.region || undefined;
};

const topology = require("world-atlas/countries-110m.json") as Topology;
const object = topology.objects.countries;
if (!object) throw new Error("The world-atlas topology has no countries object.");
const collection = feature(topology, object) as unknown as {
  features: Array<Omit<CountryFeature, "properties"> & { properties: { name?: string } }>;
};
const byNumericCode = new Map(countries.filter((country) => country.ccn3).map((country) => [country.ccn3, country]));
const byName = new Map([["Kosovo", countries.find((country) => country.cca2 === "XK")]]);

const features: CountryFeature[] = collection.features.map((input) => {
  const sourceName = input.properties.name ?? "Unknown";
  const metadata = byNumericCode.get(String(input.id)) ?? byName.get(sourceName);
  const name = metadata?.name.common ?? (sourceName === "N. Cyprus" ? "Northern Cyprus" : sourceName);
  const iso2 = metadata?.cca2 || undefined;
  const id = iso2 ?? slugify(name);

  return {
    type: "Feature",
    id,
    properties: {
      id,
      iso2,
      iso3: metadata?.cca3 || undefined,
      numericCode: metadata?.ccn3 || (typeof input.id === "string" ? input.id : undefined),
      name,
      continent: continentFor(metadata, sourceName),
      subregion: subregionFor(metadata, sourceName),
    },
    geometry: input.geometry,
  };
});

features.sort((a, b) => a.properties.name.localeCompare(b.properties.name));

const dataset: MapDataset = { features };
const manifest = features.map(({ properties }) => properties);

const writeJson = async (relativePath: string, value: unknown) => {
  const destination = path.join(generated, relativePath);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, `${JSON.stringify(value)}\n`, "utf8");
};

const writeWrapper = async (directory: "continents" | "areas" | "countries", slug: string) => {
  const destination = path.join(root, "src", "data", directory, `${slug}.ts`);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(
    destination,
    `import type { MapDataset } from "../types.js";\nimport json from "../generated/${directory}/${slug}.json";\n\nexport const dataset: MapDataset = json as MapDataset;\nexport default dataset;\n`,
    "utf8",
  );
};

await mkdir(generated, { recursive: true });
await writeJson("world.json", dataset);
await writeJson("manifest.json", manifest);

const groups = new Map<"continents" | "areas", Map<string, CountryFeature[]>>([
  ["continents", new Map()],
  ["areas", new Map()],
]);

for (const item of features) {
  const { continent, subregion } = item.properties;
  if (continent) {
    const group = groups.get("continents")!.get(slugify(continent)) ?? [];
    group.push(item);
    groups.get("continents")!.set(slugify(continent), group);
  }
  if (subregion) {
    const group = groups.get("areas")!.get(slugify(subregion)) ?? [];
    group.push(item);
    groups.get("areas")!.set(slugify(subregion), group);
  }
}

for (const [directory, entries] of groups) {
  for (const [slug, groupFeatures] of entries) {
    await writeJson(`${directory}/${slug}.json`, { features: groupFeatures });
    await writeWrapper(directory, slug);
  }
}

for (const item of features) {
  const slug = slugify(item.properties.id);
  await writeJson(`countries/${slug}.json`, { features: [item] });
  await writeWrapper("countries", slug);
}

await writeFile(
  path.join(root, "src", "data", "world.ts"),
  `import type { MapDataset } from "./types.js";\nimport json from "./generated/world.json";\n\nexport const world: MapDataset = json as MapDataset;\nexport default world;\n`,
  "utf8",
);
await writeFile(
  path.join(root, "src", "data", "manifest.ts"),
  `import type { CountryProperties } from "./types.js";\nimport json from "./generated/manifest.json";\n\nexport const manifest = json as CountryProperties[];\n`,
  "utf8",
);

console.log(`Generated ${features.length} countries, ${groups.get("continents")!.size} continents, and ${groups.get("areas")!.size} areas.`);
