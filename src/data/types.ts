import type { Feature, Geometry } from "geojson";

export interface CountryProperties {
  /** Stable identifier. Normally an uppercase ISO 3166-1 alpha-2 code. */
  id: string;
  iso2?: string;
  iso3?: string;
  numericCode?: string;
  name: string;
  continent?: string;
  subregion?: string;
}

export type CountryFeature = Feature<Geometry, CountryProperties> & {
  id: string;
};

export interface MapDataset {
  features: CountryFeature[];
}

export interface AreaDefinition {
  id: string;
  countries: string[];
}

export function defineArea(definition: AreaDefinition): AreaDefinition {
  if (!definition.id.trim()) throw new Error("An area requires a non-empty id.");
  if (definition.countries.length === 0) throw new Error(`Area \"${definition.id}\" has no countries.`);
  return { ...definition, countries: [...definition.countries] };
}
