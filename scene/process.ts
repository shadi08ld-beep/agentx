import * as T from "three";
import { route, station } from "./motion";

const tau = Math.PI * 2;
const V = T.Vector3;
type Point = T.Vector3;
const polar = (a: number, r: number, z = 0) =>
  new V(r * Math.cos(a), r * Math.sin(a), z);

// Two dynamic batches. Canvas2D projects the very same vertices on GPU failure.
function batch(points: boolean) {
  const geo = new T.BufferGeometry(),
    data = new Float32Array(24000 * 3),
    power = new Float32Array(24000);
  geo.setAttribute(
    "position",
    new T.BufferAttribute(data, 3).setUsage(T.DynamicDrawUsage),
  );
  geo.setAttribute(
    "power",
    new T.BufferAttribute(power, 1).setUsage(T.DynamicDrawUsage),
  );
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { resolution: { value: 1 } },
    vertexShader: `attribute float power; varying float light; uniform float resolution;
 void main(){
 vec4 p=modelViewMatrix*vec4(position,1.);
 light=power*(1.-smoothstep(10.,22.,-p.z))*smoothstep(.6,3.,-p.z);
 gl_Position=projectionMatrix*p;
 gl_PointSize=clamp(resolution*abs(power)/max(1.,-p.z),2.,power<0.?1024.:256.);
 }`,
    fragmentShader: `varying float light; void main(){
 float amount=light*1.33;
 ${
   points
     ? `float d=length(gl_PointCoord-.5);
 amount=(.36*exp(-d*9.)+1.55*exp(-d*d*420.))*min(1.,light)+.11*max(0.,light-1.)*exp(-d*d*28.); if(light<0.)amount=-light*.006*exp(-d*d*24.);`
     : ""
 }
 gl_FragColor=vec4(vec3(.12,.98,.88)*amount+vec3(.74,.15,.15)*max(0.,amount-.8),1.);}`,
  });
  const mesh = points ? new T.Points(geo, mat) : new T.LineSegments(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = points ? 32 : 31;
  let n = 0;
  return {
    mesh,
    reset() {
      n = 0;
    },
    add(v: Point, b: number) {
      v.toArray(data, n * 3);
      power[n++] = b;
    },
    finish(height: number) {
      mat.uniforms.resolution.value = height * 0.32;
      geo.setDrawRange(0, n);
      geo.attributes.position.needsUpdate =
        geo.attributes.power.needsUpdate = true;
    },
    paint(ctx: CanvasRenderingContext2D, camera: T.Camera) {
      const { width: w, height: h } = ctx.canvas;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let j = 0; j < n; j++) {
        const v = new V()
          .fromArray(data, j * 3)
          .applyMatrix4(camera.matrixWorldInverse);
        const d = -v.z;
        v.applyMatrix4(camera.projectionMatrix);
        const x = ((v.x + 1) * w) / 2,
          y = ((1 - v.y) * h) / 2;
        const b =
          power[j] *
          (1 - T.MathUtils.smoothstep(d, 10, 22)) *
          T.MathUtils.smoothstep(d, 0.6, 3);
        if (points) {
          if (b <= 0) continue;
          ctx.shadowColor = "cyan";
          ctx.shadowBlur = 10;
          ctx.fillStyle = "#81fff5";
          ctx.beginPath();
          ctx.arc(x, y, Math.min(9, (b * h * 0.018) / d), 0, tau);
          ctx.fill();
        } else if (j % 2 === 0) {
          ctx.beginPath();
          ctx.moveTo(x, y);
        } else if (b && d > 1) {
          ctx.lineTo(x, y);
          ctx.strokeStyle = "rgba(36,255,225," + Math.min(1, b) + ")";
          ctx.stroke();
        }
      }
      ctx.restore();
    },
    dispose() {
      mat.dispose();
      geo.dispose();
    },
  };
}

