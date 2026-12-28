import * as T from "three";
import * as shaders from "./shaders";
import { timing } from "./motion";

export function createWorld(aspect: number) {
  const scene = new T.Scene();
  const mobile = aspect <= 1;
  const radius = mobile
    ? Math.min(0.174 * aspect, 0.106)
    : Math.min(0.106 * aspect, 0.159);
  const crown = mobile ? 0.48 : 0.168;
  const center = 1 - (crown + (mobile ? 0.9 : 0.84));
  const uniforms = {
    skyTop: { value: 0 },
    uvScale: { value: 1 },
    aspect: { value: aspect },
    mobile: { value: +mobile },
    radius: { value: radius },
    crown: { value: crown },
    veil: { value: 1 },
    light: { value: 1 },
  };
  const plane = new T.PlaneGeometry();
  function layer(
    fragment: string,
    z: number,
    order: number,
    overrides: Partial<T.ShaderMaterialParameters> = {},
    ring = 0,
  ) {
    const mat = new T.ShaderMaterial({
      uniforms: { ...uniforms, rim: { value: ring } },
      vertexShader: shaders.vertex,
      fragmentShader: shaders.common + fragment,
      transparent: true,
      depthWrite: false,
      ...overrides,
    });
    const mesh = new T.Mesh(plane, mat);
    const height = (order === 0 ? timing.endZ : timing.startZ) - z;
    mesh.scale.set(height * aspect, height, 1);
    mesh.position.set(0, order === 0 ? center : 0, z);
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  }
  const horizon = layer(shaders.horizon, -6, 0);
  // Overscan for the full camera path, keeping the final horizon framing.
  horizon.scale.multiplyScalar(2.5);
  horizon.material.uniforms.uvScale = { value: 2.5 };
  // A continuous arch with vertical jambs running down the length of the passage.
  const r = radius * 2;
  const top = 1 - 2 * crown - r;
  const path = new T.Path();
  path.moveTo(-r, -1.2);
  path.lineTo(-r, top);
  path.absarc(0, top, r, Math.PI, 0, true);
  path.lineTo(r, -1.2);
  const vertices: number[] = [];
  for (const pt of path.getPoints(64))
    vertices.push(pt.x, pt.y, 0, pt.x, pt.y, -timing.tunnelDepth);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  const faces: number[] = [];
  for (let i = 2; i < vertices.length / 3; i += 2)
    faces.push(i - 2, i - 1, i, i, i - 1, i + 1);
  geo.setIndex(faces);
  const tunnel = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: `varying float z; void main(){z=-position.z/${timing.tunnelDepth};gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float z; void main(){gl_FragColor=vec4(vec3(.01,.56,.51)+vec3(.77,.52,.49)*(exp(-z*6.)+.91*exp((z-1.)*3.))+.12*sin(z*5.),1.);}`,
    }),
  );
  tunnel.renderOrder = 1;
  scene.add(tunnel);
  layer(shaders.entrance, 0, 2);
  for (let i = 1; i <= 3; i++) {
    const z = 0.068 * i;
    const ring = layer(
      shaders.ring,
      z,
      2 + i,
      { blending: T.AdditiveBlending },
      i,
    );
    const dr = radius * [0, 0.108, 0.216, 0.34][i];
    ring.material.uniforms.radius = { value: radius + dr };
    ring.material.uniforms.crown = { value: crown - dr };
  }
  layer(shaders.dune, 0.28, 7, {
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  });

  scene.add(stars(aspect, mobile));
  return {
    scene,
    center,
    update(f: { veil: number; light: number; z: number }) {
      horizon.visible = tunnel.visible = f.veil < 1;
      uniforms.veil.value = f.veil;
      uniforms.light.value = f.light;
      uniforms.skyTop.value =
        (timing.endZ - f.z) / (2 * (timing.endZ - horizon.position.z));
    },
    dispose() {
      scene.children.forEach((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Points) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      });
    },
  };
}

function stars(aspect: number, mobile: boolean) {
  let seed = 8028;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts: number[] = [],
    sizes: number[] = [];
  for (let i = 0; i < (mobile ? 151 : 195); i++) {
    const x = random() - 0.5,
      y = random() * (mobile ? 0.79 : 0.7),
      z = 0.21 + random() * 0.55;
    if (
      mobile
        ? y < 0.12 || Math.abs(x) < (y < 0.43 ? 0.38 : 0.27)
        : Math.abs(x) < 0.156 ||
          (y > 0.55 && x < -0.15) ||
          (y > 0.56 && x > 0.32)
    )
      continue;
    pts.push(x * aspect * (2 - z), (0.5 - y) * (2 - z), z);
    sizes.push(0.09 + 0.88 * random() ** 2.45);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  geo.setAttribute("size", new T.Float32BufferAttribute(sizes, 1));
  const points = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { scale: { value: 1 } },
      vertexShader: `attribute float size; uniform float scale; varying float s;
 void main(){s=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 gl_PointSize=scale*(.45+size)*2./max(.4,gl_Position.w);}`,
      fragmentShader: `varying float s; void main(){float r=length(gl_PointCoord-.5);
 gl_FragColor=vec4(vec3(.77,1.,.97)*(1.-smoothstep(.043,.077,r))+vec3(.0,.21,.18)*exp(-r*8.),min(s*2.,1.));}`,
    }),
  );
  points.renderOrder = 6;
  return points;
}
