import { PerspectiveCamera, Vector3 } from "three";
import type { createWorld } from "./geometry";
import { timing, type MotionFrame } from "./motion";

// Canvas2D path for unavailable/lost GL contexts. Use the active camera's
// projection for every layer, including each independently clipped rib.
export function paint(
  ctx: CanvasRenderingContext2D,
  camera: PerspectiveCamera,
  world: ReturnType<typeof createWorld>,
  f: MotionFrame,
) {
  const { width: w, height: h } = ctx.canvas;
  const {
    portalR: r,
    portalCrownY: top,
    portalFloorY: bottom,
    drRatios,
  } = world.portal;
  const x = w / 2;
  camera.updateMatrixWorld();
  function project(a: number, b: number, z: number) {
    const v = new Vector3(a, b, z).project(camera);
    return { x: (1 + v.x) * x, y: ((1 - v.y) * h) / 2 };
  }
  ctx.fillStyle = "#000405";
  ctx.fillRect(0, 0, w, h);
  if (f.z <= timing.horizonZ + 0.1) return;
  const horizon = project(
    0,
    world.centerY +
      (world.mobile ? -0.104 : 0.013) * (timing.endZ - timing.horizonZ),
    timing.horizonZ,
  );
  const scale = (timing.endZ - timing.horizonZ) / (f.z - timing.horizonZ);
  ctx.save();
  ctx.translate(x, horizon.y);
  ctx.scale(w * 0.46 * scale, h * (world.mobile ? 0.23 : 0.44) * scale);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, "white");
  glow.addColorStop(0.18, "#00dac6");
  glow.addColorStop(1, "#00111000");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, 0.5, 1, 0.5, 0, 0, 7);
  ctx.shadowColor = "cyan";
  ctx.shadowBlur = h * 0.05;
  ctx.fill();
  ctx.strokeStyle = "#00e5c322";
  ctx.lineWidth = 0.003;
  for (let i = 1; i <= 12; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0.26 + i * 0.02, 0.28 + i * 0.06, 0.17 + i * 0.027, 0, 0, 7);
    ctx.stroke();
  }
  ctx.restore();
  // Project contour lines on the near slope as the camera ascends.
  if (f.z < timing.endZ) {
    ctx.save();
    ctx.strokeStyle = "#81fff967";
    for (let j = 1; j <= 26; j++) {
      const d = j / 26;
      const z = timing.horizonZ + 7 * (1 - Math.exp(-3 * d));
      if (z >= f.z - 0.3) continue;
      ctx.beginPath();
      for (let k = -32; k <= 32; k++) {
        const u = k / 32;
        const v = project(
          u * camera.aspect * 6,
          world.centerY + (world.mobile ? -1.248 : 0.156) - u * u * 4 - d * 2,
          z,
        );
        ctx.lineTo(v.x, v.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function arch(z: number, radius: number, crown: number, floor: number) {
    const center = project(0, crown - radius, z),
      rad = project(radius, crown - radius, z).x - x;
    const foot = project(0, floor, z).y;
    const path = new Path2D();
    path.arc(x, center.y, Math.abs(rad), Math.PI, 2 * Math.PI);
    path.lineTo(x + rad, foot);
    path.lineTo(x - rad, foot);
    path.closePath();
    return path;
  }
  ctx.save();
  for (let i = 8; i >= 0; i--) {
    const z = (-i * timing.tunnelDepth) / 8;
    if (f.z - z < camera.near) continue;
    const path = arch(z, r, top, bottom);
    const wall = new Path2D(path);
    wall.rect(0, 0, w, h);
    ctx.fillStyle = i ? "#002124" : "#000506";
    ctx.fill(wall, "evenodd");
    ctx.strokeStyle = i ? "#16a499" : "#eaffff";
    ctx.shadowBlur = h * 0.024;
    ctx.shadowColor = "#00ffe0";
    if (!i && f.veil > 0) {
      const g = ctx.createLinearGradient(
        0,
        project(0, top, z).y,
        0,
        project(0, bottom, z).y,
      );
      g.addColorStop(0, "#acfffc");
      g.addColorStop(0.08, "#00dfce");
      g.addColorStop(0.35, "#00ad9c");
      g.addColorStop(0.7, "#00f2d1");
      g.addColorStop(1, "#dafffd");
      ctx.fillStyle = g;
      ctx.globalAlpha = f.veil;
      ctx.fill(path);
      ctx.globalAlpha = 1;
    }
    ctx.stroke(path);
  }
  timing.archZ.forEach((z, i) => {
    if (f.z - z < camera.near) return;
    const k = (timing.startZ - z) / timing.startZ,
      dr = r * drRatios[i];
    ctx.strokeStyle = "#02dac8";
    ctx.stroke(arch(z, (r + dr) * k, (top + dr) * k, bottom * k));
  });
  ctx.restore();
  for (let i = 1; i <= 180; i++) {
    const z = 0.4 + (i % 41) * 0.108;
    if (f.z - z < 0.1) continue;
    const u = ((i * 0.618034) % 1) - 0.5;
    if (Math.abs(u) < 0.16) continue;
    const d = timing.startZ - z;
    const p = project(
      u * d * camera.aspect,
      (0.5 - ((i * 0.3471) % 0.77)) * d,
      z,
    );
    ctx.fillStyle = "#bafffa";
    ctx.fillRect(p.x, p.y, 1 + (i % 2), 1 + (i % 2));
  }
  const z = 1.1;
  if (f.z > z + 0.1) {
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const u = i / 100,
        t = Math.min(1, Math.max(0, (u - 0.42) / 0.7));
      const y =
        (world.mobile ? 0.9 : 0.85) -
        (world.mobile ? 0.1 : 0.3) * t * t * (3 - 2 * t) +
        0.005 * Math.sin(u * 15);
      const p = project(
        (u - 0.5) * camera.aspect * (timing.startZ - z),
        (0.5 - y) * (timing.startZ - z),
        z,
      );
      ctx.lineTo(p.x, p.y);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    const g = ctx.createRadialGradient(
      x,
      h * (world.mobile ? 0.9 : 0.85),
      0,
      x,
      h * 0.85,
      w * 0.44,
    );
    g.addColorStop(0, "#36ffdf");
    g.addColorStop(0.5, "#004c44");
    g.addColorStop(1, "#000706");
    ctx.fillStyle = g;
    ctx.fill();
  }
}
