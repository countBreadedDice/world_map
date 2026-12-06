import "../../../src/styles/base.css";
import "./style.css";
import { createWorldMap } from "../../../src/index";
import { world } from "../../../src/data/world";
import type { MapMode, MapScope, ProjectionName, RegionData } from "../../../src/index";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mode = byId<HTMLSelectElement>("mode");
const scope = byId<HTMLSelectElement>("scope");
const projection = byId<HTMLSelectElement>("projection");
const labels = byId<HTMLInputElement>("labels");
const multi = byId<HTMLInputElement>("multi");
const rotate = byId<HTMLInputElement>("rotate");
const theme = byId<HTMLSelectElement>("theme");
const accent = byId<HTMLInputElement>("accent");
const primary = byId<HTMLInputElement>("primary");
const selection = byId<HTMLOutputElement>("selection");

let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
let values: RegionData = Object.fromEntries(
  world.features.map((feature) => [feature.id, Math.round(random() * 100)]),
);
values.FR = { value: 82, tooltip: "France — custom tooltip", className: "highlight" };
values.DE = { value: 67, style: { stroke: "#f59e0b", strokeWidth: 1.2 } };

function currentScope(): MapScope {
  if (scope.value === "custom") return { type: "countries", ids: ["FR", "DE", "PL"] };
  if (scope.value === "western-europe") return { type: "area", id: "western-europe" };
  if (scope.value === "world") return { type: "world" };
  return { type: "continent", id: scope.value };
}

const map = createWorldMap("#map", {
  mode: mode.value as MapMode,
  scope: currentScope(),
  data: values,
  colorScale: { type: "linear", domain: [0, 100], range: ["#dbeafe", "#2563eb", "#172554"] },
  projection: projection.value as ProjectionName,
  tooltip: true,
  legend: { title: "Example value" },
  interactive: { multiSelect: false },
  globe: { autoRotate: false, autoRotateSpeed: 0.35 },
  onSelectionChange(ids) {
    selection.value = `Selected: ${ids.length ? ids.join(", ") : "none"}`;
  },
});

mode.addEventListener("change", () => map.setMode(mode.value as MapMode));
scope.addEventListener("change", () => map.setScope(currentScope()));
projection.addEventListener("change", () => map.update({ projection: projection.value as ProjectionName }));
labels.addEventListener("change", () => map.update({ labels: labels.checked ? { minWidth: 28 } : false }));
multi.addEventListener("change", () => map.update({ interactive: { multiSelect: multi.checked } }));
rotate.addEventListener("change", () => map.update({ globe: { autoRotate: rotate.checked } }));
theme.addEventListener("change", () => map.update({ theme: theme.value as "light" | "dark" | "auto" | "none" }));
let currentAccent = accent.value;
let currentPrimary: string | null = null;
function applyThemeColors() {
  const colors: Record<string, string> = {
    accent: currentAccent,
    hoverStroke: currentAccent,
    selectedStroke: currentAccent,
    countryHoverFill: currentAccent,
    selectedFill: currentAccent,
  };
  if (currentPrimary) colors.primary = currentPrimary;
  map.update({ themeColors: colors });
}
accent.addEventListener("input", () => {
  currentAccent = accent.value;
  applyThemeColors();
});
primary.addEventListener("input", () => {
  currentPrimary = primary.value;
  applyThemeColors();
});
byId("randomize").addEventListener("click", () => {
  values = Object.fromEntries(world.features.map((feature) => [feature.id, Math.round(random() * 100)]));
  map.setData(values);
});
