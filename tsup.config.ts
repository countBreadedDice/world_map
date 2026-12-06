import { defineConfig } from "tsup";
import { readdirSync } from "node:fs";

const dataEntries = (directory: string) =>
  readdirSync(new URL(`./src/data/${directory}`, import.meta.url))
    .filter((file) => file.endsWith(".ts") && file !== "types.ts")
    .map((file) => `src/data/${directory}/${file}`);

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/vanilla/index.ts",
    "src/react/index.ts",
    "src/react/lite.tsx",
    "src/renderers/svg/index.ts",
    "src/renderers/pixel/index.ts",
    "src/renderers/globe/index.ts",
    "src/data/world.ts",
    ...dataEntries("continents"),
    ...dataEntries("areas"),
    ...dataEntries("countries"),
  ],
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: true,
  treeshake: true,
  external: ["react", "react-dom", "three"],
});
