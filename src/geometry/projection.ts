import {
  geoBounds,
  geoContains,
  geoEquirectangular,
  geoMercator,
  geoNaturalEarth1,
  geoPath,
  type GeoPermissibleObjects,
  type GeoProjection,
} from "d3-geo";
import type { FeatureCollection } from "geojson";
import type { CountryFeature } from "../data/types.js";
import type { ProjectionName } from "../core/types.js";

export function createProjection(
  name: ProjectionName,
  features: CountryFeature[],
  width: number,
  height: number,
): GeoProjection {
  const projection = name === "mercator" ? geoMercator() : name === "equirectangular" ? geoEquirectangular() : geoNaturalEarth1();
  const collection: FeatureCollection = { type: "FeatureCollection", features };
  if (features.length > 0 && width > 0 && height > 0) {
    projection.fitExtent(
      [
        [8, 8],
        [Math.max(9, width - 8), Math.max(9, height - 8)],
      ],
      collection,
    );
  } else {
    projection.translate([width / 2, height / 2]);
  }
  return projection;
}

export function createGeoPath(projection: GeoProjection) {
  return geoPath(projection);
}

const boundsCache = new WeakMap<CountryFeature, ReturnType<typeof geoBounds>>();

function containsLongitude(bounds: ReturnType<typeof geoBounds>, longitude: number) {
  const west = bounds[0][0];
  const east = bounds[1][0];
  return west <= east ? longitude >= west && longitude <= east : longitude >= west || longitude <= east;
}

export function findFeatureAtCoordinates(
  features: CountryFeature[],
  longitude: number,
  latitude: number,
): CountryFeature | undefined {
  for (let index = features.length - 1; index >= 0; index -= 1) {
    const feature = features[index]!;
    const bounds = boundsCache.get(feature) ?? geoBounds(feature);
    boundsCache.set(feature, bounds);
    if (
      latitude < bounds[0][1] ||
      latitude > bounds[1][1] ||
      !containsLongitude(bounds, longitude)
    ) {
      continue;
    }
    if (geoContains(feature, [longitude, latitude])) return feature;
  }
  return undefined;
}

export function findFeatureAtPoint(
  features: CountryFeature[],
  projection: GeoProjection,
  x: number,
  y: number,
): CountryFeature | undefined {
  const coordinates = projection.invert?.([x, y]);
  return coordinates ? findFeatureAtCoordinates(features, coordinates[0], coordinates[1]) : undefined;
}

export function featurePath(feature: CountryFeature, projection: GeoProjection): string {
  return geoPath(projection)(feature as GeoPermissibleObjects) ?? "";
}
