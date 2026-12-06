"use client";

import type { CSSProperties } from "react";
import type { WorldMapOptions } from "../core/types.js";
import { useWorldMap } from "./use-world-map.js";

export interface WorldMapProps extends WorldMapOptions {
  style?: CSSProperties;
}

export function WorldMap({ style, ...options }: WorldMapProps) {
  const { ref } = useWorldMap<HTMLDivElement>(options);
  return <div ref={ref} style={{ width: "100%", height: "100%", minHeight: 320, ...style }} />;
}
