import type { CountryFeature } from "../data/types.js";
import { applyPrimaryToScale, createColorResolver } from "./colors.js";
import { FeatureIndex } from "./feature-index.js";
import { resolveScope } from "./scope.js";
import type {
  LabelOptions,
  RegionData,
  RegionInput,
  RegionStyle,
  RegionState,
  RenderModel,
  RenderRegion,
  ResolvedRegionDatum,
  StyleContext,
  StyleSetting,
  WorldMapOptions,
} from "./types.js";
import type { ResolvedTheme } from "./theme.js";

export function normalizeData(data: RegionData | undefined, index: FeatureIndex) {
  const result = new Map<string, ResolvedRegionDatum>();
  if (!data) return { result, rawValues: {} as Record<string, ResolvedRegionDatum | undefined> };

  for (const [key, input] of Object.entries(data)) {
    const feature = index.get(key);
    // A partial dataset may intentionally be used with a complete data object.
    if (!feature) continue;
    const datum: ResolvedRegionDatum =
      input !== null && typeof input === "object"
        ? { ...input, key, value: input.value ?? null }
        : { key, value: input };
    result.set(feature.id, datum);
  }

  const rawValues: Record<string, ResolvedRegionDatum | undefined> = {};
  for (const [id, datum] of result) rawValues[id] = datum;
  return { result, rawValues };
}

function resolveSetting(setting: StyleSetting | undefined, context: StyleContext): RegionStyle {
  return typeof setting === "function" ? setting(context) : (setting ?? {});
}

function primaryState(input: {
  disabled: boolean;
  selected: boolean;
  focused: boolean;
  hovered: boolean;
  noData: boolean;
}): RegionState {
  if (input.disabled) return "disabled";
  if (input.selected) return "selected";
  if (input.focused) return "focus";
  if (input.hovered) return "hover";
  if (input.noData) return "noData";
  return "base";
}

export interface BuildModelInput {
  options: WorldMapOptions;
  index: FeatureIndex;
  selectedIds: ReadonlySet<string>;
  hoveredId?: string;
  focusedId?: string;
  viewport: { scale: number; x: number; y: number };
  theme: ResolvedTheme;
}

export function buildRenderModel({ options, index, selectedIds, hoveredId, focusedId, viewport, theme }: BuildModelInput): RenderModel {
  const scope = options.scope ?? { type: "world" };
  const scopedFeatures = resolveScope(scope, index);
  const scopedKeys = new Set(scopedFeatures.map((feature) => feature.id));
  const { result: data, rawValues } = normalizeData(options.data, index);
  const effectiveColorScale = options.themeColors?.primary
    ? applyPrimaryToScale(options.colorScale, options.themeColors.primary)
    : options.colorScale;
  const colorResolver = createColorResolver(effectiveColorScale, rawValues);
  const labels: false | LabelOptions = options.labels
    ? typeof options.labels === "object"
      ? options.labels
      : {}
    : false;

  const createRegion = (feature: CountryFeature, interactive: boolean): RenderRegion => {
    const datum = data.get(feature.id);
    const selected = selectedIds.has(feature.id);
    const hovered = interactive && hoveredId === feature.id;
    const focused = interactive && focusedId === feature.id;
    const disabled = Boolean(datum?.disabled);
    const noData = Boolean(options.colorScale) && (datum?.value === null || datum === undefined);
    const state = primaryState({ disabled, selected, focused, hovered, noData });
    const baseContext: StyleContext = {
      feature,
      datum,
      value: datum?.value ?? null,
      state,
      selected,
      hovered,
      focused,
      disabled,
    };
    const scaleColor = interactive && options.colorScale
      ? colorResolver(datum?.value ?? null, feature)
      : undefined;
    const explicitColor = interactive ? datum?.color : undefined;
    const style: RegionStyle = {
      ...resolveSetting(options.styles?.base, baseContext),
      ...(noData ? resolveSetting(options.styles?.noData, baseContext) : {}),
      ...datum?.style,
      ...(explicitColor !== undefined ? { fill: explicitColor } : {}),
      ...(hovered ? resolveSetting(options.styles?.hover, baseContext) : {}),
      ...(focused ? resolveSetting(options.styles?.focus, baseContext) : {}),
      ...(selected ? resolveSetting(options.styles?.selected, baseContext) : {}),
      ...(disabled ? resolveSetting(options.styles?.disabled, baseContext) : {}),
      ...(!interactive ? { opacity: 0.3, cursor: "default" } : {}),
    };
    const labelContext = { feature, datum, value: datum?.value ?? null };
    const label = datum?.label ?? (labels && labels.format ? labels.format(labelContext) : feature.properties.name);

    return {
      ...baseContext,
      key: feature.id,
      color: scaleColor,
      label,
      tooltip: datum?.tooltip,
      href: datum?.href,
      className: datum?.className,
      style,
      interactive,
      meta: datum?.meta,
    };
  };

  const regions = scopedFeatures.map((feature) => createRegion(feature, true));
  const contextRegions = options.context === "world"
    ? index.features.filter((feature) => !scopedKeys.has(feature.id)).map((feature) => createRegion(feature, false))
    : [];

  return {
    mode: options.mode ?? "svg",
    regions,
    contextRegions,
    allFeatures: index.features,
    fitFeatures: options.fit === "world" ? index.features : scopedFeatures,
    projection: options.projection ?? "naturalEarth1",
    viewport,
    theme,
    labels,
    interactive: {
      hover: options.interactive?.hover ?? true,
      select: options.interactive?.select ?? true,
      multiSelect: options.interactive?.multiSelect ?? false,
      zoom: options.interactive?.zoom ?? true,
      pan: options.interactive?.pan ?? true,
      keyboard: options.interactive?.keyboard ?? true,
      links: options.interactive?.links ?? true,
    },
    pixel: {
      size: options.pixel?.size ?? 4,
      palette: options.pixel?.palette ?? [],
      snapColors: options.pixel?.snapColors ?? false,
      background: options.pixel?.background ?? "transparent",
    },
    globe: {
      textureResolution: options.globe?.textureResolution ?? 2048,
      autoRotate: options.globe?.autoRotate ?? false,
      autoRotateSpeed: options.globe?.autoRotateSpeed ?? 0.25,
      background: options.globe?.background ?? "transparent",
      camera: options.globe?.camera ?? {},
    },
    ariaLabel: options.ariaLabel ?? "Interactive world map",
  };
}
