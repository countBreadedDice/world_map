"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { createWorldMap } from "../vanilla/create-world-map-base.js";
import type { WorldMapInstance, WorldMapOptions } from "../core/types.js";

/** Lightweight React hook. `options.features` is required. */
export function useWorldMap<T extends HTMLElement = HTMLDivElement>(options: WorldMapOptions) {
  const targetRef = useRef<T>(null);
  const instanceRef = useRef<WorldMapInstance | null>(null);
  const latestOptions = useRef(options);
  latestOptions.current = options;

  useEffect(() => {
    if (!targetRef.current) return;
    const instance = createWorldMap(targetRef.current, latestOptions.current);
    instanceRef.current = instance;
    return () => {
      instance.destroy();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.update(options);
  });

  return { ref: targetRef, instance: instanceRef.current };
}

export interface WorldMapProps extends WorldMapOptions {
  style?: CSSProperties;
}

/** React component that does not include the default full-world dataset. */
export function WorldMap({ style, ...options }: WorldMapProps) {
  const { ref } = useWorldMap<HTMLDivElement>(options);
  return <div ref={ref} style={{ width: "100%", height: "100%", minHeight: 320, ...style }} />;
}
