import { world } from "../data/world.js";
import type { WorldMapInstance, WorldMapOptions } from "../core/types.js";
import { createWorldMap as createLightweightWorldMap } from "./create-world-map-base.js";

/** Create a map with the complete world dataset as the convenient default. */
export function createWorldMap(target: HTMLElement | string, options: WorldMapOptions = {}): WorldMapInstance {
  return createLightweightWorldMap(target, { ...options, features: options.features ?? world });
}
