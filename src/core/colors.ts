import type { CountryFeature } from "../data/types.js";
import type { ColorScale, RegionValue, ResolvedRegionDatum } from "./types.js";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function parseHex(color: string): [number, number, number] | undefined {
  const match = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color.trim());
  if (!match?.[1]) return undefined;
  const hex = match[1].length === 3 ? [...match[1]].map((part) => part + part).join("") : match[1];
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

export function interpolateColor(from: string, to: string, amount: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  const t = clamp01(amount);
  if (!a || !b) return t < 0.5 ? from : to;
  const channels = a.map((channel, index) => Math.round(channel + ((b[index] ?? channel) - channel) * t));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

export function createColorResolver(
  scale: ColorScale | undefined,
  data: Record<string, { value: RegionValue } | undefined>,
) {
  if (!scale) return () => undefined;
  if (typeof scale === "function") return scale;

  const numericValues = Object.values(data)
    .map((datum) => datum?.value)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));

  if (scale.type === "linear") {
    const domain = scale.domain ?? [Math.min(0, ...numericValues), Math.max(0, ...numericValues)];
    return (value: RegionValue) => {
      if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
      const span = domain[1] - domain[0] || 1;
      let amount = (value - domain[0]) / span;
      if (scale.clamp !== false) amount = clamp01(amount);
      if (scale.range.length === 1) return scale.range[0];
      const position = amount * (scale.range.length - 1);
      const index = Math.min(scale.range.length - 2, Math.max(0, Math.floor(position)));
      return interpolateColor(scale.range[index]!, scale.range[index + 1]!, position - index);
    };
  }

  if (scale.type === "threshold") {
    return (value: RegionValue) => {
      if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
      let index = 0;
      while (index < scale.domain.length && value >= scale.domain[index]!) index += 1;
      return scale.range[Math.min(index, scale.range.length - 1)];
    };
  }

  const domain = scale.domain ?? [
    ...new Set(
      Object.values(data)
        .map((datum) => datum?.value)
        .filter((value): value is string => typeof value === "string"),
    ),
  ];
  return (value: RegionValue) => {
    if (typeof value !== "string") return undefined;
    const index = domain.indexOf(value);
    return index < 0 ? undefined : scale.range[index % scale.range.length];
  };
}

export function resolveColor(
  resolver: ((value: RegionValue, feature: CountryFeature) => string | undefined),
  datum: ResolvedRegionDatum | undefined,
  feature: CountryFeature,
) {
  return datum?.color ?? resolver(datum?.value ?? null, feature);
}
