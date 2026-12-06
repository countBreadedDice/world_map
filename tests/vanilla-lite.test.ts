import { describe, expect, it, vi } from "vitest";
import { createWorldMap } from "../src/vanilla/create-world-map-base.js";
import france from "../src/data/countries/fr.js";

describe("lightweight vanilla API", () => {
  it("throws without an explicit dataset", () => {
    const host = document.createElement("div");
    expect(() => createWorldMap(host, { scope: { type: "world" } })).toThrow(/requires .*features/i);
  });

  it("mounts a partial dataset and ignores global data", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const map = createWorldMap(host, {
      features: france,
      scope: { type: "world" },
      data: { FR: 5, US: 9 },
      selectedIds: ["FR"],
    });
    expect(host.querySelectorAll(".wm-country")).toHaveLength(1);
    expect(host.querySelector('[data-country-id="FR"]')?.getAttribute("data-selected")).toBe("true");
    // Value comes from the partial dataset's only country.
    expect(map.getSelectedIds()).toEqual(["FR"]);
    map.destroy();
    host.remove();
  });

  it("clears the selection on Escape", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const onSelectionChange = vi.fn();
    const map = createWorldMap(host, {
      features: france,
      scope: { type: "world" },
      selectedIds: ["FR"],
      onSelectionChange,
    });
    const root = host.querySelector(".wm-root") as HTMLElement;
    expect(map.getSelectedIds()).toEqual(["FR"]);
    root.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(map.getSelectedIds()).toEqual([]);
    expect(onSelectionChange).toHaveBeenCalledWith([]);
    map.destroy();
    host.remove();
  });
});
