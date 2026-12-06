import { asDataset, FeatureIndex } from "../core/feature-index.js";
import { buildRenderModel } from "../core/model.js";
import { validateScope } from "../core/scope.js";
import { applyThemeToElement, prefersDarkMode, resolveTheme } from "../core/theme.js";
import { TooltipController } from "../core/tooltip.js";
import type {
  CountryFeature,
  MapDataset,
} from "../data/types.js";
import type {
  MapEvent,
  MapRenderer,
  MapMode,
  MapScope,
  RegionData,
  RenderModel,
  RenderRegion,
  Viewport,
  WorldMapInstance,
  WorldMapOptions,
} from "../core/types.js";
import type { ResolvedTheme } from "../core/theme.js";
import { SvgRenderer } from "../renderers/svg/renderer.js";
import { PixelRenderer } from "../renderers/pixel/renderer.js";
import { updateLegend } from "./legend.js";

const mergeOptions = (current: WorldMapOptions, next: Partial<WorldMapOptions>): WorldMapOptions => ({
  ...current,
  ...next,
  interactive: { ...current.interactive, ...next.interactive },
  styles: { ...current.styles, ...next.styles },
  pixel: { ...current.pixel, ...next.pixel },
  globe: { ...current.globe, ...next.globe },
});

export function createWorldMap(target: HTMLElement | string, initialOptions: WorldMapOptions = {}): WorldMapInstance {
  const host = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!host) throw new Error("World map target element was not found.");

  const initialDataset = asDataset(initialOptions.features);
  if (!initialDataset) {
    throw new Error("The lightweight map API requires `features`. Pass a dataset or use the default @world-map/core entry point.");
  }
  let options: WorldMapOptions = { mode: "svg", scope: { type: "world" }, ...initialOptions };
  let dataset: MapDataset = initialDataset;
  let index = new FeatureIndex(dataset);
  let renderer: MapRenderer | undefined;
  let rendererMode: MapMode | undefined;
  let model: RenderModel | undefined;
  let selected = new Set(options.selectedIds ?? options.defaultSelectedIds ?? []);
  let hoveredId: string | undefined;
  let focusedId: string | undefined;
  let viewport: Viewport = { scale: 1, x: 0, y: 0 };
  let destroyed = false;
  let rendererGeneration = 0;
  let themeRef: ResolvedTheme | undefined;

  const root = document.createElement("div");
  const stage = document.createElement("div");
  stage.className = "wm-stage";
  root.append(stage);
  host.append(root);
  const tooltip = new TooltipController(root);

  const handleThemeMedia = () => {
    if (destroyed || options.theme !== "auto" || !themeRef) return;
    if (prefersDarkMode() === (themeRef.name === "dark")) return;
    render();
  };
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", handleThemeMedia);
  }

  const regionFor = (feature: CountryFeature): RenderRegion | undefined =>
    model?.regions.find((region) => region.feature.id === feature.id);

  const mapEvent = (feature: CountryFeature, originalEvent?: Event, selectedIds = [...selected]): MapEvent => {
    const region = regionFor(feature);
    return {
      feature,
      datum: region?.datum,
      value: region?.value ?? null,
      selectedIds,
      mode: options.mode ?? "svg",
      originalEvent,
    };
  };

  const createRenderer = (mode: MapMode): MapRenderer => {
    const callbacks = {
      onHover: handleHover,
      onClick: handleClick,
      onFocus: handleFocus,
      onViewportChange: handleViewport,
    };
    return mode === "pixel" ? new PixelRenderer(stage, callbacks) : new SvgRenderer(stage, callbacks);
  };

  const render = () => {
    if (destroyed) return;
    validateScope(options.scope ?? { type: "world" }, index);
    const theme = resolveTheme(options.theme, options.themeColors);
    themeRef = theme;
    model = buildRenderModel({ options, index, selectedIds: selected, hoveredId, focusedId, viewport, theme });
    const themeClass = theme.name === "none" ? "" : ` wm-theme-${theme.name}`;
    root.className = `wm-root${themeClass}${options.className ? ` ${options.className}` : ""}`;
    applyThemeToElement(root, theme);
    root.dataset.mode = options.mode ?? "svg";
    tooltip.configure(options.tooltip);
    updateLegend(root, options, index);

    const mode = options.mode ?? "svg";
    if (rendererMode !== mode) {
      const generation = ++rendererGeneration;
      renderer?.destroy();
      renderer = undefined;
      stage.replaceChildren();
      rendererMode = mode;
      if (mode === "globe") {
        const loading = document.createElement("div");
        loading.className = "wm-loading";
        loading.textContent = "Loading globe…";
        stage.append(loading);
        void import("../renderers/globe/renderer.js").then(({ GlobeRenderer }) => {
          if (destroyed || generation !== rendererGeneration) return;
          stage.replaceChildren();
          const globe = new GlobeRenderer(stage, {
            onHover: handleHover,
            onClick: handleClick,
            onFocus: handleFocus,
            onViewportChange: handleViewport,
          });
          renderer = globe;
          if (model) globe.update(model);
        }).catch((error: unknown) => {
          if (destroyed || generation !== rendererGeneration) return;
          stage.replaceChildren();
          const message = document.createElement("div");
          message.className = "wm-loading";
          message.textContent = "Globe mode could not load. Install the optional \"three\" dependency and try again.";
          stage.append(message);
          console.error(error);
        });
        return;
      }
      renderer = createRenderer(mode);
    }
    if (!renderer) return;
    renderer.update(model);
  };

  function handleViewport(next: Viewport) {
    viewport = next;
    options.onViewportChange?.(next);
    // SVG and canvas need a shared-model update. The globe owns its camera
    // and redraws directly, so rebuilding its texture here would be wasteful.
    if (options.mode !== "globe") render();
  }

  function handleFocus(feature: CountryFeature | null) {
    const next = feature?.id;
    if (focusedId === next) return;
    focusedId = next;
    render();
  }

  function handleHover(feature: CountryFeature | null, originalEvent?: Event) {
    if (options.interactive?.hover === false) return;
    const next = feature?.id;
    if (hoveredId !== next) {
      hoveredId = next;
      render();
    }
    if (!feature) {
      tooltip.hide();
      options.onHover?.(null);
      return;
    }
    const region = regionFor(feature);
    if (region && originalEvent && "clientX" in originalEvent) {
      tooltip.show(
        { feature, datum: region.datum, value: region.value, selected: selected.has(feature.id) },
        (originalEvent as MouseEvent).clientX,
        (originalEvent as MouseEvent).clientY,
      );
    }
    options.onHover?.(mapEvent(feature, originalEvent));
  }

  function handleClick(feature: CountryFeature, originalEvent?: Event) {
    const region = regionFor(feature);
    if (!region || region.disabled) return;
    let nextIds = [...selected];
    const selectionEnabled = options.interactive?.select !== false;
    if (selectionEnabled) {
      if (options.interactive?.multiSelect) {
        nextIds = selected.has(feature.id) ? nextIds.filter((id) => id !== feature.id) : [...nextIds, feature.id];
      } else {
        nextIds = selected.has(feature.id) ? [] : [feature.id];
      }
    }
    const event = mapEvent(feature, originalEvent, nextIds);
    options.onClick?.(event);
    if (selectionEnabled) {
      if (options.selectedIds === undefined) {
        selected = new Set(nextIds);
        render();
      }
      options.onSelectionChange?.(nextIds, event);
    }
    if (region.href && options.interactive?.links !== false && !originalEvent?.defaultPrevented) {
      window.location.href = region.href;
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    if (options.interactive?.select === false) return;
    if (selected.size === 0) return;
    selected = new Set();
    render();
    options.onSelectionChange?.([]);
  }
  root.addEventListener("keydown", handleKeydown);

  const resizeObserver = typeof ResizeObserver === "undefined"
    ? undefined
    : new ResizeObserver(() => renderer?.resize());
  resizeObserver?.observe(stage);

  render();

  return {
    element: root,
    getOptions: () => ({ ...options }),
    getSelectedIds: () => [...selected],
    setSelectedIds(ids) {
      selected = new Set(ids);
      render();
    },
    update(next) {
      const previousFeatures = options.features;
      options = mergeOptions(options, next);
      if (next.selectedIds) selected = new Set(next.selectedIds);
      if (previousFeatures !== options.features) {
        const nextDataset = asDataset(options.features);
        if (!nextDataset) throw new Error("The lightweight map API requires `features` when replacing the dataset.");
        dataset = nextDataset;
        index = new FeatureIndex(dataset);
      }
      render();
    },
    setMode(mode) {
      options = { ...options, mode };
      render();
    },
    setScope(scope: MapScope) {
      options = { ...options, scope };
      viewport = { scale: 1, x: 0, y: 0 };
      render();
    },
    setData(data: RegionData) {
      options = { ...options, data };
      render();
    },
    focusCountry(id) {
      const feature = index.require(id);
      renderer?.focusCountry?.(feature.id);
    },
    resize() {
      renderer?.resize();
    },
    destroy() {
      destroyed = true;
      rendererGeneration += 1;
      root.removeEventListener("keydown", handleKeydown);
      if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
        window.matchMedia("(prefers-color-scheme: dark)").removeEventListener?.("change", handleThemeMedia);
      }
      resizeObserver?.disconnect();
      renderer?.destroy();
      tooltip.destroy();
      root.remove();
    },
  };
}
