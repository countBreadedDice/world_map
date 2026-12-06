// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderWorldMapToSvg } from "../src/index.js";
import france from "../src/data/countries/fr.js";

describe("SSR and partial datasets", () => {
  it("renders on the server without browser globals", () => {
    expect(typeof window).toBe("undefined");
    const svg = renderWorldMapToSvg({ features: france, scope: { type: "world" } });
    expect(svg).toContain('data-country-id="FR"');
    expect(svg.match(/<path /g)).toHaveLength(1);
  });
});
