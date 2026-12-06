import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = (relative) => path.join(root, "dist", relative);
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const packageApi = await import(pathToFileURL(dist("index.js")).href);
const france = (await import(pathToFileURL(dist("data/countries/fr.js")).href)).default;
const svg = packageApi.renderWorldMapToSvg({ features: france, scope: { type: "world" } });
assert(svg.includes('data-country-id="FR"'), "Built SSR SVG output is missing France.");
assert(!svg.includes('data-country-id="DE"'), "Built partial dataset leaked another country.");

const lightweight = await import(pathToFileURL(dist("vanilla/index.js")).href);
assert(typeof lightweight.createWorldMap === "function", "Lightweight vanilla API did not build.");

for (const file of ["react/index.js", "react/lite.js"]) {
  const source = await readFile(dist(file), "utf8");
  assert(source.startsWith('"use client"'), `${file} is missing its client directive.`);
}

// Walk the lightweight entry's static dependency graph. It must not contain
// the generated full-world dataset (Somaliland is unique to the geography).
const visited = new Set();
async function inspectGraph(file) {
  if (visited.has(file)) return;
  visited.add(file);
  const source = await readFile(file, "utf8");
  assert(!source.includes("Somaliland"), `Full-world data leaked into ${path.relative(root, file)}.`);
  assert(!/\bfrom\s*["']three["']/.test(source), `Three.js leaked into ${path.relative(root, file)}.`);
  const imports = source.matchAll(/(?:from\s*|import\s*)["'](\.[^"']+)["']/g);
  for (const match of imports) {
    if (!match[1]) continue;
    await inspectGraph(path.resolve(path.dirname(file), match[1]));
  }
}
await inspectGraph(dist("vanilla/index.js"));

console.log(`Verified dist exports, SSR SVG, client directives, and ${visited.size} lightweight modules.`);
