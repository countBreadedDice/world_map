import type { MapDataset } from "../types.js";
import json from "../generated/countries/mw.json";

export const dataset: MapDataset = json as MapDataset;
export default dataset;
