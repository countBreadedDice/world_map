# World Map

A customizable, interactive world map for vanilla JavaScript and React. One configuration renders as accessible SVG, a crisp pixel canvas, or an interactive Three.js globe.

## Features

- **Three renderers:** SVG 2D, pixelated canvas, and 3D globe.
- **Flexible scopes:** world, continent, standard subregion, custom area, or individual countries.
- **Data-driven styling:** numeric and categorical color scales, per-country overrides, no-data states, and custom style functions.
- **Interactive:** hover, click, controlled or uncontrolled selection, multi-select, zoom, pan/rotate, links, keyboard navigation, labels, tooltips, and legends.
- **Vanilla and React:** a framework-agnostic instance API and an optional React client component/hook.
- **Static output:** server-side SVG string rendering without a DOM.
- **Partial datasets:** import the whole world, one continent/area, or individual countries.
- **SSR-safe imports:** browser globals are only accessed when mounting; Three.js is loaded only for globe mode.

## Install and build

```sh
npm install
npm run build
```

For this repository's demo:

```sh
npm run dev
```

Open the local Vite URL. The demo switches renderer, scope, projection, theme, labels, selection mode, and values.

When published/installed as a package:

```sh
npm install @world-map/core
# Optional renderers/integrations:
npm install three react react-dom
```

## Vanilla JavaScript

```ts
import { createWorldMap } from "@world-map/core";
import "@world-map/core/styles.css";

const map = createWorldMap("#map", {
  mode: "svg",
  scope: { type: "world" },
  data: {
    FR: { value: 82, tooltip: "France: 82", href: "/countries/fr" },
    DE: 67,
    PL: { value: 54, color: "#7c3aed" },
  },
  colorScale: {
    type: "linear",
    domain: [0, 100],
    range: ["#dbeafe", "#2563eb", "#172554"],
  },
  interactive: {
    hover: true,
    select: true,
    multiSelect: false,
    zoom: true,
    pan: true,
    keyboard: true,
    links: true,
  },
  tooltip: true,
  legend: { title: "Example value" },
  onSelectionChange(ids, event) {
    console.log(ids, event.feature.properties.name);
  },
});

map.setMode("pixel");
map.setScope({ type: "countries", ids: ["FR", "DE", "PL"] });
map.setData({ FR: 90, DE: 70, PL: 60 });
map.resize();
map.destroy();
```

The target element should have a nonzero height. The map root is responsive and uses a `ResizeObserver` when available.

## React / Next.js

```tsx
"use client";

import { useState } from "react";
import { WorldMap } from "@world-map/core/react";
import "@world-map/core/styles.css";

export function MapExample() {
  const [selected, setSelected] = useState<string[]>([]);

  return (
    <div style={{ height: 600 }}>
      <WorldMap
        mode="globe"
        scope={{ type: "world" }}
        data={{ FR: 82, DE: 67, US: 72 }}
        colorScale={{ type: "linear", domain: [0, 100], range: ["#dbeafe", "#1e40af"] }}
        selectedIds={selected}
        onSelectionChange={setSelected}
        tooltip
        legend
      />
    </div>
  );
}
```

`WorldMap` is a client component. The core package can still be imported in server modules, and `renderWorldMapToSvg()` can be used during server rendering.

For uncontrolled selection, use `defaultSelectedIds` instead of `selectedIds`.

## Scopes

```ts
{ type: "world" }
{ type: "continent", id: "europe" }
{ type: "area", id: "western-europe" }
{ type: "area", countries: ["US", "CA", "MX"] }
{ type: "countries", ids: ["FR", "DE", "PL"] }
```

Identifiers are case-insensitive. ISO alpha-2, ISO alpha-3, numeric ISO codes, and stable internal IDs are accepted where available. Names are for display, not identification.

Two options control what surrounds the selected scope:

- `fit: "scope" | "world"` chooses the initial 2D viewport bounds (default `"scope"`).
- `context: "none" | "world"` optionally draws non-scoped countries as noninteractive context.

## Partial datasets

