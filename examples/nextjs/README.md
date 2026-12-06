# Next.js example

Build the package in the repository root first:

```sh
cd ../..
npm install
npm run build
```

Then install and run this example:

```sh
cd examples/nextjs
npm install
npm run dev
```

`app/page.tsx` is a client component because the map is interactive. The package root remains SSR-safe; use `renderWorldMapToSvg()` in server code when static SVG output is needed.
