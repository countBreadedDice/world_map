import {
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from "three";
import {
  geoCentroid,
  geoEquirectangular,
  geoPath,
  type GeoPermissibleObjects,
} from "d3-geo";
import type {
  MapRenderer,
  RendererCallbacks,
  RenderModel,
  RenderRegion,
} from "../../core/types.js";
import { LIGHT_THEME } from "../../core/theme.js";
import { clampViewportScale } from "../../core/renderer.js";
import { findFeatureAtCoordinates } from "../../geometry/projection.js";

const SPHERE_RADIUS = 1;
const CAMERA_DISTANCE = 3.2;
const MAX_LATITUDE = 89.9;
const DRAG_THRESHOLD = 3;

function clampLatitude(latitude: number): number {
  return Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, latitude));
}

function normalizeLongitude(longitude: number): number {
  return ((longitude + 180) % 360 + 360) % 360 - 180;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

/** Substitute CSS variables before a color is handed to canvas or Three.js. */
function substituteCssVariables(
  value: string,
  readVariable: (name: string) => string,
  depth = 0,
): string {
  if (depth > 6) return value;

  let output = "";
  let offset = 0;
  while (offset < value.length) {
    const start = value.indexOf("var(", offset);
    if (start < 0) {
      output += value.slice(offset);
      break;
    }

    output += value.slice(offset, start);
    let nesting = 1;
    let comma = -1;
    let end = start + 4;
    for (; end < value.length; end += 1) {
      const character = value[end];
      if (character === "(") nesting += 1;
      if (character !== ")") {
        if (character === "," && nesting === 1 && comma < 0) comma = end;
        continue;
      }
      nesting -= 1;
      if (nesting === 0) break;
    }
    if (end >= value.length || nesting !== 0) return value;

    const body = value.slice(start + 4, end);
    const name = (comma < 0 ? body : value.slice(start + 4, comma)).trim();
    const fallback = comma < 0 ? "" : value.slice(comma + 1, end).trim();
    const replacement = name.startsWith("--") ? readVariable(name) || fallback : fallback;
    output += substituteCssVariables(replacement, readVariable, depth + 1);
    offset = end + 1;
  }
  return output;
}

export class GlobeRenderer implements MapRenderer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(42, 1, 0.01, 100);
  private readonly geometry = new SphereGeometry(SPHERE_RADIUS, 128, 80);
  private readonly material = new MeshBasicMaterial({ transparent: true });
  private readonly sphere = new Mesh(this.geometry, this.material);
  private readonly raycaster = new Raycaster();
  private readonly pointerNdc = new Vector2();
  private readonly canvas: HTMLCanvasElement;
  private readonly regions = new Map<string, RenderRegion>();
  private activeRegions: RenderRegion[] = [];
  private activeFeatures: RenderRegion["feature"][] = [];
  private model?: RenderModel;
  private texture?: CanvasTexture;
  private textureCanvas?: HTMLCanvasElement;
  private textureContext?: CanvasRenderingContext2D;
  private textureResolution = 0;
  private latitude = 0;
  private longitude = 0;
  private zoom = 1;
  private cameraOptionsKey?: string;
  private focusedId?: string;
  private hoveredId?: string;
  private dragging = false;
  private dragged = false;
  private pointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartLatitude = 0;
  private dragStartLongitude = 0;
  private suppressClick = false;
  private suppressClickTimer?: ReturnType<typeof setTimeout>;
  private animationFrame: number | null = null;
  private previousFrameTime?: number;
  private destroyed = false;
  private reducedMotion = false;
  private readonly motionPreference?: MediaQueryList;
  private readonly resizeObserver?: ResizeObserver;
  private readonly eventController = new AbortController();

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: RendererCallbacks,
  ) {
    this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.canvas = this.renderer.domElement;
    this.canvas.classList.add("wm-globe");
    this.canvas.setAttribute("role", "application");
    this.canvas.setAttribute("aria-roledescription", "interactive globe");
    this.canvas.style.display = "block";
    this.canvas.style.width = "100%";
    this.canvas.style.height = "100%";
    this.canvas.style.touchAction = "none";
    this.container.append(this.canvas);

    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.sphere.name = "world-map-globe";
    this.scene.add(this.sphere);

    const { signal } = this.eventController;
    this.canvas.addEventListener("pointerdown", this.onPointerDown, { signal });
    this.canvas.addEventListener("pointermove", this.onPointerMove, { signal });
    this.canvas.addEventListener("pointerup", this.onPointerUp, { signal });
    this.canvas.addEventListener("pointercancel", this.onPointerCancel, { signal });
    this.canvas.addEventListener("pointerleave", this.onPointerLeave, { signal });
    this.canvas.addEventListener("click", this.onClick, { signal });
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false, signal });
    this.canvas.addEventListener("focus", this.onFocus, { signal });
    this.canvas.addEventListener("blur", this.onBlur, { signal });
    this.canvas.addEventListener("keydown", this.onKeyDown, { signal });

    if (typeof window.matchMedia === "function") {
      this.motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.reducedMotion = this.motionPreference.matches;
      if (typeof this.motionPreference.addEventListener === "function") {
        this.motionPreference.addEventListener("change", this.onMotionPreferenceChange);
      } else {
        this.motionPreference.addListener(this.onMotionPreferenceChange);
      }
    }

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.container);
    }

    this.updateCamera();
    this.resize();
  }

  update(model: RenderModel): void {
    if (this.destroyed) return;
    this.model = model;
    this.canvas.setAttribute("aria-label", model.ariaLabel);

    this.regions.clear();
    for (const region of [...model.contextRegions, ...model.regions]) {
      this.regions.set(region.key, region);
    }
    this.activeRegions = model.regions.filter((region) => region.interactive && !region.disabled);
    this.activeFeatures = this.activeRegions.map((region) => region.feature);
    if (this.focusedId && !this.activeRegions.some((region) => region.key === this.focusedId)) {
      this.focusedId = undefined;
    }
    if (this.hoveredId && !this.activeRegions.some((region) => region.key === this.hoveredId)) {
      this.hoveredId = undefined;
    }
    this.updateFocusedCountryData();

    this.canvas.tabIndex = model.interactive.keyboard && this.activeRegions.length > 0 ? 0 : -1;
    const background = model.globe.background === "transparent" ? model.theme.palette.background : model.globe.background;
    this.syncBackground(background);
    this.syncTexture(model.globe.textureResolution);

    const cameraOptions = model.globe.camera;
    const cameraOptionsKey = [cameraOptions.lat, cameraOptions.lon, cameraOptions.zoom]
      .map((value) => String(value))
      .join("|");
    if (cameraOptionsKey !== this.cameraOptionsKey) {
      this.cameraOptionsKey = cameraOptionsKey;
      this.latitude = clampLatitude(finiteOr(cameraOptions.lat, this.latitude));
      this.longitude = normalizeLongitude(finiteOr(cameraOptions.lon, this.longitude));
      this.zoom = clampViewportScale(finiteOr(cameraOptions.zoom, this.zoom));
      this.updateCamera();
    }

    this.syncAutoRotate();
    this.render();
  }

  resize(): void {
    if (this.destroyed) return;
    const bounds = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.round(this.container.clientWidth || bounds.width || 960));
    const height = Math.max(1, Math.round(this.container.clientHeight || bounds.height || 500));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.render();
  }

  focusCountry(id: string): void {
    if (this.destroyed) return;
    const region = this.activeRegions.find((candidate) => candidate.key === id);
    if (!region) return;

    this.focusedId = id;
    this.updateFocusedCountryData();
    this.rotateToRegion(region);
    const alreadyFocused = document.activeElement === this.canvas;
    this.canvas.focus({ preventScroll: true });
    if (alreadyFocused) this.callbacks.onFocus(region.feature);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopAutoRotate();
    this.eventController.abort();
    this.resizeObserver?.disconnect();
    if (this.motionPreference) {
      if (typeof this.motionPreference.removeEventListener === "function") {
        this.motionPreference.removeEventListener("change", this.onMotionPreferenceChange);
      } else {
        this.motionPreference.removeListener(this.onMotionPreferenceChange);
      }
    }
    if (this.suppressClickTimer !== undefined) clearTimeout(this.suppressClickTimer);
    if (this.pointerId !== null && this.canvas.hasPointerCapture?.(this.pointerId)) {
      try {
        this.canvas.releasePointerCapture(this.pointerId);
      } catch {
        // The pointer may already have been released by the browser.
      }
    }

    this.scene.remove(this.sphere);
    this.texture?.dispose();
    this.material.map = null;
    this.material.dispose();
    this.geometry.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    if (this.textureCanvas) {
      this.textureCanvas.width = 1;
      this.textureCanvas.height = 1;
    }
    this.canvas.remove();
    this.regions.clear();
    this.activeRegions = [];
    this.activeFeatures = [];
    this.model = undefined;
  }

  private syncTexture(resolution: number): void {
    const width = Math.max(2, Math.floor(finiteOr(resolution, 2048)));
    if (!this.texture || width !== this.textureResolution) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.max(1, width / 2);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("A 2D canvas context is required to generate the globe texture.");

      this.texture?.dispose();
      this.textureCanvas = canvas;
      this.textureContext = context;
      this.textureResolution = width;
      this.texture = new CanvasTexture(canvas);
      this.texture.colorSpace = SRGBColorSpace;
      this.material.map = this.texture;
      this.material.needsUpdate = true;
    }

    const context = this.textureContext;
    const canvas = this.textureCanvas;
    const texture = this.texture;
    if (!context || !canvas || !texture) return;

    // This scale and translation map longitude exactly to [0, width] and
    // latitude exactly to [height, 0], without fitting to the dataset.
    const projection = geoEquirectangular()
      .scale(canvas.width / (2 * Math.PI))
      .translate([canvas.width / 2, canvas.height / 2])
      .precision(0.5);
    const path = geoPath(projection, context);

    context.save();
    context.clearRect(0, 0, canvas.width, canvas.height);
    const texturePalette = this.model?.theme.palette ?? LIGHT_THEME;
    const ocean = texturePalette.background !== "transparent"
      ? texturePalette.background
      : texturePalette.contextFill;
    context.fillStyle = ocean;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.lineJoin = "round";
    context.lineCap = "round";

    // Context countries are deliberately painted first so scoped countries
    // and their interaction states always take visual precedence.
    this.drawRegions(context, path, this.model?.contextRegions ?? []);
    this.drawRegions(context, path, this.model?.regions ?? []);
    if (this.model?.labels) this.drawLabels(context, path, this.model.regions);
    context.restore();
    texture.needsUpdate = true;
  }

  private drawRegions(
    context: CanvasRenderingContext2D,
    path: ReturnType<typeof geoPath>,
    regions: RenderRegion[],
  ): void {
    for (const region of regions) {
      const palette = this.model?.theme.palette ?? LIGHT_THEME;
      const fallbackFill = region.disabled
        ? palette.disabledFill
        : region.selected
          ? palette.selectedFill
          : region.hovered
            ? palette.countryHoverFill
            : !region.interactive
              ? palette.contextFill
              : region.state === "noData"
                ? palette.noDataFill
                : region.color ?? palette.countryFill;
      const fallbackStroke = region.selected
        ? palette.selectedStroke
        : region.hovered || region.focused
          ? palette.hoverStroke
          : palette.countryStroke;
      const opacity = finiteOr(region.style.opacity, region.disabled ? 0.5 : 1);
      const strokeWidth = finiteOr(
        region.style.strokeWidth,
        region.selected ? 1.6 : region.hovered || region.focused ? 1.2 : 0.7,
      );

      context.save();
      context.globalAlpha = Math.min(1, Math.max(0, opacity));
      context.fillStyle = this.resolveConcreteColor(region.style.fill, fallbackFill);
      context.strokeStyle = this.resolveConcreteColor(region.style.stroke, fallbackStroke);
      context.filter = region.style.filter ?? "none";
      context.beginPath();
      path(region.feature as GeoPermissibleObjects);
      context.fill();
      if (strokeWidth > 0) {
        context.lineWidth = strokeWidth;
        context.stroke();
      }
      context.restore();
    }
  }

  private drawLabels(
    context: CanvasRenderingContext2D,
    path: ReturnType<typeof geoPath>,
    regions: RenderRegion[],
  ): void {
    const labels = this.model?.labels;
    if (!labels || !this.textureCanvas) return;
    const scale = this.textureCanvas.width / 960;
    context.save();
    context.fillStyle = this.resolveConcreteColor(labels.fill, "#334155");
    context.font = `${(labels.fontSize ?? 10) * scale}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (const region of regions) {
      if (!region.label) continue;
      const bounds = path.bounds(region.feature);
      if (bounds[1][0] - bounds[0][0] < (labels.minWidth ?? 18) * scale) continue;
      const [x, y] = path.centroid(region.feature);
      if (Number.isFinite(x) && Number.isFinite(y)) context.fillText(region.label, x, y);
    }
    context.restore();
  }

  private resolveConcreteColor(value: string | undefined, fallback: string): string {
    const input = value?.trim() || fallback;
    if (!input.includes("var(") && input !== "currentColor") return input;

    const computed = window.getComputedStyle(this.container);
    const resolved = input === "currentColor"
      ? computed.color
      : substituteCssVariables(input, (name) => computed.getPropertyValue(name).trim()).trim();
    return resolved && !resolved.includes("var(") ? resolved : fallback;
  }

  private syncBackground(background: string): void {
    if (background === "transparent") {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
      return;
    }
    const color = new Color(this.resolveConcreteColor(background, "#000000"));
    this.scene.background = color;
    this.renderer.setClearColor(color, 1);
  }

  private updateCamera(): void {
    const latitude = this.latitude * Math.PI / 180;
    const longitude = this.longitude * Math.PI / 180;
    const distance = CAMERA_DISTANCE / this.zoom;
    const horizontal = Math.cos(latitude) * distance;

    // SphereGeometry's u=0.5 is at +X. This position therefore centers the
    // camera on the same longitude produced by uv.x * 360 - 180 during picks.
    this.camera.position.set(
      horizontal * Math.cos(longitude),
      Math.sin(latitude) * distance,
      -horizontal * Math.sin(longitude),
    );
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
  }

  private render(): void {
    if (!this.destroyed) this.renderer.render(this.scene, this.camera);
  }

  private reportViewport(): void {
    this.callbacks.onViewportChange({
      scale: this.zoom,
      x: this.longitude,
      y: this.latitude,
    });
  }

  private regionAtEvent(event: MouseEvent | PointerEvent): RenderRegion | undefined {
    if (!this.model || this.activeFeatures.length === 0) return undefined;
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return undefined;

    this.pointerNdc.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const intersection = this.raycaster.intersectObject(this.sphere, false)[0];
    if (!intersection?.uv) return undefined;

    const longitude = intersection.uv.x * 360 - 180;
    const latitude = intersection.uv.y * 180 - 90;
    const feature = findFeatureAtCoordinates(this.activeFeatures, longitude, latitude);
    return feature ? this.regions.get(feature.id) : undefined;
  }

  private setHoveredRegion(region: RenderRegion | undefined, event: PointerEvent): void {
    const nextId = region?.key;
    if (nextId === this.hoveredId) return;
    this.hoveredId = nextId;
    this.callbacks.onHover(region?.feature ?? null, event);
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.model?.interactive.pan) return;
    this.dragging = true;
    this.dragged = false;
    this.pointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragStartLatitude = this.latitude;
    this.dragStartLongitude = this.longitude;
    this.canvas.style.cursor = "grabbing";
    try {
      this.canvas.setPointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture is optional on older browsers and synthetic events.
    }
    this.stopAutoRotate();
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (this.dragging && event.pointerId === this.pointerId) {
      const deltaX = event.clientX - this.dragStartX;
      const deltaY = event.clientY - this.dragStartY;
      if (!this.dragged && Math.abs(deltaX) + Math.abs(deltaY) <= DRAG_THRESHOLD) return;
      this.dragged = true;
      const sensitivity = 0.3 / Math.sqrt(this.zoom);
      this.longitude = normalizeLongitude(this.dragStartLongitude - deltaX * sensitivity);
      this.latitude = clampLatitude(this.dragStartLatitude + deltaY * sensitivity);
      this.setHoveredRegion(undefined, event);
      this.updateCamera();
      this.render();
      this.reportViewport();
      return;
    }

    if (!this.model?.interactive.hover) return;
    const region = this.regionAtEvent(event);
    this.setHoveredRegion(region, event);
    this.canvas.style.cursor = region
      ? region.style.cursor ?? "pointer"
      : this.model.interactive.pan
        ? "grab"
        : "default";
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    this.finishPointer(event);
    if (this.dragged) {
      this.suppressClick = true;
      if (this.suppressClickTimer !== undefined) clearTimeout(this.suppressClickTimer);
      this.suppressClickTimer = setTimeout(() => {
        this.suppressClick = false;
        this.suppressClickTimer = undefined;
      }, 0);
    }
    this.syncAutoRotate();
  };

  private onPointerCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    this.finishPointer(event);
    this.suppressClick = false;
    this.syncAutoRotate();
  };

  private finishPointer(event: PointerEvent): void {
    this.dragging = false;
    this.pointerId = null;
    this.canvas.style.cursor = this.model?.interactive.pan ? "grab" : "default";
    try {
      if (this.canvas.hasPointerCapture?.(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Releasing an already-released pointer is harmless.
    }
  }

  private onPointerLeave = (event: PointerEvent): void => {
    if (!this.dragging) {
      this.setHoveredRegion(undefined, event);
      this.canvas.style.cursor = this.model?.interactive.pan ? "grab" : "default";
    }
  };

  private onClick = (event: MouseEvent): void => {
    if (this.suppressClick) {
      event.preventDefault();
      event.stopPropagation();
      this.suppressClick = false;
      if (this.suppressClickTimer !== undefined) clearTimeout(this.suppressClickTimer);
      this.suppressClickTimer = undefined;
      return;
    }
    const region = this.regionAtEvent(event);
    if (region?.interactive && !region.disabled) {
      this.callbacks.onClick(region.feature, event);
    }
  };

  private onWheel = (event: WheelEvent): void => {
    if (!this.model?.interactive.zoom) return;
    event.preventDefault();
    this.zoom = clampViewportScale(this.zoom * Math.exp(-event.deltaY * 0.0015));
    this.updateCamera();
    this.render();
    this.reportViewport();
  };

  private onFocus = (): void => {
    if (!this.model) return;
    const region = this.activeRegions.find((candidate) => candidate.key === this.focusedId)
      ?? this.activeRegions[0];
    if (!region) return;
    this.focusedId = region.key;
    this.updateFocusedCountryData();
    this.callbacks.onFocus(region.feature);
  };

  private onBlur = (): void => {
    this.callbacks.onFocus(null);
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.model?.interactive.keyboard || this.activeRegions.length === 0) return;
    const currentIndex = this.activeRegions.findIndex((region) => region.key === this.focusedId);
    let nextIndex: number | undefined;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % this.activeRegions.length;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = currentIndex < 0
          ? this.activeRegions.length - 1
          : (currentIndex - 1 + this.activeRegions.length) % this.activeRegions.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = this.activeRegions.length - 1;
        break;
      case "Enter":
      case " ": {
        const region = this.activeRegions[currentIndex];
        if (!region) return;
        event.preventDefault();
        this.callbacks.onClick(region.feature, event);
        return;
      }
      default:
        return;
    }

    const region = this.activeRegions[nextIndex];
    if (!region) return;
    event.preventDefault();
    this.focusedId = region.key;
    this.updateFocusedCountryData();
    this.rotateToRegion(region);
    this.callbacks.onFocus(region.feature);
  };

  private rotateToRegion(region: RenderRegion): void {
    const [longitude, latitude] = geoCentroid(region.feature);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return;
    this.longitude = normalizeLongitude(longitude);
    this.latitude = clampLatitude(latitude);
    this.updateCamera();
    this.render();
    this.reportViewport();
  }

  private updateFocusedCountryData(): void {
    if (this.focusedId) this.canvas.dataset.countryId = this.focusedId;
    else delete this.canvas.dataset.countryId;
  }

  private onMotionPreferenceChange = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    this.syncAutoRotate();
  };

  private syncAutoRotate(): void {
    const shouldRotate = Boolean(
      !this.destroyed
      && !this.dragging
      && !this.reducedMotion
      && this.model?.globe.autoRotate,
    );
    if (shouldRotate && this.animationFrame === null) {
      this.previousFrameTime = undefined;
      this.animationFrame = this.requestFrame(this.animate);
    } else if (!shouldRotate) {
      this.stopAutoRotate();
    }
  }

  private animate = (time: number): void => {
    this.animationFrame = null;
    if (
      this.destroyed
      || this.dragging
      || this.reducedMotion
      || !this.model?.globe.autoRotate
    ) return;

    const elapsed = this.previousFrameTime === undefined
      ? 0
      : Math.min(0.1, Math.max(0, (time - this.previousFrameTime) / 1000));
    this.previousFrameTime = time;
    const speed = finiteOr(this.model.globe.autoRotateSpeed, 0.25);
    this.longitude = normalizeLongitude(this.longitude + speed * 6 * elapsed);
    this.updateCamera();
    this.render();
    this.animationFrame = this.requestFrame(this.animate);
  };

  private stopAutoRotate(): void {
    if (this.animationFrame !== null) this.cancelFrame(this.animationFrame);
    this.animationFrame = null;
    this.previousFrameTime = undefined;
  }

  private requestFrame(callback: FrameRequestCallback): number {
    if (typeof window.requestAnimationFrame === "function") {
      return window.requestAnimationFrame(callback);
    }
    return window.setTimeout(() => callback(performance.now()), 16);
  }

  private cancelFrame(id: number): void {
    if (typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(id);
    else window.clearTimeout(id);
  }
}
