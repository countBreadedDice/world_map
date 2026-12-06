import { describe, expect, it } from "vitest";
import { DARK_THEME, LIGHT_THEME, resolveTheme } from "../src/core/theme.js";
import { applyPrimaryToScale } from "../src/core/colors.js";
import { buildRenderModel } from "../src/core/model.js";
import { renderWorldMapToSvg } from "../src/index.js";
import { createWorldMap } from "../src/vanilla/create-world-map.js";
import { FeatureIndex } from "../src/core/feature-index.js";
import { world } from "../src/data/world.js";
import type { ColorScale } from "../src/core/types.js";

const index = new FeatureIndex(world);

describe("theme resolution", () => {
  it("resolves light and dark to their palettes", () => {
    expect(resolveTheme("light").name).toBe("light");
    expect(resolveTheme("light").palette).toEqual(LIGHT_THEME);
    expect(resolveTheme("dark").name).toBe("dark");
    expect(resolveTheme("dark").palette).toEqual(DARK_THEME);
  });

  it("collapses auto to the system preference", () => {
    expect(resolveTheme("auto", undefined, true).name).toBe("dark");
    expect(resolveTheme("auto", undefined, false).name).toBe("light");
  });

  it("keeps none as a baseline light palette", () => {
    const theme = resolveTheme("none");
    expect(theme.name).toBe("none");
    expect(theme.palette).toEqual(LIGHT_THEME);
  });

  it("lets themeColors override individual roles across all themes", () => {
    const theme = resolveTheme("dark", { countryFill: "#123456" });
    expect(theme.palette.countryFill).toBe("#123456");
    expect(theme.palette.labelFill).toBe(DARK_THEME.labelFill);
  });

  it("includes a theme-aware border role", () => {
    expect(LIGHT_THEME.border).toMatch(/%/);
    expect(DARK_THEME.border).toMatch(/%/);
    expect(resolveTheme("dark", { border: "#000000" }).palette.border).toBe("#000000");
  });
});

