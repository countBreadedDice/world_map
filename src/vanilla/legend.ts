import type { FeatureIndex } from "../core/feature-index.js";
import type { WorldMapOptions } from "../core/types.js";

export function updateLegend(root: HTMLElement, options: WorldMapOptions, index: FeatureIndex) {
  root.querySelector(":scope > .wm-legend")?.remove();
  if (!options.legend || !options.colorScale || typeof options.colorScale === "function") return;
  const settings = typeof options.legend === "object" ? options.legend : {};
  const scale = options.colorScale;
  const legend = document.createElement("div");
  legend.className = `wm-legend wm-legend-${settings.position ?? "bottom"}`;
  legend.setAttribute("aria-label", settings.title ?? "Map legend");
  if (settings.title) {
    const title = document.createElement("div");
    title.className = "wm-legend-title";
    title.textContent = settings.title;
    legend.append(title);
  }
  const format = settings.format ?? String;

  if (scale.type === "linear") {
    const values = Object.values(options.data ?? {})
      .map((input) => (input !== null && typeof input === "object" ? input.value : input))
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    const domain = scale.domain ?? [Math.min(0, ...values), Math.max(0, ...values)];
    const gradient = document.createElement("div");
    gradient.className = "wm-legend-gradient";
    gradient.style.background = `linear-gradient(90deg, ${scale.range.join(", ")})`;
    const labels = document.createElement("div");
    labels.className = "wm-legend-labels";
    const min = document.createElement("span");
    min.textContent = format(domain[0]);
    const max = document.createElement("span");
    max.textContent = format(domain[1]);
    labels.append(min, max);
    legend.append(gradient, labels);
  } else {
    const domain = scale.type === "threshold"
      ? ["", ...scale.domain.map(format)]
      : scale.domain ?? [...new Set(index.features.map((feature) => {
          const input = options.data?.[feature.id];
          const value = input !== null && typeof input === "object" ? input?.value : input;
          return typeof value === "string" ? value : "";
        }).filter(Boolean))];
    const items = document.createElement("div");
    items.className = "wm-legend-items";
    scale.range.forEach((color, position) => {
      const item = document.createElement("span");
      item.className = "wm-legend-item";
      const swatch = document.createElement("span");
      swatch.className = "wm-legend-swatch";
      swatch.style.background = color;
      const label = document.createElement("span");
      label.textContent = scale.type === "threshold"
        ? position === 0
          ? `< ${format(scale.domain[0] ?? "")}`
          : position >= scale.domain.length
            ? `≥ ${format(scale.domain[scale.domain.length - 1] ?? "")}`
            : `${format(scale.domain[position - 1] ?? "")} – ${format(scale.domain[position] ?? "")}`
        : format(domain[position] ?? "");
      item.append(swatch, label);
      items.append(item);
    });
    legend.append(items);
  }
  root.append(legend);
}
