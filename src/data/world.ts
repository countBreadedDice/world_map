import type { MapDataset } from "./types.js";
import json from "./generated/world.json";

export const world: MapDataset = json as MapDataset;
export default world;
