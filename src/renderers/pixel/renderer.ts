import { geoPath, type GeoProjection } from "d3-geo";
import { LIGHT_THEME, type ThemePalette } from "../../core/theme.js";
import type {
  MapRenderer,
  RendererCallbacks,
  RenderModel,
  RenderRegion,
} from "../../core/types.js";
import type { CountryFeature } from "../../data/types.js";
import { createProjection, findFeatureAtPoint } from "../../geometry/projection.js";
import { attachPanZoom } from "../../geometry/viewport.js";

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseRgbComponent(component: string): number | undefined {
  const value = component.trim();
  if (!value) return undefined;
  if (value.endsWith("%")) {
    const percentage = Number(value.slice(0, -1));
    return Number.isFinite(percentage)
      ? Math.min(255, Math.max(0, Math.round(percentage * 2.55)))
      : undefined;
  }
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.min(255, Math.max(0, Math.round(number)))
    : undefined;
}

/** Parse the RGB portion of hex, rgb(), and rgba() colors. */
function parseRgbColor(color: string): RgbColor | undefined {
  const value = color.trim();
  if (value.startsWith("#")) {
    const hex = value.slice(1);
    if (/^[\da-f]{3,4}$/i.test(hex)) {
      return {
        r: parseInt(`${hex[0]}${hex[0]}`, 16),
        g: parseInt(`${hex[1]}${hex[1]}`, 16),
        b: parseInt(`${hex[2]}${hex[2]}`, 16),
      };
    }
    if (/^(?:[\da-f]{6}|[\da-f]{8})$/i.test(hex)) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
      };
    }
    return undefined;
  }

  const match = /^rgba?\((.*)\)$/i.exec(value);
  const body = match?.[1];
  if (!body) return undefined;
  // Also accept the modern `rgb(1 2 3 / 50%)` spelling. Alpha does not
  // participate in palette distance; the palette entry's own alpha is kept.
  const channels = body.split("/", 1)[0]?.trim() ?? "";
  const components = channels.includes(",")
    ? channels.split(",").map((component) => component.trim())
    : channels.split(/\s+/);
  if (components.length < 3) return undefined;
  const r = parseRgbComponent(components[0] ?? "");
  const g = parseRgbComponent(components[1] ?? "");
  const b = parseRgbComponent(components[2] ?? "");
  return r === undefined || g === undefined || b === undefined ? undefined : { r, g, b };
}

function createColorSnapper(model: RenderModel): (color: string) => string {
  if (!model.pixel.snapColors || model.pixel.palette.length === 0) {
    return (color) => color;
  }

  const palette = model.pixel.palette.flatMap((color) => {
    const rgb = parseRgbColor(color);
    return rgb ? [{ source: color.trim(), rgb }] : [];
  });
  if (palette.length === 0) return (color) => color;

  const cache = new Map<string, string>();
  return (color) => {
    const cached = cache.get(color);
    if (cached !== undefined) return cached;
    const rgb = parseRgbColor(color);
    if (!rgb) {
      cache.set(color, color);
      return color;
    }

    let nearest = palette[0]!;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const candidate of palette) {
      const red = rgb.r - candidate.rgb.r;
      const green = rgb.g - candidate.rgb.g;
      const blue = rgb.b - candidate.rgb.b;
      const distance = red * red + green * green + blue * blue;
      if (distance < nearestDistance) {
        nearest = candidate;
        nearestDistance = distance;
      }
    }
    cache.set(color, nearest.source);
    return nearest.source;
  };
}

function regionFill(region: RenderRegion, palette: ThemePalette): string {
  if (region.style.fill !== undefined) return region.style.fill;
  if (region.disabled) return palette.disabledFill;
  if (region.selected) return palette.selectedFill;
  if (region.hovered) return palette.countryHoverFill;
  if (!region.interactive) return palette.contextFill;
  if (region.state === "noData") return palette.noDataFill;
  return region.color ?? palette.countryFill;
}

