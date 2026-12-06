import { describe, expect, it } from "vitest";
import { world } from "../src/data/world.js";
import { defineArea } from "../src/data/types.js";
import { FeatureIndex } from "../src/core/feature-index.js";
import { resolveScope } from "../src/core/scope.js";
import { buildRenderModel } from "../src/core/model.js";
import { resolveTheme } from "../src/core/theme.js";
import { interpolateColor } from "../src/core/colors.js";

const index = new FeatureIndex(world);

const model = (options: Parameters<typeof buildRenderModel>[0]["options"] = {}) =>
  buildRenderModel({ options, index, selectedIds: new Set(), viewport: { scale: 1, x: 0, y: 0 }, theme: resolveTheme() });

describe("feature index and scopes", () => {
  it("resolves stable IDs and ISO aliases case-insensitively", () => {
    expect(index.get("fr")?.id).toBe("FR");
    expect(index.get("FRA")?.id).toBe("FR");
    expect(index.get("250")?.id).toBe("FR");
  });

  it("resolves world, continent, standard area, custom area, and countries", () => {
    expect(resolveScope({ type: "world" }, index)).toHaveLength(world.features.length);
    expect(resolveScope({ type: "continent", id: "Europe" }, index).map((feature) => feature.id)).toContain("FR");
    expect(resolveScope({ type: "area", id: "Western Europe" }, index).map((feature) => feature.id)).toContain("FR");
    expect(resolveScope({ type: "area", countries: ["US", "CA"] }, index).map((feature) => feature.id)).toEqual(["US", "CA"]);
    expect(resolveScope({ type: "countries", ids: ["FRA", "DE"] }, index).map((feature) => feature.id)).toEqual(["FR", "DE"]);
  });

  it("deduplicates aliases and rejects unknown countries", () => {
    expect(resolveScope({ type: "countries", ids: ["FR", "FRA"] }, index)).toHaveLength(1);
    expect(() => resolveScope({ type: "countries", ids: ["not-a-country"] }, index)).toThrow(/Unknown country/);
  });

  it("creates reusable custom areas", () => {
    expect(defineArea({ id: "test", countries: ["FR"] })).toEqual({ id: "test", countries: ["FR"] });
    expect(() => defineArea({ id: "empty", countries: [] })).toThrow(/no countries/);
  });
});

describe("values and styles", () => {
  it("interpolates colors and maps numeric values", () => {
    expect(interpolateColor("#000000", "#ffffff", 0.5)).toBe("#808080");
    const result = model({
      scope: { type: "countries", ids: ["FR", "DE"] },
      data: { FR: 0, DE: 100 },
      colorScale: { type: "linear", domain: [0, 100], range: ["#000000", "#ffffff"] },
    });
    expect(result.regions.find((region) => region.key === "FR")?.style.fill).toBe("#000000");
    expect(result.regions.find((region) => region.key === "DE")?.style.fill).toBe("#ffffff");
  });

  it("supports threshold and ordinal scales", () => {
    const threshold = model({
      scope: { type: "countries", ids: ["FR"] },
      data: { FR: 12 },
      colorScale: { type: "threshold", domain: [10, 20], range: ["a", "b", "c"] },
    });
    expect(threshold.regions[0]?.style.fill).toBe("b");
    const ordinal = model({
      scope: { type: "countries", ids: ["FR"] },
      data: { FR: "category" },
      colorScale: { type: "ordinal", domain: ["category"], range: ["red"] },
    });
    expect(ordinal.regions[0]?.style.fill).toBe("red");
  });

  it("applies explicit region overrides after scale colors and interaction styles last", () => {
    const result = buildRenderModel({
      options: {
        scope: { type: "countries", ids: ["FR"] },
        data: { FR: { value: 1, color: "green", style: { opacity: 0.8 } } },
        colorScale: { type: "linear", range: ["#000000", "#ffffff"] },
        styles: { selected: { fill: "purple" } },
      },
      index,
      selectedIds: new Set(["FR"]),
      viewport: { scale: 1, x: 0, y: 0 },
      theme: resolveTheme(),
    });
    expect(result.regions[0]?.style.fill).toBe("purple");
    expect(result.regions[0]?.style.opacity).toBe(0.8);
  });

  it("marks missing values as noData and ignores data outside partial datasets", () => {
    const partial = new FeatureIndex({ features: world.features.filter((feature) => feature.id === "FR") });
    const result = buildRenderModel({
      options: {
        scope: { type: "world" },
        data: { FR: 1, DE: 2 },
        colorScale: { type: "linear", range: ["#000000", "#ffffff"] },
      },
      index: partial,
      selectedIds: new Set(),
      viewport: { scale: 1, x: 0, y: 0 },
      theme: resolveTheme(),
    });
    expect(result.regions).toHaveLength(1);
    expect(result.regions[0]?.state).not.toBe("noData");
    expect(model({ scope: { type: "countries", ids: ["FR"] }, colorScale: { type: "linear", range: ["#000", "#fff"] } }).regions[0]?.state).toBe("noData");
  });
});