export function createProcess(scene: T.Scene, aspect: number) {
  const mobile = aspect <= 1,
    lines = batch(false),
    lights = batch(true);
  scene.add(lines.mesh, lights.mesh);
  const size = mobile
    ? Math.min(1.48, aspect * 2.55)
    : Math.min(2.46, aspect * 1.69);
  const centers = Array.from(
    { length: 4 },
    (_, i) =>
      new V(
        mobile ? 0 : (i % 2 ? -1 : 1) * aspect * 1.79,
        mobile ? -1.39 : 0,
        route.stationZ - 8 - i * route.spacing,
      ),
  );
  let seed = 117;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const prospects = Array.from({ length: 86 }, () =>
    new V(random() - 0.5, random() - 0.5, random() - 0.5)
      .normalize()
      .multiplyScalar(0.5 + 0.58 * random()),
  );
  function update(p: number, z: number, base: number, h: number) {
    lines.reset();
    lights.reset();
    const spark = (a: Point, b = 1) => lights.add(a, b);
    const wire = (a: Point, b: Point, k = 0.22) => {
      lines.add(a, k);
      lines.add(b, k);
    };
    if (p <= route.crestStart) {
      lines.finish(h);
      lights.finish(h);
      return;
    }
    // A continuous set of guide rails from the far side of the crest.
    for (let j = -5; j <= 5; j++) {
      let last: Point | undefined;
      for (let i = 0; i <= 140; i++) {
        const depth = -24 - i * 0.4;
        if (depth > z || depth < z - 23) continue;
        const a = new V(
          j * 0.85 + 0.72 * Math.sin(depth * 0.32),
          base - 3.6 + 0.6 * Math.sin(depth * 0.3 + j * 0.12),
          depth,
        );
        if (last) wire(last, a, j === 0 ? 0.33 : 0.085);
        last = a;
      }
    }
    centers.forEach((center, i) => {
      if (z - center.z > 26 || z - center.z < -5) return;
      const t = T.MathUtils.smootherstep(
        p,
        station(i) - 0.29,
        station(i) + 0.23,
      );
      const origin = center.clone();
      origin.y += base;
      spark(origin, -size * 10);

      const rotation = new T.Euler(
        0.12 * Math.sin(t * tau),
        i === 3 ? -0.3 * (1 - t) : t * 0.85 - 0.45,
        0,
      );
      const at = (v: Point) =>
        v.clone().applyEuler(rotation).multiplyScalar(size).add(origin);
      function curve(fn: (a: number) => Point, b: number, n = 80) {
        let prev = at(fn(0));
        for (let j = 1; j <= n; j++) {
          const next = at(fn(j / n));
          wire(prev, next, b);
          prev = next;
        }
      }
      if (i === 0) {
        const nodes = prospects.map((v, j) =>
          at(
            v.clone().multiplyScalar(j % 5 === 0 ? 1 - 0.37 * t : 1 + 0.12 * t),
          ),
        );
        nodes.forEach((a, j) => {
          const selected = j % 5 === 0;
          spark(a, selected ? 0.6 + t * 1.65 : 0.53 - 0.29 * t);
          for (let k = 0; k < j; k++)
            if (a.distanceTo(nodes[k]) < size * 0.53) wire(a, nodes[k], 0.16);
          if (selected) {
            wire(a, origin, 0.55 * t);
            curve((u) => vRing(prospects[j], u, 0.046, t), 0.8 * t, 16);
          }
        });
        function vRing(v: Point, u: number, r: number, t: number) {
          return polar(u * tau, r).addScaledVector(v, 1 - 0.37 * t);
        }
        for (let k = 0; k < 3; k++)
          curve(
            (u) =>
              polar(u * tau, 1.06 - 0.37 * t).applyAxisAngle(
                new V(1, 0, 0),
                0.65 * k + t,
              ),
            0.26,
          );
      } else if (i === 1) {
        spark(origin, 7);
        for (let j = 0; j < 24; j++) {
          const axis = new V(Math.cos(j * 0.53), Math.sin(j * 0.53), 0);
          const path = (u: number) =>
            polar(
              tau * u,
              j < 15 ? 0.37 + 0.06 * Math.sin(j) : 0.84 + 0.28 * (1 - t),
            ).applyAxisAngle(axis, j * 0.37 + t);
          curve(path, j < 15 ? 0.32 : 0.23);
          if (j >= 15) {
            const a = at(path((t + j * 0.35) % 1));
            spark(a, 1.6);
            wire(origin, a, 0.27);
            for (let k = 0; k < 3; k++)
              curve(
                (u) =>
                  polar(u * tau, 0.066)
                    .applyAxisAngle(axis, k)
                    .add(path((t + j * 0.35) % 1)),
                0.68,
                20,
              );
          }
        }
      } else if (i === 2) {
        const grid = (u: number, v: number) =>
          new V(
            u * 1.02,
            0.38 * Math.sin(3 * u + v * 2 + t * 4) + v * 0.45,
            0.87 * v,
          );
        for (let j = -8; j <= 8; j++) {
          const v = j / 8;
          curve((u) => grid(2 * u - 1, v), 0.29);
          curve((u) => grid(v, 2 * u - 1), 0.16);
          for (let k = -5; k <= 5; k++) spark(at(grid(k / 5, v)), 0.42);
          const signal = (t * 1.5 + j * 0.618 + 10) % 1;
          spark(at(grid(signal * 2 - 1, v)), 1.75);
          for (let k = 0; k < 10; k++)
            spark(at(grid(signal * 2 - 1 - k * 0.014, v)), 0.84 - k * 0.07);
        }
      } else {
        for (let j = 0; j < 22; j++) {
          const stream = (u: number) =>
            new V(
              -1.32 + 1.01 * u,
              (1 - u) * Math.sin(j * 2 + u * 4) * 0.87,
              0.55 * (1 - u) * Math.cos(j + u * 4),
            );
          curve(stream, 0.17, 32);
          spark(at(stream(Math.min(1, t * 1.35 - j * 0.016))), 1.05);
        }
        for (let j = 0; j < 4; j++) {
          const x = -0.31 + j * 0.044,
            y = -0.72 + j * 0.04,
            d = -j * 0.09;
          const a = [
            new V(x, y, d),
            new V(x + 0.95, y, d),
            new V(x + 0.95, y + 1.42, d),
            new V(x, y + 1.42, d),
          ];
          a.forEach((v, k) =>
            wire(at(v), at(a[(k + 1) % 4]), j === 0 ? 0.98 : 0.24),
          );
        }
        for (let j = 0; j < 10; j++) {
          const y = 0.51 - j * 0.112;
          wire(
            at(new V(-0.18, y, 0.01)),
            at(
              new V(
                -0.18 +
                  (j === 0 ? 0.36 : 0.58 + 0.08 * Math.cos(j)) *
                    T.MathUtils.smoothstep(t * 1.6 - j * 0.05, 0, 0.6),
                y,
                0.01,
              ),
            ),
            j === 0 ? 1 : 0.49,
          );
        }
        const badge = new V(0.66, 0.68, 0.12);
        for (let k = 0; k < 4; k++)
          curve(
            (u) => polar(u * tau, 0.225 + k * 0.022).add(badge),
            k === 0 ? 1 : 0.25,
          );
        const check = [
          new V(0.54, 0.68, 0.13),
          new V(0.63, 0.59, 0.13),
          new V(0.8, 0.77, 0.13),
        ];
        wire(at(check[0]), at(check[1]), 1.5 * t);
        wire(at(check[1]), at(check[2]), 1.5 * t);
        spark(at(check[2]), t);
      }
    });
    lines.finish(h);
    lights.finish(h);
  }
  return {
    update,
    paint(ctx: CanvasRenderingContext2D, camera: T.Camera) {
      lines.paint(ctx, camera);
      lights.paint(ctx, camera);
    },
    dispose() {
      lines.dispose();
      lights.dispose();
    },
  };
}
