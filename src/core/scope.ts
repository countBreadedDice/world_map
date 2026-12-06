import type { CountryFeature } from "../data/types.js";
import { FeatureIndex, normalizeId } from "./feature-index.js";
import type { MapScope } from "./types.js";

export const scopeKey = (value: string) => normalizeId(value).replace(/[\s_]+/g, "-");

export function resolveScope(scope: MapScope, index: FeatureIndex): CountryFeature[] {
  switch (scope.type) {
    case "world":
      return [...index.features];
    case "countries":
      return index.resolveIds(scope.ids);
    case "continent": {
      const id = scopeKey(scope.id);
      return index.features.filter((feature) => scopeKey(feature.properties.continent ?? "") === id);
    }
    case "area": {
      if ("countries" in scope) return index.resolveIds(scope.countries);
      const id = scopeKey(scope.id);
      return index.features.filter((feature) => scopeKey(feature.properties.subregion ?? "") === id);
    }
  }
}

export function validateScope(scope: MapScope, index: FeatureIndex): void {
  if ((scope.type === "continent" || (scope.type === "area" && "id" in scope)) && resolveScope(scope, index).length === 0) {
    throw new Error(`No countries found for ${scope.type} \"${scope.id}\".`);
  }
  if (scope.type === "countries" || (scope.type === "area" && "countries" in scope)) resolveScope(scope, index);
}