describe("primary map color", () => {
  it("derives a cohesive palette from a single primary color", () => {
    const palette = resolveTheme("light", { primary: "#3b82f6" }).palette;
    expect(palette.primary).toBe("#3b82f6");
    expect(palette.countryFill).toBe("#3b82f6");
    expect(palette.contextFill).toMatch(/^#[0-9a-f]{6}$/i);
    expect(palette.selectedFill).toMatch(/^#[0-9a-f]{6}$/i);
    // Hover/context are lighter tints; selected is a darker tint.
    expect(palette.contextFill).not.toBe("#3b82f6");
    expect(palette.selectedFill).not.toBe("#3b82f6");
  });

  it("lets explicit role overrides win over the derived ones", () => {
    const palette = resolveTheme("light", { primary: "#3b82f6", countryFill: "#abcdef" }).palette;
    expect(palette.countryFill).toBe("#abcdef");
    expect(palette.contextFill).not.toBe("#abcdef");
  });

  it("keeps the default choropleth when no primary is set", () => {
    const scale: ColorScale = { type: "linear", domain: [0, 100], range: ["#dbeafe", "#2563eb", "#172554"] };
    const result = buildRenderModel({
      options: { scope: { type: "world" }, data: { FR: 0, DE: 100 }, colorScale: scale },
      index,
      selectedIds: new Set(),
      viewport: { scale: 1, x: 0, y: 0 },
      theme: resolveTheme("light"),
    });
    expect(result.regions.find((r) => r.key === "FR")?.color).toBe("#dbeafe");
  });

  it("re-themes the choropleth around the primary color", () => {
    const scale: ColorScale = { type: "linear", domain: [0, 100], range: ["#dbeafe", "#2563eb", "#172554"] };
    const result = buildRenderModel({
      options: { scope: { type: "world" }, data: { FR: 0, DE: 100 }, colorScale: scale, themeColors: { primary: "#3b82f6" } },
      index,
      selectedIds: new Set(),
      viewport: { scale: 1, x: 0, y: 0 },
      theme: resolveTheme("light", { primary: "#3b82f6" }),
    });
    const fr = result.regions.find((r) => r.key === "FR")?.color;
    const de = result.regions.find((r) => r.key === "DE")?.color;
    expect(fr).not.toBe("#dbeafe");
    expect(fr).toMatch(/^#[0-9a-f]{6}$/i);
    expect(de).toMatch(/^#[0-9a-f]{6}$/i);
    expect(fr).not.toBe(de);
  });

  it("applyPrimaryToScale derives a tinted range and ignores ordinal/function scales", () => {
    const linear: ColorScale = { type: "linear", domain: [0, 100], range: ["#000000", "#ffffff"] };
    const out = applyPrimaryToScale(linear, "#3b82f6") as Extract<ColorScale, { type: "linear" }> | undefined;
    expect(out?.type).toBe("linear");
    expect(out?.range[0]).not.toBe("#000000");
    expect(out?.range[0]).toMatch(/^#[0-9a-f]{6}$/i);
    const ordinal: ColorScale = { type: "ordinal", domain: ["a", "b"], range: ["#111", "#222"] };
    expect(applyPrimaryToScale(ordinal, "#3b82f6")).toBe(ordinal);
    const fn = (() => "#abc") as ColorScale;
    expect(applyPrimaryToScale(fn, "#3b82f6")).toBe(fn);
  });
});

describe("static SVG theming", () => {
  it("renders the dark palette when theme is dark", () => {
    const svg = renderWorldMapToSvg({ scope: { type: "countries", ids: ["FR"] }, theme: "dark" });
    expect(svg).toContain('fill="#334155"');
    expect(svg).toContain("wm-theme-dark");
  });

  it("renders the light palette by default", () => {
    const svg = renderWorldMapToSvg({ scope: { type: "countries", ids: ["FR"] } });
    expect(svg).toContain('fill="#d7dee5"');
  });

  it("applies themeColors overrides", () => {
    const svg = renderWorldMapToSvg({
      scope: { type: "countries", ids: ["FR"] },
      themeColors: { countryFill: "#abcdef" },
    });
    expect(svg).toContain('fill="#abcdef"');
  });

  it("emits palette CSS variables on the svg root", () => {
    const svg = renderWorldMapToSvg({ scope: { type: "countries", ids: ["FR"] }, theme: "dark" });
    expect(svg).toContain("--wm-country-fill:#334155");
    expect(svg).toContain("--wm-label-halo:");
    expect(svg).toContain("--wm-border:");
  });
});

describe("interactive theming", () => {
  it("injects the resolved palette as CSS variables on the root element", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const map = createWorldMap(host, { theme: "dark", scope: { type: "countries", ids: ["FR"] } });
    const root = host.querySelector(".wm-root") as HTMLElement;
    expect(root.style.getPropertyValue("--wm-country-fill")).toBe("#334155");
    expect(root.style.getPropertyValue("--wm-accent")).toBe("#60a5fa");
    map.destroy();
    host.remove();
  });

  it("clears theme variables for theme none so CSS controls styling", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const map = createWorldMap(host, { theme: "none", scope: { type: "countries", ids: ["FR"] } });
    const root = host.querySelector(".wm-root") as HTMLElement;
    expect(root.style.getPropertyValue("--wm-country-fill")).toBe("");
    map.destroy();
    host.remove();
  });

  it("injects the primary map color as a CSS variable", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const map = createWorldMap(host, { themeColors: { primary: "#3b82f6" }, scope: { type: "countries", ids: ["FR"] } });
    const root = host.querySelector(".wm-root") as HTMLElement;
    expect(root.style.getPropertyValue("--wm-primary")).toBe("#3b82f6");
    map.destroy();
    host.remove();
  });
});
