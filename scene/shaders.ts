export const vertex = `
varying vec2 v;
uniform float uvScale;
void main() {
  v = (vec2(uv.x, 1.0 - uv.y) - 0.5) * uvScale + 0.5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const common = `
varying vec2 v;
uniform float skyTop, aspect, radius, crown, mobile, veil, horizonHaze, rim;
const vec3 night = vec3(0.001, 0.016, 0.018);
const vec3 aqua = vec3(0.0, 1.0, 0.88);
float sq(float a) { return a * a; }
float bell(float a) { return exp(-a * a); }
float grain() {
  return (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005838)))) - 0.5) / 255.0;
}
vec2 arch() {
  return vec2((v.x - 0.5) * aspect, v.y - crown - radius) / radius;
}
float distanceToArch(vec2 p) {
  return length(vec2(p.x, min(0.0, p.y))) - 1.0;
}
`;

// Portal facade wall at z = 0 with a real open doorway aperture.
// At p = 0 (veil = 1), reproduces the approved glowing teal doorway pixel-for-pixel.
// As camera advances (veil -> 0), the interior veil parts radially from center
// outward, revealing the high-contrast 3D arched corridor and glowing horizon beyond.
export const entrance = `
void main() {
  vec2 p = arch();
  float d = distanceToArch(p);
  float floorV = mix(0.84, 0.90, mobile);
  float h = (v.y - crown) / (floorV - crown);
  float edge = exp(-abs(d) * 14.0);
  float floorLight = pow(clamp(h, 0.0, 1.0), 4.0);
  float intensity = 0.70 + 0.23 * sq(1.0 - abs(d)) + 0.21 * bell(h / 0.18) + 0.25 * smoothstep(0.39, 0.86, h);
  vec3 door = aqua * intensity + vec3(0.0, 0.005, 0.017);
  door = mix(door, vec3(0.77, 1.0, 0.97), floorLight);
  door = mix(door, vec3(0.67, 1.0, 0.95), edge);
  door += 0.31 * bell(d / 0.011);

  vec3 wall = night + aqua * (0.103 * exp(-max(d, 0.0) * 1.8) + 0.21 * floorLight * exp(-max(d, 0.0) * 2.0) + 0.39 * edge);
  wall += vec3(0.7, 1.0, 1.0) * bell(d / 0.009);

  float inside = 1.0 - smoothstep(-0.003, 0.003, d);
  // Organic arch-centered radial iris parting from doorway heart outward,
  // preserving the exact solid luminous portal at veil = 1 and crisp frame rim as it opens.
  float midV = 0.5 * (crown + floorV);
  float halfH = max(0.05, 0.5 * (floorV - crown));
  vec2 q = vec2(p.x, (v.y - midV) / halfH);
  float radialDist = mix(length(q), clamp(1.0 + d, 0.0, 1.0), 0.28);
  float open = 1.0 - veil;
  float openRadius = open * 1.48;
  float curtain = smoothstep(openRadius - 0.45, openRadius + 0.25, radialDist) * smoothstep(0.0, 0.28, veil);
  float rimKeep = exp(-abs(d) * 26.0) * smoothstep(0.0, 0.18, veil);
  float innerAlpha = clamp(mix(veil, max(curtain, rimKeep), smoothstep(0.02, 0.32, open)), 0.0, 1.0);

  vec3 col = mix(wall, door, inside);
  float alpha = mix(1.0, innerAlpha, inside);
  gl_FragColor = vec4(col + grain(), alpha);
}
`;

// Luminous front rim & soft halo for each of the 3 staggered 3D concentric arches.
export const ring = `
float ridgeBase(float u) {
  float x = clamp(u, -0.25, 1.25);
  if (mobile > 0.5) {
    return 0.903 - 0.107 * smoothstep(0.49, 1.07, x)
      - 0.006 * bell((x - 0.19) / 0.11) + 0.004 * bell((x - 0.42) / 0.13);
  }
  float slope = smoothstep(0.42, 1.22, x);
  return 0.849 - 0.347 * slope
    - 0.012 * bell((x - 0.28) / 0.09) + 0.007 * bell((x - 0.47) / 0.1);
}
void main() {
  vec2 p = arch();
  float d = distanceToArch(p);
  float w = max(0.005, fwidth(d) * 0.8);
  float power = 0.055 + 0.98 * bell((p.y + 1.0) / 0.30) + 0.76 * smoothstep(-0.2, 0.7, p.y);
  power *= 1.18 - 0.24 * rim;
  float base = ridgeBase(v.x);
  float groundMask = 1.0 - smoothstep(base - 0.016, base + 0.005, v.y);
  power *= groundMask;
  float line = bell(d / w) * (1.19 - 0.045 * rim);
  vec3 col = aqua * power * (line + 0.16 * exp(-abs(d) * 18.0));
  col += vec3(0.38, 0.3, 0.32) * line * power * bell(p.x / 0.5);
  gl_FragColor = vec4(col, 1.0);
}
`;

// High-contrast 3D extruded architectural inner soffit for each staggered arch monolith.
// Reveals solid brushed dark-teal ceiling & jamb thickness with double luminous edges
// (leading front chamfer + trailing rear chamfer + recessed flute) as each arch sweeps past.
export const archSoffitVertex = `
varying float vDepth;
varying float vHeight;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
void main() {
  vDepth = uv.x;
  vHeight = uv.y;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const archSoffitFragment = `
uniform float rim;
uniform float archReveal;
varying float vDepth;
varying float vHeight;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
const vec3 aqua = vec3(0.0, 1.0, 0.88);
void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float ndotv = clamp(abs(dot(viewDir, normalize(vWorldNormal))), 0.0, 1.0);
  float fresnel = pow(max(0.0, 1.0 - ndotv), 1.8);

  // Crisp front and rear glowing chamfers + subtle center recessed architectural rib
  float frontEdge = exp(-vDepth * 18.0);
  float backEdge = exp(-(1.0 - vDepth) * 14.0);
  float centerGroove = exp(-pow((vDepth - 0.5) / 0.06, 2.0));
  float crownLight = exp(-pow((vHeight - 0.88) / 0.34, 2.0)) * 0.55 + 0.45;
  float tier = 1.12 - 0.18 * rim;

  // Solid dark teal-slate monolith interior illuminated by doorway glow behind it
  float portalBounce = exp(-max(vWorldPos.z, 0.0) * 0.42);
  vec3 body = vec3(0.004, 0.045, 0.048) + aqua * (0.08 + 0.14 * portalBounce + 0.22 * fresnel) * crownLight * tier;
  body += vec3(0.52, 1.0, 0.95) * (frontEdge * 0.78 + backEdge * 0.58 + centerGroove * 0.22) * crownLight * tier;

  float camDist = cameraPosition.z - vWorldPos.z;
  float nearFade = smoothstep(-0.06, 0.18, camDist);
  float baseFade = smoothstep(0.0, 0.09, vHeight);
  float alpha = archReveal * mix(0.86, 0.96, max(frontEdge, backEdge)) * nearFade * baseFade;
  gl_FragColor = vec4(body, clamp(alpha, 0.0, 0.96));
}
`;

// High-contrast 3D arched portal corridor (z = 0 to z = -4.8).
// Deep obsidian-emerald vault walls with crisp luminous rib bands, longitudinal
// architectural light seams, and calibrated entrance/exit rims (never blown out!).
export const tunnelVertex = `
varying float vZ;
varying float vArc;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
uniform float tunnelDepth;
void main() {
  vZ = clamp(-position.z / tunnelDepth, 0.0, 1.0);
  vArc = uv.x;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const tunnelFragment = `
varying float vZ;
varying float vArc;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
const vec3 aqua = vec3(0.0, 1.0, 0.88);
float grain() {
  return (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005838)))) - 0.5) / 255.0;
}
void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float ndotv = clamp(abs(dot(viewDir, normalize(vWorldNormal))), 0.0, 1.0);
  float fresnel = pow(max(0.0, 1.0 - ndotv), 2.2);

  // Calibrated dark architectural vault so every rib and depth line reads vividly
  vec3 darkVault = vec3(0.003, 0.036, 0.04);
  vec3 midVault = vec3(0.006, 0.13, 0.13);

  // Longitudinal perspective structural lines converging straight toward the exit
  float panelLine = pow(max(0.0, 0.5 + 0.5 * cos(vArc * 37.699)), 24.0);
  float crownHighlight = exp(-pow((vArc - 0.5) / 0.18, 2.0));

  // Periodic recessed light wash aligned with the 8 physical 3D ribs
  float bayWash = pow(max(0.0, 0.5 + 0.5 * cos(vZ * 50.265)), 8.0);

  // Tight luminous entrance rim (z = 0) & exit aperture rim (z = -4.8)
  float entranceRim = exp(-vZ * 18.0);
  float exitRim = exp(-(1.0 - vZ) * 14.0);
  float exitGlow = exp(-(1.0 - vZ) * 3.8);

  vec3 col = mix(darkVault, midVault, 0.25 + 0.4 * crownHighlight + 0.35 * fresnel);
  col += aqua * (0.24 * bayWash * (0.4 + 0.6 * fresnel) + 0.16 * panelLine * (0.35 + 0.65 * exitGlow));
  col += aqua * (0.38 * exitGlow * (0.45 + 0.55 * fresnel));
  col += vec3(0.68, 1.0, 0.96) * (0.65 * entranceRim + 0.92 * exitRim);

  gl_FragColor = vec4(col + grain(), 1.0);
}
`;

// Mirror-dark reflective corridor floor with crisp perspective slats & central glow reflection.
export const tunnelFloorVertex = `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const tunnelFloorFragment = `
varying vec2 vUv;
varying vec3 vWorldPos;
const vec3 aqua = vec3(0.0, 1.0, 0.88);
float grain() {
  return (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005838)))) - 0.5) / 255.0;
}
void main() {
  float z = vUv.y; // 0 at entrance, 1 at exit
  float x = abs(vUv.x - 0.5) * 2.0; // 0 at centerline, 1 at jambs
  float centerReflection = exp(-x * x * 3.5);
  float jambTrack = exp(-max(0.0, 1.0 - x) * 18.0);
  float slats = pow(max(0.0, 0.5 + 0.5 * cos(z * 50.265)), 22.0);
  float entranceBright = exp(-z * 12.0);
  float exitBright = exp(-(1.0 - z) * 5.0);

  vec3 col = vec3(0.003, 0.032, 0.036);
  col += aqua * (0.24 * centerReflection * (0.35 + 0.65 * exitBright) + 0.34 * slats * (0.4 + 0.6 * centerReflection) + 0.52 * jambTrack);
  col += vec3(0.75, 1.0, 0.97) * (0.62 * entranceBright + 0.82 * exitBright) * (0.4 + 0.6 * centerReflection);
  gl_FragColor = vec4(col + grain(), 1.0);
}
`;

