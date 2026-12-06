import { geoPath } from "d3-geo";
import { world } from "../../data/world.js";
import { FeatureIndex, asDataset } from "../../core/feature-index.js";
import { buildRenderModel } from "../../core/model.js";
import type { RenderRegion, WorldMapOptions } from "../../core/types.js";
import { createProjection } from "../../geometry/projection.js";

export interface StaticSvgOptions extends WorldMapOptions {
  width?: number;
  height?: number;
  /** Include a small standalone style block. Defaults to true. */
  includeStyles?: boolean;
}

const escapeXml = (value: string) =>
  value.replace(/[<>&"']/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[character]!);

const standaloneStyles = `
.wm-country{vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-linecap:round}
.wm-label{font-family:system-ui,sans-serif;pointer-events:none;paint-order:stroke;stroke:#fff;stroke-width:2px;stroke-opacity:.7}
`;

function attributes(region: RenderRegion) {
  const fill = region.style.fill ?? (region.disabled
    ? "#cbd5e1"
    : !region.interactive
      ? "#eef2f5"
      : region.state === "noData"
        ? "#e5e7eb"
        : region.hovered
          ? "#bfdbfe"
          : "#d7dee5");
  const stroke = region.style.stroke ?? (region.selected ? "#2563eb" : "#ffffff");
  const strokeWidth = region.style.strokeWidth ?? (region.selected ? 1.6 : 0.6);
  return [
    `class="wm-country${region.className ? ` ${escapeXml(region.className)}` : ""}"`,
    `data-country-id="${escapeXml(region.key)}"`,
    region.feature.properties.iso2 ? `data-iso2="${region.feature.properties.iso2}"` : "",
    `fill="${escapeXml(fill)}"`,
    `stroke="${escapeXml(stroke)}"`,
    `stroke-width="${strokeWidth}"`,
    `opacity="${region.style.opacity ?? (region.disabled ? 0.5 : 1)}"`,
  ].filter(Boolean).join(" ");
}

/** Render a dependency-free SVG string for static files, email-safe build pipelines, or SSR. */
export function renderWorldMapToSvg(options: StaticSvgOptions = {}): string {
  const width = options.width ?? 960;
  const height = options.height ?? 500;
  const index = new FeatureIndex(asDataset(options.features) ?? world);
  const model = buildRenderModel({
    options: { ...options, mode: "svg" },
    index,
    selectedIds: new Set(options.selectedIds ?? options.defaultSelectedIds ?? []),
    viewport: { scale: 1, x: 0, y: 0 },
  });
  const projection = createProjection(model.projection, model.fitFeatures, width, height);
  const path = geoPath(projection);
  const draw = (region: RenderRegion) =>
    `<path ${attributes(region)} d="${path(region.feature) ?? ""}"><title>${escapeXml(region.feature.properties.name)}${region.value === null ? "" : `: ${escapeXml(String(region.value))}`}</title></path>`;
  const labelSettings = model.labels === false ? undefined : model.labels;
  const labels = labelSettings
    ? model.regions.flatMap((region) => {
        if (!region.label) return [];
        const bounds = path.bounds(region.feature);
        if (bounds[1][0] - bounds[0][0] < (labelSettings.minWidth ?? 18)) return [];
        const [x, y] = path.centroid(region.feature);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
        return [`<text class="wm-label" x="${x}" y="${y}" text-anchor="middle" fill="${labelSettings.fill ?? "#334155"}" font-size="${labelSettings.fontSize ?? 10}">${escapeXml(region.label)}</text>`];
      })
    : [];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(model.ariaLabel)}">${options.includeStyles === false ? "" : `<style>${standaloneStyles}</style>`}<g>${model.contextRegions.map(draw).join("")}${model.regions.map(draw).join("")}${labels.join("")}</g></svg>`;
}
