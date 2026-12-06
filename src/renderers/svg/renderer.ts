import { geoPath } from "d3-geo";
import type { CountryFeature } from "../../data/types.js";
import type { MapRenderer, RendererCallbacks, RenderModel, RenderRegion } from "../../core/types.js";
import { createProjection, featurePath } from "../../geometry/projection.js";
import { attachPanZoom } from "../../geometry/viewport.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function createSvgElement<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NS, name);
}

function applyStyle(path: SVGPathElement, region: RenderRegion) {
  const { style } = region;
  const fill = style.fill ?? (region.disabled
    ? "var(--wm-disabled-fill)"
    : region.selected
      ? "var(--wm-selected-fill)"
      : region.hovered
        ? "var(--wm-country-hover-fill)"
        : !region.interactive
          ? "var(--wm-context-fill)"
          : region.state === "noData"
            ? "var(--wm-nodata-fill)"
            : region.color ?? "var(--wm-country-fill)");
  const stroke = style.stroke ?? (region.selected
    ? "var(--wm-selected-stroke)"
    : region.hovered || region.focused
      ? "var(--wm-hover-stroke)"
      : "var(--wm-country-stroke)");
  const strokeWidth = style.strokeWidth ?? (region.selected ? 1.6 : region.hovered || region.focused ? 1.2 : 0.6);
  path.style.fill = fill;
  path.style.stroke = stroke;
  path.style.strokeWidth = String(strokeWidth);
  path.style.opacity = String(style.opacity ?? (region.disabled ? 0.5 : 1));
  path.style.cursor = style.cursor ?? (region.interactive && !region.disabled ? "pointer" : "default");
  path.style.filter = style.filter ?? "";
}

export class SvgRenderer implements MapRenderer {
  private readonly svg: SVGSVGElement;
  private readonly mapGroup: SVGGElement;
  private readonly contextGroup: SVGGElement;
  private readonly regionGroup: SVGGElement;
  private readonly labelGroup: SVGGElement;
  private readonly contextPaths = new Map<string, SVGPathElement>();
  private readonly countryPaths = new Map<string, SVGPathElement>();
  private readonly features = new Map<string, CountryFeature>();
  private readonly regions = new Map<string, RenderRegion>();
  private model?: RenderModel;
  private readonly detachPanZoom: () => void;

  constructor(private readonly container: HTMLElement, private readonly callbacks: RendererCallbacks) {
    this.svg = createSvgElement("svg");
    this.svg.classList.add("wm-svg");
    this.svg.setAttribute("role", "group");
    this.mapGroup = createSvgElement("g");
    this.contextGroup = createSvgElement("g");
    this.regionGroup = createSvgElement("g");
    this.labelGroup = createSvgElement("g");
    this.labelGroup.setAttribute("pointer-events", "none");
    this.mapGroup.append(this.contextGroup, this.regionGroup, this.labelGroup);
    this.svg.append(this.mapGroup);
    this.container.append(this.svg);
    this.detachPanZoom = attachPanZoom(this.svg, {
      getViewport: () => this.model?.viewport ?? { scale: 1, x: 0, y: 0 },
      onChange: callbacks.onViewportChange,
      isZoomEnabled: () => this.model?.interactive.zoom ?? false,
      isPanEnabled: () => this.model?.interactive.pan ?? false,
    });
  }

  update(model: RenderModel): void {
    this.model = model;
    this.svg.setAttribute("aria-label", model.ariaLabel);
    const width = Math.max(1, this.container.clientWidth || 960);
    const height = Math.max(1, this.container.clientHeight || 500);
    this.svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const projection = createProjection(model.projection, model.fitFeatures, width, height);
    this.features.clear();
    this.regions.clear();
    for (const region of [...model.contextRegions, ...model.regions]) {
      this.features.set(region.key, region.feature);
      this.regions.set(region.key, region);
    }

    this.syncPaths(this.contextGroup, this.contextPaths, model.contextRegions, projection, false);
    this.syncPaths(this.regionGroup, this.countryPaths, model.regions, projection, true);
    this.syncLabels(model, projection);
    this.mapGroup.setAttribute(
      "transform",
      `translate(${model.viewport.x} ${model.viewport.y}) scale(${model.viewport.scale})`,
    );
  }

