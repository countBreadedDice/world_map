export { createWorldMap } from "./vanilla/create-world-map.js";
export { renderWorldMapToSvg } from "./renderers/svg/static.js";
export { defineArea } from "./data/types.js";
export { world } from "./data/world.js";
export { manifest } from "./data/manifest.js";
export { FeatureIndex, asDataset, normalizeId } from "./core/feature-index.js";
export { resolveScope, validateScope } from "./core/scope.js";
export { interpolateColor } from "./core/colors.js";
export {
  resolveTheme,
  prefersDarkMode,
  applyThemeToElement,
  LIGHT_THEME,
  DARK_THEME,
  THEME_CSS_VARS,
} from "./core/theme.js";

export type { AreaDefinition, CountryFeature, CountryProperties, MapDataset } from "./data/types.js";
export type {
  ColorScale,
  GlobeOptions,
  InteractionOptions,
  LabelOptions,
  LegendOptions,
  MapEvent,
  MapMode,
  MapScope,
  PixelOptions,
  ProjectionName,
  RegionData,
  RegionDatum,
  RegionInput,
  RegionStyle,
  RegionValue,
  StyleContext,
  StyleResolver,
  TooltipOptions,
  Viewport,
  WorldMapInstance,
  WorldMapOptions,
} from "./core/types.js";
export type { ThemeName, ThemePalette, ResolvedTheme } from "./core/theme.js";
export type { StaticSvgOptions } from "./renderers/svg/static.js";
