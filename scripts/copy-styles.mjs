import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";

await mkdir(new URL("../dist/styles/", import.meta.url), { recursive: true });
await copyFile(
  new URL("../src/styles/base.css", import.meta.url),
  new URL("../dist/styles/base.css", import.meta.url),
);

// esbuild removes module-level directives while bundling. Next.js needs the
// directive on the public client entry points, not on every shared chunk.
for (const file of ["../dist/react/index.js", "../dist/react/lite.js"]) {
  const url = new URL(file, import.meta.url);
  const source = await readFile(url, "utf8");
  if (!source.startsWith('"use client"')) await writeFile(url, `"use client";\n${source}`, "utf8");
}