  private syncPaths(
    group: SVGGElement,
    paths: Map<string, SVGPathElement>,
    regions: RenderRegion[],
    projection: ReturnType<typeof createProjection>,
    interactiveGroup: boolean,
  ) {
    const active = new Set(regions.map((region) => region.key));
    for (const [key, path] of paths) {
      if (!active.has(key)) {
        path.remove();
        paths.delete(key);
      }
    }

    for (const region of regions) {
      let path = paths.get(region.key);
      if (!path) {
        path = createSvgElement("path");
        path.dataset.countryId = region.key;
        this.bindPath(path, interactiveGroup);
        paths.set(region.key, path);
        group.append(path);
      }
      path.setAttribute("d", featurePath(region.feature, projection));
      path.setAttribute("class", `wm-country${region.className ? ` ${region.className}` : ""}${region.selected ? " is-selected" : ""}${region.disabled ? " is-disabled" : ""}`);
      if (region.feature.properties.iso2) path.dataset.iso2 = region.feature.properties.iso2;
      else delete path.dataset.iso2;
      path.dataset.selected = String(region.selected);
      path.dataset.disabled = String(region.disabled);
      path.setAttribute("aria-label", `${region.feature.properties.name}${region.value === null ? "" : `: ${String(region.value)}`}`);
      path.setAttribute("role", interactiveGroup && region.interactive ? "button" : "img");
      path.tabIndex = interactiveGroup && region.interactive && !region.disabled && this.model?.interactive.keyboard ? 0 : -1;
      if (region.href) path.dataset.href = region.href;
      else delete path.dataset.href;
      applyStyle(path, region);
    }
  }

  private bindPath(path: SVGPathElement, interactiveGroup: boolean) {
    if (!interactiveGroup) return;
    const region = () => this.regions.get(path.dataset.countryId ?? "");
    path.addEventListener("pointermove", (event) => {
      const current = region();
      if (current?.interactive && !current.disabled) this.callbacks.onHover(current.feature, event);
    });
    path.addEventListener("pointerleave", () => this.callbacks.onHover(null));
    path.addEventListener("click", (event) => {
      const current = region();
      if (current?.interactive && !current.disabled) this.callbacks.onClick(current.feature, event);
    });
    path.addEventListener("focus", () => {
      const current = region();
      if (current) this.callbacks.onFocus(current.feature);
    });
    path.addEventListener("blur", () => this.callbacks.onFocus(null));
    path.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const current = region();
      if (!current?.interactive || current.disabled) return;
      event.preventDefault();
      this.callbacks.onClick(current.feature, event);
    });
  }

  private syncLabels(model: RenderModel, projection: ReturnType<typeof createProjection>) {
    this.labelGroup.replaceChildren();
    if (!model.labels) return;
    const path = geoPath(projection);
    for (const region of model.regions) {
      if (!region.label) continue;
      const bounds = path.bounds(region.feature);
      const width = bounds[1][0] - bounds[0][0];
      if (width < (model.labels.minWidth ?? 18)) continue;
      const [x, y] = path.centroid(region.feature);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const text = createSvgElement("text");
      text.classList.add("wm-label");
      text.setAttribute("x", String(x));
      text.setAttribute("y", String(y));
      text.setAttribute("text-anchor", "middle");
      text.style.fill = model.labels.fill ?? "var(--wm-label-fill)";
      text.style.fontSize = `${model.labels.fontSize ?? 10}px`;
      text.textContent = region.label;
      this.labelGroup.append(text);
    }
  }

  resize(): void {
    if (this.model) this.update(this.model);
  }

  focusCountry(id: string): void {
    this.countryPaths.get(id)?.focus();
  }

  destroy(): void {
    this.detachPanZoom();
    this.svg.remove();
    this.contextPaths.clear();
    this.countryPaths.clear();
    this.features.clear();
    this.regions.clear();
  }
}
