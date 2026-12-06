import { describe, expect, it, vi } from "vitest";
import { createWorldMap } from "../src/vanilla/create-world-map.js";
import { renderWorldMapToSvg } from "../src/renderers/svg/static.js";

describe("static SVG", () => {
  it("renders scoped countries without requiring a DOM", () => {
    const svg = renderWorldMapToSvg({
      scope: { type: "countries", ids: ["FR", "DE"] },
      data: { FR: { value: 42, color: "red" } },
      selectedIds: ["FR"],
    });
    expect(svg).toContain("<svg");
    expect(svg).toContain('data-country-id="FR"');
    expect(svg).toContain('data-country-id="DE"');
    expect(svg).not.toContain('data-country-id="US"');
    expect(svg).toContain('fill="red"');
    expect(svg).toContain("France: 42");
  });
});

describe("interactive SVG", () => {
  it("renders, selects, updates, and destroys cleanly", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const onSelectionChange = vi.fn();
    const map = createWorldMap(host, {
      scope: { type: "countries", ids: ["FR", "DE"] },
      data: { FR: 1, DE: 2 },
      tooltip: true,
      onSelectionChange,
    });
    expect(host.querySelectorAll(".wm-country")).toHaveLength(2);
    const france = host.querySelector<SVGPathElement>('[data-country-id="FR"]')!;
    france.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelectionChange).toHaveBeenCalledWith(["FR"], expect.objectContaining({ value: 1 }));
    expect(map.getSelectedIds()).toEqual(["FR"]);
    expect(france.dataset.selected).toBe("true");
    map.setData({ FR: 10 });
    expect(map.getOptions().data).toEqual({ FR: 10 });
    map.setScope({ type: "countries", ids: ["US"] });
    expect(host.querySelectorAll(".wm-country")).toHaveLength(1);
    map.destroy();
    expect(host.querySelector(".wm-root")).toBeNull();
    host.remove();
  });

  it("supports controlled selection", () => {
    const host = document.createElement("div");
    const map = createWorldMap(host, { scope: { type: "countries", ids: ["FR"] }, selectedIds: [] });
    host.querySelector<SVGPathElement>('[data-country-id="FR"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(map.getSelectedIds()).toEqual([]);
    map.update({ selectedIds: ["FR"] });
    expect(map.getSelectedIds()).toEqual(["FR"]);
    map.destroy();
  });
});