// 8 sculptural 3D recessed architectural arch ribs inside the corridor.
export const tunnelRibVertex = `
varying float vEdge;
varying float vHeight;
varying vec3 vWorldPos;
void main() {
  vEdge = uv.x;
  vHeight = uv.y;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const tunnelRibFragment = `
uniform float ribT;
varying float vEdge;
varying float vHeight;
varying vec3 vWorldPos;
const vec3 aqua = vec3(0.0, 1.0, 0.88);
void main() {
  // Crisp neon leading & trailing edges framing a dark obsidian structural rib
  float frontLip = exp(-vEdge * 14.0);
  float backLip = exp(-(1.0 - vEdge) * 14.0);
  float edgeGlow = max(frontLip, backLip * 0.75);
  float intensity = 0.55 + 0.45 * ribT;

  vec3 col = vec3(0.002, 0.025, 0.028);
  col += aqua * (0.14 + 0.72 * edgeGlow) * intensity;
  col += vec3(0.78, 1.0, 0.98) * pow(max(0.0, edgeGlow), 3.0) * 0.85 * intensity;
  gl_FragColor = vec4(col, 1.0);
}
`;

// True 3D sculpted foreground terrain mesh.
// Matches approved Hero ridge lighting at p = 0 (archReveal = 0), then reveals
// real 3D ground contours & illuminated portal forecourt as camera glides over it.
export const terrainVertex = `
attribute vec3 aRef;
varying vec3 vRef;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
void main() {
  vRef = aRef;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const terrainFragment = `
uniform float mobile;
uniform float archReveal;
varying vec3 vRef;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
const vec3 night = vec3(0.001, 0.016, 0.018);
const vec3 aqua = vec3(0.0, 1.0, 0.88);
float bell(float a) { return exp(-a * a); }
float grain() {
  return (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005838)))) - 0.5) / 255.0;
}
void main() {
  float x = vRef.x;
  float b = max(0.0, vRef.y);
  float backSlope = vRef.z;

  float glow = bell((x - 0.455) / 0.232) + 0.33 * bell((x - 0.836) / 0.106);
  float ridge = (0.87 * glow + 0.034) * exp(-b * 25.0);
  float sweep = b - 0.113 + 0.011 * smoothstep(0.36, 0.78, x);
  float band = exp(-abs(sweep) * 15.0) * (1.0 - smoothstep(-0.01, 0.008, sweep)) * bell((x - 0.625) / 0.13);
  float shade = 1.0 - 0.74 * (1.0 - mobile) * bell((x - 0.76) / 0.088) * smoothstep(0.0, 0.065, b);

  vec3 frontCol = night + aqua * (ridge + 0.41 * band + 0.08 * bell(b / 0.14)) * shade;
  frontCol += vec3(0.55, 0.31, 0.37) * bell((x - 0.46) / 0.15) * exp(-b * 92.0);

  // Subtle 3D world-space topographic light contours that awaken during camera motion
  // so foreground terrain parallax & overflight read unmistakably in 3D.
  float worldContour = pow(max(0.0, 0.5 + 0.5 * sin(vWorldPos.z * 9.5 + vWorldPos.x * 1.4)), 14.0);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float graze = pow(max(0.0, 1.0 - clamp(dot(viewDir, normalize(vWorldNormal)), 0.0, 1.0)), 2.5);
  float centerProximity = exp(-vWorldPos.x * vWorldPos.x * 0.22);
  frontCol += aqua * (0.09 * worldContour * (0.35 + 0.65 * centerProximity) + 0.1 * graze * glow) * archReveal;

  // Back slope (forecourt between ridge saddle and glowing doorway at z = 0):
  float portalDist = length(vec2(vWorldPos.x * 0.65, max(vWorldPos.z, 0.0)));
  float forecourtPath = exp(-vWorldPos.x * vWorldPos.x * 0.9) * exp(-max(vWorldPos.z, 0.0) * 0.55);
  float forecourtRibs = pow(max(0.0, 0.5 + 0.5 * cos(vWorldPos.z * 12.0)), 18.0);
  vec3 backCol = vec3(0.003, 0.034, 0.038);
  backCol += aqua * (0.34 * forecourtPath + 0.16 * forecourtRibs * forecourtPath + 0.2 * exp(-portalDist * 0.9));
  backCol += vec3(0.62, 1.0, 0.96) * exp(-portalDist * 1.6) * 0.55;

  vec3 col = mix(frontCol, backCol, smoothstep(0.02, 0.22, backSlope));
  gl_FragColor = vec4(col + grain(), 1.0);
}
`;

// Volumetric air-haze skirt hugging the 3D terrain crest curve.
export const crestGlowVertex = `
attribute float aRefX;
varying float vRefX;
varying float vHeight;
varying vec3 vWorldPos;
void main() {
  vRefX = aRefX;
  vHeight = uv.y;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const crestGlowFragment = `
varying float vRefX;
varying float vHeight;
varying vec3 vWorldPos;
const vec3 aqua = vec3(0.0, 1.0, 0.88);
float bell(float a) { return exp(-a * a); }
void main() {
  float glow = bell((vRefX - 0.455) / 0.232) + 0.33 * bell((vRefX - 0.836) / 0.106);
  float dist = cameraPosition.z - vWorldPos.z;
  float nearFade = smoothstep(0.35, 1.75, dist);
  float air = (0.25 * glow + 0.04) * exp(-vHeight * 5.2) * (1.0 - smoothstep(0.75, 1.0, vHeight)) * nearFade;
  gl_FragColor = vec4(aqua * air, 1.0);
}
`;

// Approved Outcome horizon backdrop at z = -24.0.
// Always renders the real luminous horizon so it is visible right through the
// open doorway and 3D corridor, expanding with genuine perspective as you emerge.
export const hillVertex = `
varying vec2 v;
uniform float uvScale,mobile,bend;
void main(){
 v=(vec2(uv.x,1.-uv.y)-.5)*uvScale+.5;
 vec4 wp=modelMatrix*vec4(position,1.);
 float x=(v.x-.5)*2.;
 float y=(v.y-mix(.487,.604,mobile))*mix(1.16,2.17,mobile);
 float slope=max(0.,y-.41*x*x);
 float rise=bend*7.*(1.-exp(-slope*5.));
 wp.xy-=vec2(wp.x,wp.y-modelMatrix[3].y)*rise/12.;
 wp.z+=rise;
 gl_Position=projectionMatrix*viewMatrix*wp;
}
`;
export const horizon = `
uniform float bend;
void main() {
  vec3 mist = vec3(0.13, 0.91, 0.83) + vec3(0.45, 0.09, 0.17) * smoothstep(0.18, 0.82, length(v - 0.5));
  float x = (v.x - 0.5) * 2.0;
  float y = (v.y - mix(0.487, 0.604, mobile)) * mix(1.16, 2.17, mobile);
  float d = y - 0.41 * x * x;
  if(bend>.98 && d<-.055)discard;
  float spread = bell(x / 0.60);
  float cap = exp(-pow(abs(x) / 0.52, 4.0));
  float falloff = exp(-abs(d) * 4.95);
  float haze = exp(-abs(d) * 10.0) * 0.24 + 0.65 * exp(-abs(d) * 47.0);
  vec3 col = night + aqua * (haze * cap + 0.052 * bell(y / 0.39) * bell(x / 0.78));
  col += aqua * mix(0.065, 0.16, mobile) * bell(x / 0.55) * exp(-abs(v.y - skyTop) * 36.0);
  float rings = 0.0;
  if (y > 0.0 && y < 0.55 && abs(x) < 0.94) {
    for (int i = 0; i < 14; i++) {
      float t = float(i) / mix(13.0, 10.0, mobile);
      if (t > 1.0) break;
      float r = 0.31 + 0.60 * pow(t, 1.45);
      float cy = 0.058 + 0.227 * pow(t, 1.38);
      float ry = 0.09 + 0.133 * t * t;
      float dist = (length(vec2(x / r, (y - cy) / ry)) - 1.0) * ry;
      rings += mix(0.022, 0.048, mobile) * bell(dist / 0.0018) +
        mix(0.018, 0.005, mobile) * exp(-abs(dist) * 50.0) * (1.0 - smoothstep(-0.001, 0.001, dist));
    }
  }
  vec3 pool = night + aqua * (1.06 * spread * falloff + 0.052 * bell(x / 0.81) * bell(y / 0.37));
  pool += vec3(0.91, 0.16, 0.23) * cap * exp(-abs(d) * 24.0);
  float silhouette = smoothstep(-0.002, 0.002, d);
  col = mix(col, pool, silhouette * cap);
  col += aqua * (rings + 0.68 * exp(-abs(y) * 4.0) * bell(x / 0.74)) * (1.0 - cap) * smoothstep(0.04, 0.17, y) * (1.0 - smoothstep(0.37, 0.55, y));
  col += aqua * rings * cap * silhouette;
  col += vec3(0.93, 1.0, 1.0) * bell(d / 0.00165) * cap;

  col*=mix(1.,smoothstep(-.055,-.005,d),bend);
  col+=bend*aqua*.19*bell(sin(95.*sqrt(abs(d)+.001))/.12)*smoothstep(0.,.08,d);
  col = mix(col, mist, horizonHaze);
  gl_FragColor = vec4(col + grain(), 1.0);
}
`;

// Volumetric teal mist strata floating at staggered 3D depths beyond the tunnel exit.
export const mistStratumVertex = `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const mistStratumFragment = `
uniform float emergeDepth;
uniform float density, flash;
varying vec2 vUv;
varying vec3 vWorldPos;
const vec3 aqua = vec3(0.0, 1.0, 0.88);
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float glow = exp(-p.x * p.x * 1.8 - p.y * p.y * 4.2);
  float dist = cameraPosition.z - vWorldPos.z;
  float camFade = smoothstep(0.4, 3.2, dist) * (1.0 - smoothstep(5.5, 18.0, dist));
  vec3 col = mix(aqua, vec3(0.55, 1.0, 0.96), 0.25) * glow * density * (0.29 + 0.46 * flash) * camFade * emergeDepth;
  gl_FragColor = vec4(col, 1.0);
}
`;
