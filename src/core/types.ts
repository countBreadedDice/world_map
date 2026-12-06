import type { ThemeName, ThemePalette, ResolvedTheme } from "./theme.js";
import type { CountryFeature, MapDataset } from "../data/types.js";

export type MapMode = "svg" | "pixel" | "globe";
export type ProjectionName = "naturalEarth1" | "mercator" | "equirectangular";
export type RegionValue = number | string | null;

export type MapScope =
  | { type: "world" }
  | { type: "continent"; id: string }
  | { type: "area"; id: string }
  | { type: "area"; countries: string[] }
  | { type: "countries"; ids: string[] };

export interface RegionDatum {
  value?: RegionValue;
  color?: string;
  label?: string;
  tooltip?: unknown;
  href?: string;
  disabled?: boolean;
  /** SVG-specific class added to the country's path. */
  className?: string;
  style?: RegionStyle;
  meta?: Record<string, unknown>;
}

export type RegionInput = RegionValue | RegionDatum;
export type RegionData = Record<string, RegionInput>;

export interface RegionStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  cursor?: string;
  filter?: string;
}

export type RegionState = "base" | "hover" | "focus" | "selected" | "disabled" | "noData";

export interface ResolvedRegionDatum extends RegionDatum {
  key: string;
  value: RegionValue;
}

export interface StyleContext {
  feature: CountryFeature;
  datum?: ResolvedRegionDatum;
  value: RegionValue;
  state: RegionState;
  selected: boolean;
  hovered: boolean;
  focused: boolean;
  disabled: boolean;
}

export type StyleResolver = (context: StyleContext) => RegionStyle;
export type StyleSetting = RegionStyle | StyleResolver;

export interface LinearColorScale {
  type: "linear";
  domain?: [number, number];
  range: [string, string, ...string[]];
  clamp?: boolean;
}

export interface ThresholdColorScale {
  type: "threshold";
  domain: number[];
  range: string[];
}

export interface OrdinalColorScale {
  type: "ordinal";
  domain?: string[];
  range: string[];
}

export type ColorScale =
  | LinearColorScale
  | ThresholdColorScale
  | OrdinalColorScale
  | ((value: RegionValue, feature: CountryFeature) => string | undefined);

export interface InteractionOptions {
  hover?: boolean;
  select?: boolean;
  multiSelect?: boolean;
  zoom?: boolean;
  pan?: boolean;
  keyboard?: boolean;
  links?: boolean;
}

export interface LabelContext {
  feature: CountryFeature;
  datum?: ResolvedRegionDatum;
  value: RegionValue;
}

export interface LabelOptions {
  format?: (context: LabelContext) => string | undefined;
  /** Hide labels whose projected bounding-box width is below this value. */
  minWidth?: number;
  fill?: string;
  fontSize?: number;
}

export interface TooltipContext extends LabelContext {
  selected: boolean;
}

export interface TooltipOptions {
  render?: (context: TooltipContext) => string | Node | null | undefined;
  className?: string;
}

export interface LegendOptions {
  position?: "top" | "bottom" | "left" | "right";
  title?: string;
  format?: (value: number | string) => string;
}

export interface PixelOptions {
  /** Approximate CSS-pixel size of one rendered map pixel. */
  size?: number;
  palette?: string[];
  snapColors?: boolean;
  background?: string;
}

export interface GlobeOptions {
  /** Width of the generated equirectangular texture. Height is width / 2. */
  textureResolution?: number;
  autoRotate?: boolean;
  autoRotateSpeed?: number;
  background?: string;
  camera?: {
    lat?: number;
    lon?: number;
    zoom?: number;
  };
}

export interface Viewport {
  scale: number;
  x: number;
  y: number;
}

export interface MapEvent {
  feature: CountryFeature;
  datum?: ResolvedRegionDatum;
  value: RegionValue;
  selectedIds: string[];
  mode: MapMode;
  originalEvent?: Event;
}

export interface WorldMapOptions {
  mode?: MapMode;
  /** Defaults to the bundled world dataset. Pass a partial dataset to reduce bundle size. */
  features?: MapDataset | CountryFeature[];
  scope?: MapScope;
  data?: RegionData;
  fit?: "scope" | "world";
  context?: "none" | "world";
  theme?: ThemeName;
  /** Override individual palette roles. Applies to every renderer (SVG, pixel, globe). */
  themeColors?: Partial<ThemePalette>;
  className?: string;
  ariaLabel?: string;
  colorScale?: ColorScale;
  styles?: {
    base?: StyleSetting;
    hover?: StyleSetting;
    focus?: StyleSetting;
    selected?: StyleSetting;
    disabled?: StyleSetting;
    noData?: StyleSetting;
  };
  interactive?: InteractionOptions;
  selectedIds?: string[];
  defaultSelectedIds?: string[];
  labels?: boolean | LabelOptions;
  tooltip?: boolean | TooltipOptions;
  legend?: boolean | LegendOptions;
  projection?: ProjectionName;
  pixel?: PixelOptions;
  globe?: GlobeOptions;
  onHover?: (event: MapEvent | null) => void;
  onClick?: (event: MapEvent) => void;
  onSelectionChange?: (ids: string[], event?: MapEvent) => void;
  onViewportChange?: (viewport: Viewport) => void;
}

export interface WorldMapInstance {
  readonly element: HTMLElement;
  getOptions(): WorldMapOptions;
  getSelectedIds(): string[];
  setSelectedIds(ids: string[]): void;
  update(options: Partial<WorldMapOptions>): void;
  setMode(mode: MapMode): void;
  setScope(scope: MapScope): void;
  setData(data: RegionData): void;
  focusCountry(id: string): void;
  resize(): void;
  destroy(): void;
}

export interface RenderRegion extends StyleContext {
  key: string;
  color?: string;
  label?: string;
  tooltip?: unknown;
  href?: string;
  className?: string;
  style: RegionStyle;
  interactive: boolean;
  meta?: Record<string, unknown>;
}

export interface RenderModel {
  mode: MapMode;
  regions: RenderRegion[];
  contextRegions: RenderRegion[];
  allFeatures: CountryFeature[];
  fitFeatures: CountryFeature[];
  projection: ProjectionName;
  viewport: Viewport;
  theme: ResolvedTheme;
  labels: false | LabelOptions;
  interactive: Required<InteractionOptions>;
  pixel: Required<PixelOptions>;
  globe: Required<Omit<GlobeOptions, "camera">> & { camera: NonNullable<GlobeOptions["camera"]> };
  ariaLabel: string;
}

export interface RendererCallbacks {
  onHover(feature: CountryFeature | null, originalEvent?: Event): void;
  onClick(feature: CountryFeature, originalEvent?: Event): void;
  onFocus(feature: CountryFeature | null): void;
  onViewportChange(viewport: Viewport): void;
}

export interface MapRenderer {
  update(model: RenderModel): void;
  resize(): void;
  destroy(): void;
  focusCountry?(id: string): void;
}
