/**
 * Central theming for all renderers.
 *
 * SVG is themed through CSS custom properties (so users can still override via
 * CSS), while the canvas (pixel) and WebGL (globe) renderers cannot read CSS
 * variables and instead receive the resolved palette as concrete colors. Both
 * paths derive from the same {@link ThemePalette}, so every renderer matches.
 */

import { interpolateColor } from "./colors.js";

export type ThemeName = "light" | "dark" | "auto" | "none";

export interface ThemePalette {
  /** The single "map color". Setting this derives a cohesive palette (fills,
   * hover, context, no-data, selection) from one hue. Defaults to `countryFill`. */
  primary: string;
  /** Map background. `transparent` lets the surrounding page show through. */
  background: string;
  /** Fill for interactive (primary scope) countries. */
  countryFill: string;
  /** Fill for a hovered interactive country. */
  countryHoverFill: string;
  /** Stroke between countries. */
  countryStroke: string;
  /** Stroke for the currently hovered country. */
  hoverStroke: string;
  /** Stroke for the selected country. */
  selectedStroke: string;
  /** Fill for non-interactive context countries (e.g. world context). */
  contextFill: string;
  /** Fill for countries with no data value. */
  noDataFill: string;
  /** Fill for the selected country (overrides the choropleth when set). */
  selectedFill: string;
  /** Fill for disabled countries. */
  disabledFill: string;
  /** Color of country/area labels. */
  labelFill: string;
  /** Halo (stroke) behind labels so they stay legible over any fill. */
  labelHalo: string;
  /** Border/divider color for the map container (adapts to the theme). */
  border: string;
  /** Accent used for focus rings, selection highlights and legend emphasis. */
  accent: string;
  /** Tooltip background. */
  tooltipBackground: string;
  /** Tooltip text color. */
  tooltipColor: string;
}

export type ResolvedTheme = {
  /** Resolved name; `auto` collapses to `light` or `dark`, `none` stays `none`. */
  name: "light" | "dark" | "none";
  palette: ThemePalette;
};

export const LIGHT_THEME: ThemePalette = {
  primary: "#d7dee5",
  background: "transparent",
  countryFill: "#d7dee5",
  countryHoverFill: "#bfdbfe",
  countryStroke: "#ffffff",
  hoverStroke: "#3b82f6",
  selectedStroke: "#1d4ed8",
  contextFill: "#eef2f5",
  noDataFill: "#e5e7eb",
  selectedFill: "#93c5fd",
  disabledFill: "#cbd5e1",
  labelFill: "#334155",
  labelHalo: "rgb(255 255 255 / 70%)",
  border: "rgb(15 23 42 / 12%)",
  accent: "#2563eb",
  tooltipBackground: "#0f172a",
  tooltipColor: "#ffffff",
};

export const DARK_THEME: ThemePalette = {
  primary: "#334155",
  background: "#0b1220",
  countryFill: "#334155",
  countryHoverFill: "#3b82f6",
  countryStroke: "#0b1220",
  hoverStroke: "#60a5fa",
  selectedStroke: "#93c5fd",
  contextFill: "#1e293b",
  noDataFill: "#1e293b",
  selectedFill: "#60a5fa",
  disabledFill: "#475569",
  labelFill: "#e2e8f0",
  labelHalo: "rgb(11 18 32 / 75%)",
  border: "rgb(226 232 240 / 16%)",
  accent: "#60a5fa",
  tooltipBackground: "#1e293b",
  tooltipColor: "#f8fafc",
};

/** Map each palette role to the CSS custom property the SVG renderer reads. */
export const THEME_CSS_VARS: Record<keyof ThemePalette, string> = {
  primary: "--wm-primary",
  background: "--wm-background",
  countryFill: "--wm-country-fill",
  countryHoverFill: "--wm-country-hover-fill",
  countryStroke: "--wm-country-stroke",
  hoverStroke: "--wm-hover-stroke",
  selectedStroke: "--wm-selected-stroke",
  contextFill: "--wm-context-fill",
  noDataFill: "--wm-nodata-fill",
  disabledFill: "--wm-disabled-fill",
  selectedFill: "--wm-selected-fill",
  labelFill: "--wm-label-fill",
  labelHalo: "--wm-label-halo",
  border: "--wm-border",
  accent: "--wm-accent",
  tooltipBackground: "--wm-tooltip-background",
  tooltipColor: "--wm-tooltip-color",
};

export function prefersDarkMode(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveTheme(
  theme: ThemeName = "light",
  overrides?: Partial<ThemePalette>,
  prefersDark: boolean = prefersDarkMode(),
): ResolvedTheme {
  const baseName: "light" | "dark" = theme === "auto"
    ? prefersDark
      ? "dark"
      : "light"
    : theme === "dark"
      ? "dark"
      : "light";
  const base = baseName === "dark" ? DARK_THEME : LIGHT_THEME;
  let palette: ThemePalette = overrides ? { ...base, ...overrides } : base;
  if (overrides?.primary) palette = deriveFromPrimary(palette, overrides);
  return { name: theme === "none" ? "none" : baseName, palette };
}

function lighten(color: string, amount: number): string {
  return interpolateColor(color, "#ffffff", amount);
}

function darken(color: string, amount: number): string {
  return interpolateColor(color, "#000000", amount);
}

/**
 * Derive a cohesive palette from a single `primary` color. Roles the caller
 * explicitly set in `overrides` are left untouched so they always win.
 */
function deriveFromPrimary(palette: ThemePalette, overrides: Partial<ThemePalette>): ThemePalette {
  const primary = overrides.primary as string;
  const result: ThemePalette = { ...palette };
  if (overrides.countryFill === undefined) result.countryFill = primary;
  if (overrides.countryHoverFill === undefined) result.countryHoverFill = lighten(primary, 0.3);
  if (overrides.contextFill === undefined) result.contextFill = lighten(primary, 0.62);
  if (overrides.noDataFill === undefined) result.noDataFill = lighten(primary, 0.48);
  if (overrides.disabledFill === undefined) result.disabledFill = interpolateColor(primary, "#9ca3af", 0.55);
  if (overrides.selectedFill === undefined) result.selectedFill = darken(primary, 0.28);
  return result;
}

/** Set (or, for `none`, clear) the theme CSS variables on an element. */
export function applyThemeToElement(element: HTMLElement, theme: ResolvedTheme): void {
  if (theme.name === "none") {
    for (const cssVar of Object.values(THEME_CSS_VARS)) element.style.removeProperty(cssVar);
    return;
  }
  for (const key of Object.keys(THEME_CSS_VARS) as (keyof ThemePalette)[]) {
    element.style.setProperty(THEME_CSS_VARS[key], theme.palette[key]);
  }
}
