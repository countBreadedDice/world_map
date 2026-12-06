export const DEFAULT_VIEWPORT = Object.freeze({ scale: 1, x: 0, y: 0 });

export function clampViewportScale(scale: number) {
  return Math.min(16, Math.max(1, scale));
}
