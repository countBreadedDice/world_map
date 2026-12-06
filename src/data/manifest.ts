import type { CountryProperties } from "./types.js";
import json from "./generated/manifest.json";

export const manifest = json as CountryProperties[];