The root API's default `features` value is the bundled world dataset. For partial bundles, use the lightweight vanilla entry point, which requires an explicit dataset and does not include full-world data:

```ts
import { createWorldMap } from "@world-map/core/vanilla";
import europe from "@world-map/core/data/continents/europe";
import france from "@world-map/core/data/countries/fr";

createWorldMap("#europe", {
  features: europe,
  scope: { type: "world" }, // The dataset already contains only Europe.
});

createWorldMap("#france", {
  features: france,
  scope: { type: "countries", ids: ["FR"] },
});
```

Area modules live under `data/areas/*`; country filenames use lowercase ISO2 codes where available. Passing a complete `data` object with a partial dataset is supported: values for unavailable countries are ignored.

React has an equivalent lightweight entry point:

```tsx
import { WorldMap } from "@world-map/core/react/lite";
import europe from "@world-map/core/data/continents/europe";

<WorldMap features={europe} scope={{ type: "world" }} />;
```

Use `@world-map/core` / `@world-map/core/react` for convenience with an automatic full-world default; use `@world-map/core/vanilla` / `@world-map/core/react/lite` when bundle size and partial geography matter.

## Values and styling

A data entry can be a primitive or an object:

```ts
data: {
  FR: 82,
  DE: "category-a",
  PL: {
    value: 54,
    color: "#7c3aed",
    label: "Poland",
    tooltip: "Custom tooltip content",
    href: "/pl",
    disabled: false,
    className: "important-country", // SVG only
    style: { stroke: "#f59e0b", strokeWidth: 1.5, opacity: 0.9 },
    meta: { any: "application data" },
  },
}
```

Color scales:

```ts
// Numeric interpolation (hex colors interpolate smoothly)
{ type: "linear", domain: [0, 100], range: ["#eff6ff", "#1e3a8a"] }

// Numeric buckets
{ type: "threshold", domain: [25, 50, 75], range: ["#dbeafe", "#93c5fd", "#3b82f6", "#1d4ed8"] }

// Categorical values
{ type: "ordinal", domain: ["a", "b"], range: ["#f59e0b", "#10b981"] }

// Fully custom
(value, feature) => value === null ? undefined : "hotpink"
```

Style functions receive the feature, resolved datum/value, and interaction state:

```ts
styles: {
  base: ({ feature }) => ({ strokeWidth: feature.id === "FR" ? 2 : 0.6 }),
  hover: { stroke: "#2563eb", strokeWidth: 1.5 },
  selected: { stroke: "#1d4ed8", strokeWidth: 2 },
  disabled: { opacity: 0.4 },
  noData: { fill: "#e5e7eb" },
}
```

Resolution order for fills is explicit region `style` → selection/hover palette role → choropleth (`color`/`colorScale`) → theme default. This means a selected or hovered country shows its `selectedFill`/`countryHoverFill` even when a color scale is in use, so an accent color is clearly visible. Stroke follows the same explicit → selected/hover → default order.

## Theming

The map ships with a unified color palette shared by **all three renderers** (SVG, pixel, globe). SVG is themed through CSS custom properties (so you can still override in CSS), while the canvas and WebGL renderers receive the same resolved colors in JavaScript — so a single setting keeps every mode in sync.

```ts
createWorldMap("#map", {
  theme: "auto", // "light" | "dark" | "auto" (follows prefers-color-scheme) | "none"
  themeColors: {
    primary: "#3b82f6",     // one color themes the whole map (see below)
    countryFill: "#e2e8f0",
    countryHoverFill: "#bfdbfe",
    countryStroke: "white",
    hoverStroke: "#3b82f6",
    selectedStroke: "#1d4ed8",
    contextFill: "#f1f5f9",
    noDataFill: "#f1f5f9",
    disabledFill: "#cbd5e1",
    selectedFill: "#93c5fd",   // fill of the selected country (overrides the choropleth)
    labelFill: "#334155",
    labelHalo: "rgb(255 255 255 / 70%)",
    border: "rgb(15 23 42 / 12%)", // container border/divider (adapts to theme)
    accent: "#2563eb",        // focus ring, selection highlight, legend emphasis
    background: "transparent", // map background (transparent lets the page show through)
    tooltipBackground: "#0f172a",
    tooltipColor: "#ffffff",
  },
});
```

