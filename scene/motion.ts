import { MathUtils } from "three";

export const timing = {
  scrollScreens: 4.5,
  exploreMs: 3600,

  startZ: 6.0,
  portalZ: 0.0,
  tunnelDepth: 4.8,
  endZ: -12.0,
  horizonZ: -24.0,
  // Wide 3D depth separation for dramatic perspective parallax on approach
  archZ: [0.9, 1.85, 2.85] as const,
  archDepth: [0.5, 0.56, 0.62] as const,
  // Normalized scroll windows
  hero: [0.01, 0.2] as const,
  veil: [0.06, 0.32] as const,
  outcome: [0.8, 0.99] as const,
};

// Strictly monotonic C1 cubic Hermite keyframes for z(p).
// Guarantees continuous forward velocity through every arch, the doorway plane,
// the 4.8-unit 3D corridor, and the emergence into the Outcome horizon.
const Z_KEYS: ReadonlyArray<readonly [number, number, number]> = [
  // [progress p, world z, dz/dp]
  [0.0, timing.startZ, -5.5],
  [0.24, timing.archZ[2], -16.5], // Passing Arch 3 (z = 2.85)
  [0.44, timing.portalZ, -17.0], // Physically crossing Doorway plane (z = 0.0)
  [0.68, -timing.tunnelDepth, -22.5], // Physically exiting 3D Corridor (z = -4.8)
  [0.85, -9.2, -21.0], // Gliding out toward the Outcome horizon
  [1.0, timing.endZ, 0], // Settling into exact Outcome framing
];

function sampleZ(p: number): number {
  const clamped = MathUtils.clamp(p, 0, 1);
  for (let i = 0; i < Z_KEYS.length - 1; i++) {
    const [p0, z0, m0] = Z_KEYS[i];
    const [p1, z1, m1] = Z_KEYS[i + 1];
    if (clamped <= p1 || i === Z_KEYS.length - 2) {
      const h = p1 - p0;
      const t = (clamped - p0) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      return h00 * z0 + h10 * h * m0 + h01 * z1 + h11 * h * m1;
    }
  }
  return timing.endZ;
}

const ramp = (p: number, a: number, b: number) =>
  MathUtils.smootherstep(p, a, b);

export interface MotionFrame {
  p: number;
  z: number;
  y: number;
  pitch: number;
  hero: number;
  veil: number;
  archReveal: number;
  flash: number;
  horizonHaze: number;
  emergeDepth: number;
  out: number;
}

export function frame(
  p: number,
  centerY: number,
  mobile: boolean,
): MotionFrame {
  const cp = MathUtils.clamp(p, 0, 1);
  const z = sampleZ(cp);

  // Align camera vertically with doorway center before crossing z = 0.
  const yBlend = ramp(cp, 0.02, 0.42);
  const y = centerY * yBlend;

  // Natural sightline pitch during approach and open-sky emergence;
  // strictly 0 at both endpoints (p = 0 and p = 1).
  const approachPitch =
    Math.sin(Math.PI * ramp(cp, 0.0, 0.44)) * (mobile ? -0.05 : -0.016);
  const emergePitch =
    Math.sin(Math.PI * ramp(cp, 0.65, 0.97)) * (mobile ? 0.022 : 0.018);
  const rawPitch = approachPitch + emergePitch;
  const pitch = Math.abs(rawPitch) < 1e-9 ? 0 : rawPitch;

  // Hero typography & navigation disappear gracefully as camera approaches.
  const hero = 1 - ramp(cp, timing.hero[0], timing.hero[1]);

  // Portal energy veil parts early from the center outward so the receding 3D
  // arched corridor and distant horizon are clearly visible BEFORE crossing z = 0.
  const veil = 1 - ramp(cp, timing.veil[0], timing.veil[1]);

  // 3D architectural soffits & sculpted terrain contours awaken immediately on scroll
  // while remaining 0 at p = 0 to preserve the exact approved Hero composition.
  const archReveal = ramp(cp, 0.0, 0.12);

  // Brief radiant teal illumination enveloping the camera right as it passes
  // through the luminous tunnel exit (z ≈ -4.2 to -5.4), never opaque.
  const flash = ramp(cp, 0.58, 0.675) * (1 - ramp(cp, 0.685, 0.81));

  // Keep distant horizon crisp & recognizable even while glimpsed down the tunnel.
  const horizonHaze = 0.06 * (1 - ramp(cp, 0.64, 0.84));

  // 3D emergence elements (basin ripples, mist strata, corridor/outcome motes)
  // active throughout traversal and settling cleanly to 0 at p = 1.
  const emergeDepth = ramp(cp, 0.2, 0.48) * (1 - ramp(cp, 0.85, 0.985));

  // Outcome typography reveals itself as the camera arrives at its final position.
  const out = ramp(cp, timing.outcome[0], timing.outcome[1]);

  return {
    p: cp,
    z,
    y,
    pitch,
    hero,
    veil,
    archReveal,
    flash,
    horizonHaze,
    emergeDepth,
    out,
  };
}

// One unit is the original 3.5 viewport journey.
export const route = {
  length: 4.8,
  departure: 3.8,
  arrival: 4.69,
  finalZ: -96,
  crestStart: 1.1,
  first: 1.65,
  interval: 0.66,
  spacing: 14,
  stationZ: -30,
};
export const station = (i: number) => route.first + i * route.interval;
export function processFrame(p: number, base: number, mobile: boolean) {
  const climb = ramp(p, route.crestStart, route.first);
  let z = MathUtils.lerp(timing.endZ, route.stationZ, climb);
  let turn = 0;
  for (let i = 0; i < 3; i++) {
    const t = ramp(p, station(i) + 0.12, station(i + 1) - 0.12);
    z -= route.spacing * t;
    turn += Math.sin(Math.PI * t) * (i % 2 ? -1 : 1);
  }
  const flight = ramp(p, route.departure, route.arrival);
  const arc = Math.sin(flight * Math.PI);
  return {
    flight,
    x: arc * (mobile ? 0.52 : 1.68),
    z: MathUtils.lerp(z, route.finalZ, flight),
    y: base - arc * 0.9 + 2.1 * Math.sin(Math.PI * climb) + turn * 0.52,
    pitch: 0.064 * arc - 0.24 * Math.sin(Math.PI * climb) - turn * 0.06,
    yaw: arc * (mobile ? 0.03 : 0.09) + turn * (mobile ? 0.04 : 0.14),
    bend: ramp(p, 1.1, 1.36),
    out: 1 - ramp(p, 1.1, 1.26),
  };
}
export function reveal(p: number, i: number) {
  const t = p - station(i);
  return (
    ramp(t, -0.24, -0.1) *
    (i === 3 ? 1 - ramp(p, route.departure, 3.97) : 1 - ramp(t, 0.14, 0.27))
  );
}
