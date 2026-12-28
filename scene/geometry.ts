import * as T from "three";
import * as shaders from "./shaders";
import { timing, type MotionFrame } from "./motion";

function bell(a: number) {
  return Math.exp(-a * a);
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = T.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function ridgeScreenY(u: number, mobile: boolean) {
  const x = T.MathUtils.clamp(u, -0.25, 1.25);
  if (mobile) {
    return (
      0.903 -
      0.107 * smoothstep(0.49, 1.07, x) -
      0.006 * bell((x - 0.19) / 0.11) +
      0.004 * bell((x - 0.42) / 0.13)
    );
  }
  const slope = smoothstep(0.42, 1.22, x);
  return (
    0.849 -
    0.347 * slope -
    0.012 * bell((x - 0.28) / 0.09) +
    0.007 * bell((x - 0.47) / 0.1)
  );
}

function ridgeCrestZ(u: number, mobile: boolean) {
  const rightHill = smoothstep(0.46, 1.06, u);
  const leftFlank = smoothstep(0.38, -0.08, u);
  const centerSaddle = mobile ? 1.5 : 1.58;
  return centerSaddle + rightHill * (mobile ? 1.05 : 1.52) + leftFlank * 0.78;
}

export function createWorld(aspect: number) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x000405);

  const mobile = aspect <= 1;
  const radius = mobile
    ? Math.min(0.174 * aspect, 0.106)
    : Math.min(0.106 * aspect, 0.159);
  const crown = mobile ? 0.48 : 0.168;
  const floorV = mobile ? 0.9 : 0.84;

  // World-space coordinates at portal plane (z = 0, distance D0 = startZ)
  const D0 = timing.startZ - timing.portalZ;
  const portalR = radius * D0;
  const portalCrownY = (0.5 - crown) * D0;
  const portalArchCenterY = portalCrownY - portalR;
  const portalFloorY = (0.5 - floorV) * D0;
  const centerY = (portalCrownY + portalFloorY) * 0.5;

  const sharedUniforms = {
    skyTop: { value: 0 },
    uvScale: { value: 1 },
    aspect: { value: aspect },
    mobile: { value: +mobile },
    radius: { value: radius },
    crown: { value: crown },
    veil: { value: 1 },
    horizonHaze: { value: 0.16 },
    rim: { value: 0 },
  };
  const archRevealUniform = { value: 0 };
  const emergeDepthUniform = { value: 0 };
  const flashUniform = { value: 0 };
  const heroStarScale = { value: 1 };
  const outcomeStarScale = { value: 1 };

  const unitPlane = new T.PlaneGeometry(1, 1);
  const disposables: Array<{ dispose(): void }> = [unitPlane];

  function createShaderPlane(
    fragment: string,
    z: number,
    order: number,
    height: number,
    y: number,
    uvScale: number,
    overrides: Partial<T.ShaderMaterialParameters> = {},
    extraUniforms: Record<string, T.IUniform> = {},
  ) {
    const mat = new T.ShaderMaterial({
      uniforms: {
        ...sharedUniforms,
        uvScale: { value: uvScale },
        ...extraUniforms,
      },
      vertexShader: shaders.vertex,
      fragmentShader: shaders.common + fragment,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: T.FrontSide,
      ...overrides,
    });
    disposables.push(mat);
    const mesh = new T.Mesh(unitPlane, mat);
    mesh.scale.set(height * aspect * uvScale, height * uvScale, 1);
    mesh.position.set(0, y, z);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // 1. OUTCOME HORIZON ENVIRONMENT (z = -4.8 to -24.0)
  // ---------------------------------------------------------------------------
  const horizonDistEnd = timing.endZ - timing.horizonZ; // 12.0
  const horizon = createShaderPlane(
    shaders.horizon,
    timing.horizonZ,
    0,
    horizonDistEnd,
    centerY,
    2.8,
    { transparent: false, depthTest: true, depthWrite: true },
  );

  // Bend the original UV grid along sight rays, retaining the crest silhouette.
  const slope = new T.PlaneGeometry(1, 1, 160, 160);
  // Align mesh rows with contours so no triangle straddles the lip.
  const uv = slope.attributes.uv,
    pos = slope.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const x = (uv.getX(i) - 0.5) * 5.6;
    const v = (0.5 - uv.getY(i)) * 2.8;
    const offset =
      (mobile ? 0.104 : -0.013) + (0.41 * x * x) / (mobile ? 2.17 : 1.16);
    const row = v + Math.min(0.85, offset) * (1 - Math.abs(v) / 1.4);
    uv.setY(i, 0.5 - row / 2.8);
    pos.setY(i, -row / 2.8);
  }
  disposables.push(slope);
  horizon.material.uniforms.bend = { value: 0 };
  horizon.material.vertexShader = shaders.hillVertex;
  function climb(bend: number) {
    horizon.geometry = bend > 0 ? slope : unitPlane;
    horizon.material.uniforms.bend.value = bend;
  }
  // Volumetric atmospheric mist strata staged at real depths beyond the exit
  // (depth-tested against opaque tunnel walls so they never bleed through!)
  const mistSpecs = [
    { z: -6.8, yOffset: -0.45, w: 13, h: 4.5, density: 0.16 },
    { z: -10.2, yOffset: -0.3, w: 18, h: 6.4, density: 0.14 },
    { z: -14.2, yOffset: -0.15, w: 24, h: 8.5, density: 0.11 },
    { z: -18.5, yOffset: 0.05, w: 30, h: 10.5, density: 0.09 },
  ];
  const mistMeshes: T.Mesh[] = [];
  for (const spec of mistSpecs) {
    const mat = new T.ShaderMaterial({
      uniforms: {
        emergeDepth: emergeDepthUniform,
        density: { value: spec.density },
        flash: flashUniform,
      },
      vertexShader: shaders.mistStratumVertex,
      fragmentShader: shaders.mistStratumFragment,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: T.AdditiveBlending,
    });
    disposables.push(mat);
    const m = new T.Mesh(unitPlane, mat);
    m.scale.set(spec.w * Math.max(aspect, 0.85), spec.h, 1);
    m.position.set(0, centerY + spec.yOffset, spec.z);
    m.renderOrder = 2;
    m.frustumCulled = false;
    scene.add(m);
    mistMeshes.push(m);
  }

  // Corridor & Outcome volume floating luminous motes (depth-tested against tunnel walls)
  const outcomeParticles = createOutcomeParticles(
    aspect,
    mobile,
    centerY,
    portalR,
    outcomeStarScale,
    emergeDepthUniform,
    disposables,
  );
  outcomeParticles.renderOrder = 6;
  scene.add(outcomeParticles);

  // ---------------------------------------------------------------------------
  // 2. TRUE 3D ARCHED PORTAL CORRIDOR & 8 SCULPTURAL RIBS (z = -0.015 to -4.8)
  // ---------------------------------------------------------------------------
  const tunnelGroup = new T.Group();
  scene.add(tunnelGroup);

  const archCurve = buildArchProfile(
    portalR * 1.006,
    portalArchCenterY,
    portalFloorY - 0.03,
  );
  const tunnelWallGeo = buildExtrudedArchStrip(
    archCurve,
    -0.015,
    -timing.tunnelDepth,
    24,
    true,
    "arc",
  );
  disposables.push(tunnelWallGeo);
  const tunnelWallMat = new T.ShaderMaterial({
    uniforms: {
      tunnelDepth: { value: timing.tunnelDepth },
    },
    vertexShader: shaders.tunnelVertex,
    fragmentShader: shaders.tunnelFragment,
    side: T.FrontSide,
    depthTest: true,
    depthWrite: true,
  });
  disposables.push(tunnelWallMat);
  const tunnelWalls = new T.Mesh(tunnelWallGeo, tunnelWallMat);
  tunnelWalls.renderOrder = 4;
  tunnelGroup.add(tunnelWalls);

  // Mirror-dark reflective corridor floor with perspective slats
  const tunnelFloorGeo = new T.PlaneGeometry(
    portalR * 2.06,
    timing.tunnelDepth,
    1,
    16,
  );
  disposables.push(tunnelFloorGeo);
  const tunnelFloorMat = new T.ShaderMaterial({
    vertexShader: shaders.tunnelFloorVertex,
    fragmentShader: shaders.tunnelFloorFragment,
    side: T.FrontSide,
    depthTest: true,
    depthWrite: true,
  });
  disposables.push(tunnelFloorMat);
  const tunnelFloor = new T.Mesh(tunnelFloorGeo, tunnelFloorMat);
  tunnelFloor.rotation.x = -Math.PI / 2;
  tunnelFloor.position.set(0, portalFloorY, -timing.tunnelDepth * 0.5);
  tunnelFloor.renderOrder = 4;
  tunnelGroup.add(tunnelFloor);

  // 8 sculptural 3D recessed architectural arch ribs spaced along the 4.8-unit passage
  const ribCount = 8;
  const ribProfile = buildArchProfile(
    portalR * 0.938,
    portalArchCenterY,
    portalFloorY,
  );
  for (let i = 0; i < ribCount; i++) {
    const frac = (i + 0.55) / ribCount;
    const zCenter = -timing.tunnelDepth * frac;
    const ribGeo = buildExtrudedArchStrip(
      ribProfile,
      zCenter + 0.065,
      zCenter - 0.065,
      2,
      true,
      "depth",
    );
    disposables.push(ribGeo);
    const ribMat = new T.ShaderMaterial({
      uniforms: { ribT: { value: frac } },
      vertexShader: shaders.tunnelRibVertex,
      fragmentShader: shaders.tunnelRibFragment,
      side: T.DoubleSide,
      depthTest: true,
      depthWrite: true,
    });
    disposables.push(ribMat);
    const ribMesh = new T.Mesh(ribGeo, ribMat);
    ribMesh.renderOrder = 5;
    tunnelGroup.add(ribMesh);
  }

  // ---------------------------------------------------------------------------
  // 3. PORTAL FACADE WALL & RADIAL-PARTING LIGHT VEIL (z = 0)
  // ---------------------------------------------------------------------------
  createShaderPlane(shaders.entrance, timing.portalZ, 7, D0, 0, 2.5);

  // ---------------------------------------------------------------------------
  // 4. THREE STAGGERED 3D ARCHITECTURAL CONCENTRIC ARCHES (z = 0.90, 1.85, 2.85)
  // ---------------------------------------------------------------------------
  const drRatios = [0.108, 0.216, 0.34];
  for (let i = 0; i < 3; i++) {
    const ringIndex = i + 1;
    const zFront = timing.archZ[i];
    const depth = timing.archDepth[i];
    const Di = timing.startZ - zFront;
    const dr = radius * drRatios[i];
    const rScreen = radius + dr;
    const crownScreen = crown - dr;

    // Projectively aligned to exact p = 0 Hero silhouette
    const worldR = rScreen * Di;
    const worldArchCenterY = (0.5 - (crown + radius)) * Di;
    const worldFloorY = (0.5 - floorV) * Di;

    // (a) Deep 3D extruded inner soffit (ceiling & jamb thickness behind the rim)
    const soffitProfile = buildArchProfile(
      worldR,
      worldArchCenterY,
      worldFloorY,
    );
    const soffitGeo = buildExtrudedArchStrip(
      soffitProfile,
      zFront,
      zFront - depth,
      4,
      true,
      "depth",
    );
    disposables.push(soffitGeo);
    const soffitMat = new T.ShaderMaterial({
      uniforms: {
        rim: { value: ringIndex },
        archReveal: archRevealUniform,
      },
      vertexShader: shaders.archSoffitVertex,
      fragmentShader: shaders.archSoffitFragment,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: T.DoubleSide,
    });
    disposables.push(soffitMat);
    const soffitMesh = new T.Mesh(soffitGeo, soffitMat);
    soffitMesh.renderOrder = 8 + i * 2;
    soffitMesh.frustumCulled = false;
    scene.add(soffitMesh);

    // (b) Luminous front rim & soft additive teal halo at zFront
    createShaderPlane(
      shaders.ring,
      zFront,
      9 + i * 2,
      Di,
      0,
      2.4,
      { blending: T.AdditiveBlending },
      {
        rim: { value: ringIndex },
        radius: { value: rScreen },
        crown: { value: crownScreen },
      },
    );
  }

  // ---------------------------------------------------------------------------
  // 5. FULL-DEPTH 3D HERO STARFIELD & FOREGROUND MOTES (z = 0.4 to 5.25)
  // ---------------------------------------------------------------------------
  const heroStars = createHeroStars(aspect, mobile, heroStarScale, disposables);
  heroStars.renderOrder = 14;
  scene.add(heroStars);

  // ---------------------------------------------------------------------------
  // 6. TRUE 3D SCULPTED FOREGROUND TERRAIN & CREST ATMOSPHERIC HAZE
  // ---------------------------------------------------------------------------
  const { terrainMesh, crestGlowMesh } = createSculptedTerrain(
    aspect,
    mobile,
    portalFloorY,
    archRevealUniform,
    disposables,
  );
  terrainMesh.renderOrder = 15;
  crestGlowMesh.renderOrder = 16;
  scene.add(terrainMesh);
  scene.add(crestGlowMesh);

  return {
    scene,
    centerY,
    mobile,
    climb,
    portal: { portalR, portalCrownY, portalFloorY, drRatios },
    setPointScale(ratio: number, w: number, h: number) {
      const base = ratio * Math.min(w, h) * 0.017 * (timing.startZ / 2);
      heroStarScale.value = base;
      outcomeStarScale.value = base * 0.78;
    },
    update(f: MotionFrame) {
      const portalOpen = f.veil < 0.998;
      horizon.visible = portalOpen && f.z > timing.horizonZ;
      tunnelGroup.visible = portalOpen && f.z > -timing.tunnelDepth - 0.15;
      for (const m of mistMeshes) m.visible = f.emergeDepth > 0.002;
      outcomeParticles.visible = f.emergeDepth > 0.002;

      const heroSideVisible = f.z > -0.35;
      terrainMesh.visible = heroSideVisible;
      crestGlowMesh.visible = heroSideVisible;
      heroStars.visible = f.z > 0.1;

      sharedUniforms.veil.value = f.veil;
      sharedUniforms.horizonHaze.value = f.horizonHaze;
      sharedUniforms.skyTop.value =
        (timing.endZ - f.z) / (2 * (timing.endZ - timing.horizonZ));
      archRevealUniform.value = f.archReveal;
      emergeDepthUniform.value = f.emergeDepth;
      flashUniform.value = f.flash;
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}

// -----------------------------------------------------------------------------
// Procedural 3D Geometry Builders
// -----------------------------------------------------------------------------

function buildArchProfile(r: number, archCenterY: number, floorY: number) {
  const pts: T.Vector2[] = [];
  const jambSteps = 10;
  const arcSteps = 44;

  for (let i = 0; i <= jambSteps; i++) {
    const t = i / jambSteps;
    pts.push(new T.Vector2(-r, T.MathUtils.lerp(floorY, archCenterY, t)));
  }
  for (let i = 1; i < arcSteps; i++) {
    const angle = Math.PI * (1 - i / arcSteps);
    pts.push(
      new T.Vector2(Math.cos(angle) * r, archCenterY + Math.sin(angle) * r),
    );
  }
  for (let i = 0; i <= jambSteps; i++) {
    const t = i / jambSteps;
    pts.push(new T.Vector2(r, T.MathUtils.lerp(archCenterY, floorY, t)));
  }
  return pts;
}

function buildExtrudedArchStrip(
  profile: T.Vector2[],
  zStart: number,
  zEnd: number,
  depthSegments: number,
  inwardNormals: boolean,
  uvMode: "arc" | "depth",
) {
  const n = profile.length;
  const rows = depthSegments + 1;
  const positions = new Float32Array(n * rows * 3);
  const uvs = new Float32Array(n * rows * 2);
  const indices: number[] = [];

  const arcU = new Float32Array(n);
  let totalLen = 0;
  for (let i = 1; i < n; i++) {
    totalLen += profile[i].distanceTo(profile[i - 1]);
    arcU[i] = totalLen;
  }
  for (let i = 0; i < n; i++) arcU[i] = totalLen > 0 ? arcU[i] / totalLen : 0;

  let minY = Infinity,
    maxY = -Infinity;
  for (const p of profile) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const spanY = Math.max(maxY - minY, 0.001);

  for (let row = 0; row < rows; row++) {
    const tz = row / depthSegments;
    const z = T.MathUtils.lerp(zStart, zEnd, tz);
    for (let i = 0; i < n; i++) {
      const idx = row * n + i;
      const p = profile[i];
      positions[idx * 3] = p.x;
      positions[idx * 3 + 1] = p.y;
      positions[idx * 3 + 2] = z;
      if (uvMode === "depth") {
        uvs[idx * 2] = tz;
        uvs[idx * 2 + 1] = (p.y - minY) / spanY;
      } else {
        uvs[idx * 2] = arcU[i];
        uvs[idx * 2 + 1] = tz;
      }
    }
  }

  for (let row = 0; row < depthSegments; row++) {
    for (let i = 0; i < n - 1; i++) {
      const a = row * n + i;
      const b = a + 1;
      const c = (row + 1) * n + i;
      const d = c + 1;
      if (inwardNormals) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new T.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedTerrain(
  aspect: number,
  mobile: boolean,
  portalFloorY: number,
  archRevealUniform: { value: number },
  disposables: Array<{ dispose(): void }>,
) {
  const segU = mobile ? 56 : 72;
  const frontRows = 16;
  const backRows = 10;
  const totalRows = backRows + frontRows + 1;
  const cols = segU + 1;

  const positions = new Float32Array(totalRows * cols * 3);
  const refAttr = new Float32Array(totalRows * cols * 3);
  const indices: number[] = [];

  const uMin = -0.22;
  const uMax = 1.22;
  const zBack = 0.02;
  const zFront = 4.65;
  const scaleFactor = mobile ? 1.65 : 1.0;

  for (let col = 0; col < cols; col++) {
    const u = T.MathUtils.lerp(uMin, uMax, col / segU);
    const yRidgeV = ridgeScreenY(u, mobile);
    const zCrest = ridgeCrestZ(u, mobile);
    const dCrest = timing.startZ - zCrest;
    const xCrest = (u - 0.5) * aspect * dCrest;
    const yCrest = (0.5 - yRidgeV) * dCrest;

    for (let row = 0; row < totalRows; row++) {
      const idx = row * cols + col;
      let x = xCrest;
      let y = yCrest;
      let z = zCrest;
      let backFactor = 0;

      if (row < backRows) {
        const tb = (backRows - row) / backRows;
        z = T.MathUtils.lerp(zCrest, zBack, tb);
        const dHere = timing.startZ - z;
        const yRay = yCrest * (dHere / dCrest);
        const targetFloor = Math.min(portalFloorY - 0.03, yRay - 0.14);
        y = T.MathUtils.lerp(yCrest, targetFloor, Math.pow(tb, 0.86));
        x = (u - 0.5) * aspect * T.MathUtils.lerp(dCrest, dHere * 0.92, tb);
        backFactor = tb;
      } else if (row > backRows) {
        const tf = (row - backRows) / frontRows;
        z = T.MathUtils.lerp(zCrest, zFront, Math.pow(tf, 1.12));
        const dHere = timing.startZ - z;
        const yRay = yCrest * (dHere / dCrest);
        const drop = (mobile ? 0.95 : 1.42) * Math.pow(tf, 1.06);
        const contourRipple =
          Math.sin(tf * Math.PI * 2.5 + u * 5.0) * 0.03 * tf * (1 - tf);
        y = yRay - drop + contourRipple;
        x = (u - 0.5) * aspect * dHere;
        backFactor = 0;
      }

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      const d0 = Math.max(0.1, timing.startZ - z);
      const refU = x / (aspect * d0) + 0.5;
      const refV = 0.5 - y / d0;
      const refB = Math.max(
        0,
        (refV - ridgeScreenY(refU, mobile)) * scaleFactor,
      );

      refAttr[idx * 3] = refU;
      refAttr[idx * 3 + 1] = refB;
      refAttr[idx * 3 + 2] = backFactor;
    }
  }

  for (let row = 0; row < totalRows - 1; row++) {
    for (let col = 0; col < cols - 1; col++) {
      const a = row * cols + col;
      const b = a + 1;
      const c = (row + 1) * cols + col;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const terrainGeo = new T.BufferGeometry();
  terrainGeo.setAttribute("position", new T.BufferAttribute(positions, 3));
  terrainGeo.setAttribute("aRef", new T.BufferAttribute(refAttr, 3));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();
  disposables.push(terrainGeo);

  const terrainMat = new T.ShaderMaterial({
    uniforms: {
      mobile: { value: +mobile },
      archReveal: archRevealUniform,
    },
    vertexShader: shaders.terrainVertex,
    fragmentShader: shaders.terrainFragment,
    side: T.FrontSide,
    depthTest: true,
    depthWrite: true,
  });
  disposables.push(terrainMat);

  const terrainMesh = new T.Mesh(terrainGeo, terrainMat);
  terrainMesh.frustumCulled = false;

  const glowPos = new Float32Array(cols * 2 * 3);
  const glowUv = new Float32Array(cols * 2 * 2);
  const glowRefX = new Float32Array(cols * 2);
  const glowIdx: number[] = [];

  for (let col = 0; col < cols; col++) {
    const u = T.MathUtils.lerp(uMin, uMax, col / segU);
    const yRidgeV = ridgeScreenY(u, mobile);
    const zCrest = ridgeCrestZ(u, mobile);
    const dCrest = timing.startZ - zCrest;
    const xCrest = (u - 0.5) * aspect * dCrest;
    const yCrest = (0.5 - yRidgeV) * dCrest;
    const airHeight = dCrest * (mobile ? 0.14 : 0.21);

    const bIdx = col * 2;
    const tIdx = bIdx + 1;
    glowPos[bIdx * 3] = xCrest;
    glowPos[bIdx * 3 + 1] = yCrest - 0.005;
    glowPos[bIdx * 3 + 2] = zCrest;

    glowPos[tIdx * 3] = xCrest;
    glowPos[tIdx * 3 + 1] = yCrest + airHeight;
    glowPos[tIdx * 3 + 2] = zCrest;

    glowUv[bIdx * 2] = col / segU;
    glowUv[bIdx * 2 + 1] = 0;
    glowUv[tIdx * 2] = col / segU;
    glowUv[tIdx * 2 + 1] = 1;

    glowRefX[bIdx] = u;
    glowRefX[tIdx] = u;

    if (col < cols - 1) {
      const nb = (col + 1) * 2;
      const nt = nb + 1;
      glowIdx.push(bIdx, nb, tIdx, tIdx, nb, nt);
    }
  }

  const crestGlowGeo = new T.BufferGeometry();
  crestGlowGeo.setAttribute("position", new T.BufferAttribute(glowPos, 3));
  crestGlowGeo.setAttribute("uv", new T.BufferAttribute(glowUv, 2));
  crestGlowGeo.setAttribute("aRefX", new T.BufferAttribute(glowRefX, 1));
  crestGlowGeo.setIndex(glowIdx);
  disposables.push(crestGlowGeo);

  const crestGlowMat = new T.ShaderMaterial({
    vertexShader: shaders.crestGlowVertex,
    fragmentShader: shaders.crestGlowFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  });
  disposables.push(crestGlowMat);

  const crestGlowMesh = new T.Mesh(crestGlowGeo, crestGlowMat);
  crestGlowMesh.frustumCulled = false;

  return { terrainMesh, crestGlowMesh };
}

function createHeroStars(
  aspect: number,
  mobile: boolean,
  scaleUniform: { value: number },
  disposables: Array<{ dispose(): void }>,
) {
  let seed = 8028;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts: number[] = [];
  const sizes: number[] = [];

  for (let i = 0; i < (mobile ? 151 : 195); i++) {
    const x = random() - 0.5;
    const y = random() * (mobile ? 0.79 : 0.7);
    const zNorm = random();
    if (
      mobile
        ? y < 0.12 || Math.abs(x) < (y < 0.43 ? 0.38 : 0.27)
        : Math.abs(x) < 0.156 ||
          (y > 0.55 && x < -0.15) ||
          (y > 0.56 && x > 0.32)
    ) {
      continue;
    }
    const z = 0.4 + Math.pow(zNorm, 0.8) * 4.85;
    const d0 = timing.startZ - z;
    pts.push(x * aspect * d0, (0.5 - y) * d0, z);
    sizes.push(0.09 + 0.88 * random() ** 2.45);
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  geo.setAttribute("size", new T.Float32BufferAttribute(sizes, 1));
  disposables.push(geo);

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    uniforms: { scale: scaleUniform },
    vertexShader: `
      attribute float size;
      uniform float scale;
      varying float s;
      varying float vNearFade;
      void main() {
        s = size;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float dist = -mv.z;
        vNearFade = smoothstep(0.18, 0.72, dist);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(scale * (0.45 + size) * 2.0 / max(0.8, gl_Position.w), 1.0, 28.0);
      }
    `,
    fragmentShader: `
      varying float s;
      varying float vNearFade;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        vec3 col = vec3(0.77, 1.0, 0.97) * (1.0 - smoothstep(0.043, 0.077, r)) +
          vec3(0.0, 0.21, 0.18) * exp(-r * 8.0);
        gl_FragColor = vec4(col * vNearFade, min(s * 2.0, 1.0) * vNearFade);
      }
    `,
  });
  disposables.push(mat);

  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

function createOutcomeParticles(
  aspect: number,
  mobile: boolean,
  centerY: number,
  portalR: number,
  scaleUniform: { value: number },
  emergeDepthUniform: { value: number },
  disposables: Array<{ dispose(): void }>,
) {
  let seed = 41923;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = mobile ? 104 : 168;
  const pts: number[] = [];
  const sizes: number[] = [];

  for (let i = 0; i < count; i++) {
    const t = random();
    const z = -0.4 - t * 20.0;
    const inCorridor = z > -timing.tunnelDepth;
    let x: number, y: number;
    if (inCorridor) {
      const ang = random() * Math.PI * 2;
      const rad = portalR * (0.38 + 0.48 * random());
      x = Math.cos(ang) * rad;
      y = centerY + Math.sin(ang) * rad;
    } else {
      const spreadX =
        (1.6 + (-z - timing.tunnelDepth) * 0.52) * Math.max(aspect, 0.75);
      const spreadY = 1.4 + (-z - timing.tunnelDepth) * 0.34;
      x = (random() - 0.5) * 2 * spreadX;
      y = centerY + (random() - 0.5) * 2 * spreadY;
      if (Math.abs(x) < 0.35 && Math.abs(y - centerY) < 0.28) {
        x += x < 0 ? -0.45 : 0.45;
      }
    }
    pts.push(x, y, z);
    sizes.push(0.14 + 0.75 * random() ** 2.0);
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  geo.setAttribute("size", new T.Float32BufferAttribute(sizes, 1));
  disposables.push(geo);

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    uniforms: {
      scale: scaleUniform,
      emergeDepth: emergeDepthUniform,
    },
    vertexShader: `
      attribute float size;
      uniform float scale;
      varying float s;
      varying float vFade;
      void main() {
        s = size;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float dist = -mv.z;
        vFade = smoothstep(0.4, 2.0, dist) * smoothstep(22.0, 8.5, dist);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(scale * (0.42 + size) * 2.0 / max(0.95, gl_Position.w), 1.0, 22.0);
      }
    `,
    fragmentShader: `
      uniform float emergeDepth;
      varying float s;
      varying float vFade;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        vec3 col = vec3(0.68, 1.0, 0.96) * (1.0 - smoothstep(0.04, 0.09, r)) +
          vec3(0.0, 0.26, 0.23) * exp(-r * 7.5);
        float a = min(s * 1.75, 0.95) * vFade * emergeDepth;
        gl_FragColor = vec4(col * a, a);
      }
    `,
  });
  disposables.push(mat);

  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}
