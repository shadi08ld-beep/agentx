import { MathUtils } from "three";
export const timing = {
  scrollScreens: 3.4,
  exploreMs: 3200,
  smoothingMs: 78,
  hero: [0.01, 0.24],
  entry: [0, 0.54],
  veil: [0.24, 0.42],
  light: [0.42, 0.82],
  outcome: [0.72, 0.99],
  crossingSpeed: 0.42,
  startZ: 2,
  endZ: -2.5,
  tunnelDepth: 0.46,
};
const ramp = (p: number, [a, b]: number[]) => MathUtils.smootherstep(p, a, b);
export function frame(p: number, center: number) {
  const t = ramp(p, timing.entry);
  // Ease gently at the aperture while retaining forward velocity through it.
  const crossing = timing.entry[1];
  const z =
    timing.startZ * (1 - t) +
    (crossing - p) * timing.crossingSpeed * t +
    (timing.endZ + (1 - crossing) * timing.crossingSpeed) *
      ramp(p, [crossing, 1]);
  return {
    z,
    y: center * t,
    hero: 1 - ramp(p, timing.hero),
    veil: 1 - ramp(p, timing.veil),
    light: 1 - ramp(p, timing.light),
    out: ramp(p, timing.outcome),
  };
}
