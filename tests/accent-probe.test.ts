import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { createWorldMap } from "../src/vanilla/create-world-map.js";

describe("accent / themeColors injection probe", () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
  });
  afterEach(() => host.remove());

  it("injects themeColors overrides as inline CSS variables on the root", () => {
    const map = createWorldMap(host, {
      themeColors: { accent: "#ff0000", hoverStroke: "#ff0000", selectedStroke: "#ff0000", countryHoverFill: "#ff0000" },
    });
    const root = host.querySelector(".wm-root") as HTMLElement;
    expect(root.style.getPropertyValue("--wm-accent")).toBe("#ff0000");
    expect(root.style.getPropertyValue("--wm-hover-stroke")).toBe("#ff0000");
    expect(root.style.getPropertyValue("--wm-selected-stroke")).toBe("#ff0000");
    expect(root.style.getPropertyValue("--wm-country-hover-fill")).toBe("#ff0000");
    map.destroy();
  });

  it("uses the accent var for a hovered country stroke in the SVG renderer", () => {
    const map = createWorldMap(host, {
      themeColors: { hoverStroke: "#ff0000" },
    });
    const root = host.querySelector(".wm-root") as HTMLElement;
    const path = root.querySelector<SVGPathElement>('path[data-country-id="FR"]');
    expect(path).toBeTruthy();
    expect(path!.style.stroke).toBe("var(--wm-country-stroke)");
    map.destroy();
  });

  it("re-injects updated accent when update() is called", () => {
    const map = createWorldMap(host, { themeColors: { accent: "#00ff00" } });
    const root = host.querySelector(".wm-root") as HTMLElement;
    expect(root.style.getPropertyValue("--wm-accent")).toBe("#00ff00");
    map.update({ themeColors: { accent: "#123456" } });
    expect(root.style.getPropertyValue("--wm-accent")).toBe("#123456");
    map.destroy();
  });

  it("keeps the choropleth scale color as the base fill", () => {
    const map = createWorldMap(host, {
      scope: { type: "world" },
      data: { FR: 50 },
      colorScale: { type: "linear", domain: [0, 100], range: ["#000000", "#ffffff"] },
    });
    const path = host.querySelector<SVGPathElement>('path[data-country-id="FR"]');
    expect(path!.style.fill).toBe("#808080");
    map.destroy();
  });

  it("overrides the choropleth with the selected/hover palette role", () => {
    const map = createWorldMap(host, {
      scope: { type: "world" },
      data: { FR: 50 },
      colorScale: { type: "linear", domain: [0, 100], range: ["#000000", "#ffffff"] },
      selectedIds: ["FR"],
    });
    const path = host.querySelector<SVGPathElement>('path[data-country-id="FR"]');
    expect(path!.style.fill).toBe("var(--wm-selected-fill)");
    expect(path!.style.stroke).toBe("var(--wm-selected-stroke)");
    map.destroy();
  });

  it("honors an explicit region fill over the palette interaction role", () => {
    const map = createWorldMap(host, {
      scope: { type: "world" },
      data: { FR: { value: 50, style: { fill: "#abcabc" } } },
      colorScale: { type: "linear", domain: [0, 100], range: ["#000000", "#ffffff"] },
      selectedIds: ["FR"],
    });
    const path = host.querySelector<SVGPathElement>('path[data-country-id="FR"]');
    expect(path!.style.fill).toBe("#abcabc");
    map.destroy();
  });
});
