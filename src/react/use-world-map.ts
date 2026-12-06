"use client";

import { useEffect, useRef } from "react";
import { createWorldMap } from "../vanilla/create-world-map.js";
import type { WorldMapInstance, WorldMapOptions } from "../core/types.js";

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
