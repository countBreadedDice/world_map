import type { CountryFeature, MapDataset } from "../data/types.js";

export const normalizeId = (id: string) => id.trim().toLowerCase();

export function asDataset(features?: MapDataset | CountryFeature[]): MapDataset | undefined {
  if (!features) return undefined;
  return Array.isArray(features) ? { features } : features;
}

export class FeatureIndex {
  readonly features: CountryFeature[];
  private readonly aliases = new Map<string, CountryFeature>();

  constructor(dataset: MapDataset) {
    this.features = dataset.features;
    for (const feature of this.features) {
      const properties = feature.properties;
      const identifiers = [
        feature.id,
        properties.id,
        properties.iso2,
        properties.iso3,
        properties.numericCode,
      ];
      for (const identifier of identifiers) {
        if (identifier) this.aliases.set(normalizeId(String(identifier)), feature);
      }
    }
  }

  get(id: string): CountryFeature | undefined {
    return this.aliases.get(normalizeId(id));
  }

  require(id: string): CountryFeature {
    const feature = this.get(id);
    if (!feature) throw new Error(`Unknown country identifier: \"${id}\".`);
    return feature;
  }

  resolveIds(ids: Iterable<string>): CountryFeature[] {
    const result = new Map<string, CountryFeature>();
    for (const id of ids) {
      const feature = this.require(id);
      result.set(feature.id, feature);
    }
    return [...result.values()];
  }
}
