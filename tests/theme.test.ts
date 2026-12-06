import { describe, expect, it } from "vitest";
import { DARK_THEME, LIGHT_THEME, resolveTheme } from "../src/core/theme.js";
import { renderWorldMapToSvg } from "../src/index.js";
import { createWorldMap } from "../src/vanilla/create-world-map.js";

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
});