`theme: "dark"` applies a cohesive dark palette everywhere. `theme: "auto"` follows the OS `prefers-color-scheme` and live-updates when it changes. `theme: "none"` skips the built-in palettes entirely, letting your own CSS (via `className`) fully control the look — in that mode only the canvas/globe renderers fall back to the light palette.

### One color themes the whole map

Set a single `primary` color and the palette — country fill, hover, context, no-data, disabled, and selection — is derived from that one hue (lighter tints for context/no-data, a darker tint for the selected country). On top of that, if a `colorScale` is present, its gradient is re-tinted around `primary` too, so the choropleth matches the map. Any role you set explicitly still wins over the derived value.

```ts
createWorldMap("#map", {
  themeColors: { primary: "#0ea5e9" }, // entire map + choropleth recolored around this hue
});
```

This is what the "Map color" picker does in the playgrounds — pick one color and the SVG, pixel, and globe renderers all restyle cohesively.

You can still override individual CSS variables directly (the SVG renderer reads them, and the orchestrator also injects the resolved palette as inline variables):

```css
.my-map { --wm-country-fill: #e2e8f0; --wm-label-fill: #334155; }
```

Use `className: "my-map"` in the map options.

## Pixel mode

```ts
map.update({
  mode: "pixel",
  pixel: {
    size: 4,
    snapColors: true,
    palette: ["#0f172a", "#2563eb", "#dbeafe", "#ffffff"],
    background: "transparent",
  },
});
```

Pixel mode draws the same projected geometry at a reduced resolution and upscales without smoothing. Pointer hit-testing still uses geographic geometry rather than color matching.

## Globe mode

```ts
map.update({
  mode: "globe",
  globe: {
    textureResolution: 2048,
    autoRotate: true,
    autoRotateSpeed: 0.25,
    camera: { lat: 48, lon: 2, zoom: 2.8 },
  },
});
```

Globe mode lazy-loads Three.js. Drag to rotate, scroll to zoom, and use `map.focusCountry("FR")` to orient toward a country. Auto-rotation respects reduced-motion preferences.

## Static SVG / SSR

```ts
import { renderWorldMapToSvg } from "@world-map/core";

const svg = renderWorldMapToSvg({
  width: 960,
  height: 500,
  scope: { type: "continent", id: "europe" },
  data: { FR: 82, DE: 67 },
  colorScale: { type: "linear", domain: [0, 100], range: ["#dbeafe", "#1e40af"] },
  labels: { minWidth: 25 },
});
```

The returned string includes `<title>` elements and standalone default styles. Set `includeStyles: false` to supply your own stylesheet.

## API summary

`createWorldMap()` returns:

- `update(partialOptions)` — merge configuration; nested interaction/style/pixel/globe objects are merged.
- `setMode(mode)` — switch between `svg`, `pixel`, and `globe`.
- `setScope(scope)` — change scope and reset 2D zoom/pan.
- `setData(data)` — replace country values.
- `setSelectedIds(ids)` / `getSelectedIds()` — imperative selection.
- `focusCountry(id)` — focus an SVG path or orient the globe.
- `resize()` — manually remeasure after layout changes.
- `destroy()` — remove DOM, observers, listeners, textures, and WebGL resources.

## Development

```sh
npm run data:build    # Regenerate geographic modules from world-atlas + metadata
npm run data:validate # Check IDs, geometry, aliases, and scope resolution
npm run typecheck
npm test
npm run build
npm run demo:build
```

The generated files under `src/data/generated/` and the small data wrapper modules are regenerated by `npm run data:build`.

## Data and limitations

- Geometry is country-level Natural Earth 1:110m data, suitable for overview maps rather than precise borders.
- Boundaries and names follow the source datasets; their inclusion does not express a geopolitical position.
- States/provinces are not included yet, but the feature/dataset API is designed to accept additional geometry packs.
- Pixel mode is pixelated geographic geometry, not a tile-grid cartogram.
- See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for data attribution and licensing.