function regionStroke(region: RenderRegion, palette: ThemePalette): string {
  if (region.style.stroke !== undefined) return region.style.stroke;
  if (region.selected) return palette.selectedStroke;
  if (region.hovered || region.focused) return palette.hoverStroke;
  return palette.countryStroke;
}

function regionStrokeWidth(region: RenderRegion): number {
  const width = region.style.strokeWidth ?? (region.selected ? 1.6 : region.hovered || region.focused ? 1.2 : 0.6);
  return Number.isFinite(width) ? Math.max(0, width) : 0.6;
}

function regionOpacity(region: RenderRegion): number {
  const opacity = region.style.opacity ?? (region.disabled ? 0.5 : 1);
  return Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 1;
}

export class PixelRenderer implements MapRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D | null;
  private readonly detachPanZoom: () => void;
  private readonly regions = new Map<string, RenderRegion>();
  private activeRegions: RenderRegion[] = [];
  private hitFeatures: CountryFeature[] = [];
  private model?: RenderModel;
  private projection?: GeoProjection;
  private hoveredKey?: string;
  private focusedKey?: string;
  private focusingCountry = false;
  private cssWidth = 1;
  private cssHeight = 1;
  private pixelSize = 4;
  private internalPixelWidth = 4;
  private internalPixelHeight = 4;
  private palette: ThemePalette = LIGHT_THEME;

  constructor(private readonly container: HTMLElement, private readonly callbacks: RendererCallbacks) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "wm-canvas";
    this.canvas.setAttribute("role", "group");
    this.canvas.style.display = "block";
    this.canvas.style.width = "100%";
    this.canvas.style.height = "100%";
    this.canvas.style.imageRendering = "pixelated";
    this.canvas.style.touchAction = "none";
    this.canvas.style.userSelect = "none";
    this.context = this.canvas.getContext("2d");
    this.container.append(this.canvas);

    this.detachPanZoom = attachPanZoom(this.canvas, {
      getViewport: () => this.model?.viewport ?? { scale: 1, x: 0, y: 0 },
      onChange: callbacks.onViewportChange,
      isZoomEnabled: () => this.model?.interactive.zoom ?? false,
      isPanEnabled: () => this.model?.interactive.pan ?? false,
    });

    this.canvas.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("pointerleave", this.handlePointerLeave);
    this.canvas.addEventListener("click", this.handleClick);
    this.canvas.addEventListener("focus", this.handleFocus);
    this.canvas.addEventListener("blur", this.handleBlur);
    this.canvas.addEventListener("keydown", this.handleKeyDown);
  }

  update(model: RenderModel): void {
    this.model = model;
    this.pixelSize = Number.isFinite(model.pixel.size) && model.pixel.size > 0 ? model.pixel.size : 4;
    this.cssWidth = Math.max(1, this.container.clientWidth || 960);
    this.cssHeight = Math.max(1, this.container.clientHeight || 500);

    const width = Math.max(1, Math.ceil(this.cssWidth / this.pixelSize));
    const height = Math.max(1, Math.ceil(this.cssHeight / this.pixelSize));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    // Ceil rounding can make these differ slightly from pixel.size. Keeping
    // the exact scales makes both drawing and pointer inversion agree with
    // the canvas's actual CSS size.
    this.internalPixelWidth = this.cssWidth / width;
    this.internalPixelHeight = this.cssHeight / height;

    this.canvas.setAttribute("aria-label", model.ariaLabel);
    this.regions.clear();
    this.activeRegions = model.regions.filter((region) => region.interactive && !region.disabled);
    for (const region of this.activeRegions) this.regions.set(region.key, region);
    this.hitFeatures = this.activeRegions.map((region) => region.feature);
    this.canvas.tabIndex = model.interactive.keyboard && this.activeRegions.length > 0 ? 0 : -1;
    this.palette = model.theme.palette;

    const focused = this.activeRegions.find((region) => region.focused);
    if (focused) this.focusedKey = focused.key;
    else if (this.focusedKey && !this.regions.has(this.focusedKey)) this.focusedKey = undefined;
    if (!model.interactive.hover) this.hoveredKey = undefined;

    this.projection = createProjection(model.projection, model.fitFeatures, width, height);
    this.draw();
  }

  private draw(): void {
    const { context, model, projection } = this;
    if (!context || !model || !projection) return;

    const width = this.canvas.width;
    const height = this.canvas.height;
    const viewport = model.viewport;
    const snapColor = createColorSnapper(model);
    const path = geoPath(projection, context);

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.filter = "none";
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, width, height);
    const pixelBackground = model.pixel.background === "transparent"
      ? model.theme.palette.background
      : model.pixel.background;
    if (pixelBackground !== "transparent") {
      context.fillStyle = snapColor(pixelBackground);
      context.fillRect(0, 0, width, height);
    }

    context.save();
    // Viewport translations are in CSS pixels, while the projection and path
    // coordinates are in reduced-resolution canvas pixels.
    context.translate(
      viewport.x / this.internalPixelWidth,
      viewport.y / this.internalPixelHeight,
    );
    context.scale(viewport.scale, viewport.scale);
    context.lineJoin = "round";
    context.lineCap = "round";

    const drawRegion = (region: RenderRegion) => {
      const fill = regionFill(region, this.palette);
      const stroke = regionStroke(region, this.palette);
      const strokeWidth = regionStrokeWidth(region);
      context.globalAlpha = regionOpacity(region);
      context.filter = region.style.filter ?? "none";
      context.beginPath();
      path(region.feature);
      if (fill !== "none") {
        context.fillStyle = snapColor(fill);
        context.fill();
      }
      if (stroke !== "none" && strokeWidth > 0) {
        context.strokeStyle = snapColor(stroke);
        context.lineWidth = strokeWidth;
        context.stroke();
      }
    };

    for (const region of model.contextRegions) drawRegion(region);
    for (const region of model.regions) drawRegion(region);
    if (model.labels) this.drawLabels(model, path, snapColor);
    context.restore();

    const hovered = this.hoveredKey ? this.regions.get(this.hoveredKey) : undefined;
    this.canvas.style.cursor = hovered?.style.cursor ?? (hovered ? "pointer" : "default");
  }

  private drawLabels(
    model: RenderModel,
    path: ReturnType<typeof geoPath>,
    snapColor: (color: string) => string,
  ): void {
    const { context } = this;
    const labels = model.labels;
    if (!context || !labels) return;

    const requestedFontSize = labels.fontSize ?? 10;
    const fontSize = (Number.isFinite(requestedFontSize) && requestedFontSize > 0 ? requestedFontSize : 10) / this.pixelSize;
    const requestedMinWidth = labels.minWidth ?? 18;
    const minWidth = (Number.isFinite(requestedMinWidth) ? Math.max(0, requestedMinWidth) : 18) / this.pixelSize;
    context.globalAlpha = 1;
    context.filter = "none";
    context.fillStyle = snapColor(labels.fill ?? this.palette.labelFill);
    context.font = `${fontSize}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (const region of model.regions) {
      if (!region.label) continue;
      const bounds = path.bounds(region.feature);
      const boundsWidth = bounds[1][0] - bounds[0][0];
      if (!Number.isFinite(boundsWidth) || boundsWidth < minWidth) continue;
      const [x, y] = path.centroid(region.feature);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      context.fillText(region.label, x, y);
    }
  }

  private regionAtPoint(event: MouseEvent): RenderRegion | undefined {
    const { model, projection } = this;
    if (!model || !projection || this.hitFeatures.length === 0) return undefined;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return undefined;

    // First normalize external CSS scaling, then invert viewport translation,
    // zoom, and conversion from CSS pixels to projection/canvas pixels.
    const localX = (event.clientX - rect.left) * (this.cssWidth / rect.width);
    const localY = (event.clientY - rect.top) * (this.cssHeight / rect.height);
    const x = (localX - model.viewport.x) / (model.viewport.scale * this.internalPixelWidth);
    const y = (localY - model.viewport.y) / (model.viewport.scale * this.internalPixelHeight);
    const feature = findFeatureAtPoint(this.hitFeatures, projection, x, y);
    return feature ? this.regions.get(feature.id) : undefined;
  }

  private readonly handlePointerMove = (event: PointerEvent) => {
    if (!this.model?.interactive.hover) return;
    const region = this.regionAtPoint(event);
    this.hoveredKey = region?.key;
    this.canvas.style.cursor = region?.style.cursor ?? (region ? "pointer" : "default");
    this.callbacks.onHover(region?.feature ?? null, event);
  };

  private readonly handlePointerLeave = (event: PointerEvent) => {
    this.hoveredKey = undefined;
    this.canvas.style.cursor = "default";
    if (this.model?.interactive.hover) this.callbacks.onHover(null, event);
  };

  private readonly handleClick = (event: MouseEvent) => {
    // attachPanZoom marks a click following a drag as default-prevented.
    if (event.defaultPrevented) return;
    const region = this.regionAtPoint(event);
    if (region) this.callbacks.onClick(region.feature, event);
  };

  private moveFocus(key: string): void {
    if (!this.model?.interactive.keyboard || this.activeRegions.length === 0) return;
    let next: RenderRegion | undefined;
    if (key === "Home") next = this.activeRegions[0];
    else if (key === "End") next = this.activeRegions[this.activeRegions.length - 1];
    else {
      const direction = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
      const current = this.focusedKey
        ? this.activeRegions.findIndex((region) => region.key === this.focusedKey)
        : -1;
      const index = current < 0
        ? direction > 0 ? 0 : this.activeRegions.length - 1
        : (current + direction + this.activeRegions.length) % this.activeRegions.length;
      next = this.activeRegions[index];
    }
    if (!next) return;
    this.focusedKey = next.key;
    this.callbacks.onFocus(next.feature);
  }

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (!this.model?.interactive.keyboard) return;
    if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      this.moveFocus(event.key);
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    const region = this.focusedKey ? this.regions.get(this.focusedKey) : undefined;
    if (!region) return;
    event.preventDefault();
    this.callbacks.onClick(region.feature, event);
  };

  private readonly handleFocus = () => {
    if (this.focusingCountry || !this.model?.interactive.keyboard) return;
    const current = this.focusedKey ? this.regions.get(this.focusedKey) : undefined;
    const region = current ?? this.activeRegions[0];
    if (!region) {
      this.callbacks.onFocus(null);
      return;
    }
    this.focusedKey = region.key;
    this.callbacks.onFocus(region.feature);
  };

  private readonly handleBlur = () => {
    this.focusedKey = undefined;
    this.callbacks.onFocus(null);
  };

  resize(): void {
    if (this.model) this.update(this.model);
  }

  focusCountry(id: string): void {
    const region = this.regions.get(id);
    if (!region) return;
    this.focusedKey = id;
    this.focusingCountry = true;
    try {
      this.canvas.focus();
    } finally {
      this.focusingCountry = false;
    }
    this.callbacks.onFocus(region.feature);
  }

  destroy(): void {
    this.detachPanZoom();
    this.canvas.removeEventListener("pointermove", this.handlePointerMove);
    this.canvas.removeEventListener("pointerleave", this.handlePointerLeave);
    this.canvas.removeEventListener("click", this.handleClick);
    this.canvas.removeEventListener("focus", this.handleFocus);
    this.canvas.removeEventListener("blur", this.handleBlur);
    this.canvas.removeEventListener("keydown", this.handleKeyDown);
    this.canvas.remove();
    this.regions.clear();
    this.activeRegions = [];
    this.hitFeatures = [];
    this.model = undefined;
    this.projection = undefined;
  }
}
