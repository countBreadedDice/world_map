"use client";

import { useState } from "react";
import { WorldMap } from "@world-map/core/react";
import type { MapMode, ThemeName, ThemePalette } from "@world-map/core";

const data = {
  US: { value: 72, tooltip: "United States: 72" },
  CA: 61,
  MX: 48,
  BR: 55,
  FR: { value: 82, color: "#7c3aed" },
  DE: 67,
  IN: 44,
  CN: 59,
  AU: 76,
};

export default function Page() {
  const [mode, setMode] = useState<MapMode>("svg");
  const [selected, setSelected] = useState<string[]>([]);
  const [theme, setTheme] = useState<ThemeName>("light");
  const [accent, setAccent] = useState("#2563eb");
  const [primary, setPrimary] = useState<string | null>(null);

  const themeColors: Partial<ThemePalette> = {
    accent,
    hoverStroke: accent,
    selectedStroke: accent,
    countryHoverFill: accent,
    selectedFill: accent,
  };
  if (primary) themeColors.primary = primary;

  return (
    <main data-theme={theme}>
      <header>
        <h1>World Map in Next.js</h1>
        <div className="toolbar">
          {(["svg", "pixel", "globe"] as const).map((value) => (
            <button key={value} onClick={() => setMode(value)} aria-pressed={mode === value}>
              {value === "svg" ? "SVG 2D" : value === "pixel" ? "Pixel" : "3D globe"}
            </button>
          ))}
        </div>
        <div className="toolbar">
          <label>
            Theme
            <select value={theme} onChange={(event) => setTheme(event.target.value as ThemeName)}>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="auto">Auto</option>
              <option value="none">None</option>
            </select>
          </label>
          <label>
            Accent
            <input type="color" value={accent} onChange={(event) => setAccent(event.target.value)} />
          </label>
          <label>
            Map color
            <input type="color" value={primary ?? "#d7dee5"} onChange={(event) => setPrimary(event.target.value)} />
          </label>
        </div>
        <p>Selected: {selected.length ? selected.join(", ") : "none"}</p>
      </header>
      <section className="map">
        <WorldMap
          mode={mode}
          theme={theme}
          themeColors={themeColors}
          scope={{ type: "world" }}
          data={data}
          colorScale={{ type: "linear", domain: [0, 100], range: ["#dbeafe", "#1e40af"] }}
          selectedIds={selected}
          onSelectionChange={setSelected}
          tooltip
          legend={{ title: "Example value" }}
        />
      </section>
    </main>
  );
}
