import * as T from "three";
import { arm, letters } from "./mark";
import { route } from "./motion";

// Physical distances along the final flight, relative to the stage 04 baseline.
export function createFinale(scene: T.Scene, aspect: number, base: number) {
  const root = new T.Group();
  root.position.y = base;
  scene.add(root);
  const mobile = aspect <= 1;
  const scale = Math.min(4.15, aspect * 6.4) / 132;
  const center = mobile ? 1.37 : 1.46;
  const logoZ = route.finalZ - 10;
  const resources: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(o: T) => {
    resources.push(o);
    return o;
  };
  const plane = keep(new T.PlaneGeometry());
  function sheet(
    w: number,
    h: number,
    y: number,
    z: number,
    material: T.Material,
  ) {
    const m = new T.Mesh(plane, keep(material));
    m.position.set(0, y, z);
    m.scale.set(w, h, 1);
    root.add(m);
    return m;
  }
  const vertexShader = `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  // Distant light well, fine radial rays and a dark lower basin.
  sheet(
    120,
    80,
    center,
    -118,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: `
 varying vec2 v;
 void main(){
 vec2 p=(v-.5)*vec2(120.,80.);float r=length(p);float a=atan(p.y,p.x);
 float ray=pow(.5+.5*sin(73.*a+sin(a*121.)*2.),6.);
 float fog=exp(-r*.34)*(.88+ray*.12)+.07*exp(-abs(r-6.)*.42);
 vec3 col=vec3(.001,.016,.019)+vec3(.003,.75,.66)*fog*smoothstep(-6.,-.6,p.y);
 gl_FragColor=vec4(col,1.);}`,
    }),
  );
  const rings: { z: number; r: number }[] = [];
  // Disjoint planes at different depths. The camera passes through their centers.
  for (let i = 0; i < 13; i++) {
    const z = -86 - i * 1.55,
      r = i < 7 ? 3.9 - 0.16 * i : 3.02 + 0.2 * (i - 7);
    rings.push({ r, z });
    sheet(
      r * 2.6,
      r * 2.6,
      center,
      z,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader,
        uniforms: { index: { value: i } },
        fragmentShader: `varying vec2 v;uniform float index;
 void main(){
 vec2 p=(v-.5)*2.6;float d=length(p)-1.;float a=atan(p.y,p.x);
 float aa=max(.0009,fwidth(d));float rim=1.-smoothstep(.0,aa*1.3,abs(d));
 float shine=pow(.5+.5*cos(3.*a+index*.61),7.);
 float tick=step(.955,cos(a*144.))*(1.-smoothstep(.002,.009,abs(d-.019)));
 float b=(rim+.18*tick+.105*exp(-abs(d)*55.))*(.29+.68*shine);
 b*=smoothstep(-.64,.14,p.y);
 gl_FragColor=vec4(vec3(.12,.97,.85)*b,1.);}`,
      }),
    );
  }
  const mark = new T.Group();
  mark.position.set(0, center, logoZ);
  mark.scale.setScalar(scale);
  root.add(mark);
  // Extruded arms separated at the wordmark, with polished bevels.
  const shape = new T.Shape();
  shape.moveTo(-60, 48);
  shape.lineTo(-32, 48);
  shape.quadraticCurveTo(-26, 48, -22, 43);
  shape.lineTo(5, 10);
  shape.lineTo(-29, 10);
  shape.closePath();
  const geometry = keep(
    new T.ExtrudeGeometry(shape, {
      depth: 6,
      bevelSegments: 4,
      bevelThickness: 1.1,
      bevelSize: 0.8,
    }),
  );
  const glass = keep(
    new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: `
 varying vec3 pt; varying vec3 n;
 void main(){pt=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 pt;varying vec3 n;
 void main(){
 float t=(pt.y-10.)/38.;
 float edge=1.-abs(normalize(n).z);
 float line=abs(pt.x+.8125*pt.y+21.);
 float light=.045+.59*t*t+.5*exp(-line*.25)+.42*exp(-abs(line-32.)*.22);
 vec3 col=vec3(.01,.92,.83)*light+vec3(.6,1.,.95)*pow(max(t,0.),10.);
 col+=vec3(.63,1.,.95)*smoothstep(.02,.45,edge);
 gl_FragColor=vec4(col,1.);}`,
    }),
  );
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      const blade = new T.Mesh(geometry, glass);
      blade.scale.set(x, y, 1);
      mark.add(blade);
    }
  const artwork = document.createElement("canvas");
  artwork.width = 1320;
  artwork.height = 1000;
  const pen = artwork.getContext("2d")!;
  pen.scale(10, 10);
  function lettering() {
    const shade = pen.createLinearGradient(0, 0, 132, 0);
    shade.addColorStop(0, "#00121000");
    shade.addColorStop(0.26, "#001210");
    shade.addColorStop(0.74, "#001210");
    shade.addColorStop(1, "#00121000");
    pen.fillStyle = shade;
    pen.fillRect(0, 40, 132, 20);
    pen.strokeStyle = "white";
    pen.lineWidth = 2.65;
    pen.lineJoin = "round";
    pen.stroke(new Path2D(letters));
  }
  lettering();
  const texture = keep(new T.CanvasTexture(artwork));
  texture.colorSpace = T.SRGBColorSpace;
  const name = new T.Mesh(
    plane,
    keep(
      new T.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  name.position.z = 8;
  name.scale.set(132, 100, 1);
  mark.add(name);
  // Matching artwork for the projected software path.
  const flat = document.createElement("canvas");
  flat.width = 1320;
  flat.height = 1000;
  const brush = flat.getContext("2d")!;
  brush.scale(10, 10);
  const tint = brush.createLinearGradient(0, 0, 0, 100);
  ["#cafffa", "#00bcac", "#001816", "#00bcac", "#cafffa"].forEach((c, i) =>
    tint.addColorStop(i / 4, c),
  );
  brush.fillStyle = tint;
  brush.strokeStyle = "#9effef";
  for (let j = 0; j < 2; j++) {
    brush.fill(new Path2D(arm));
    brush.stroke(new Path2D(arm));
    brush.translate(132, 0);
    brush.scale(-1, 1);
  }
  brush.drawImage(artwork, 0, 0, 132, 100);
  // Two sliding doors hide the chamber until the report has been delivered.
  const gates = [-1, 1].map(() =>
    sheet(100, 90, 0, -85, new T.MeshBasicMaterial({ color: 0x000405 })),
  );
  const seams = [-1, 1].map(() =>
    sheet(0.024, 90, 0, -84.99, new T.MeshBasicMaterial({ color: 0x62ffe8 })),
  );
  let gap = 0;
  function update(p: number, flight: number) {
    root.visible = p > route.departure;
    gap = T.MathUtils.smootherstep(p, 3.86, 4.21) * 18;
    gates.forEach((m, i) => {
      m.position.x = (i ? 1 : -1) * (50 + gap);
      seams[i].position.x = (i ? 1 : -1) * gap;
      seams[i].visible = gap > 0.002;
    });
    mark.rotation.y = -0.5 * (1 - flight);
  }
  function paint(ctx: CanvasRenderingContext2D, camera: T.PerspectiveCamera) {
    if (!root.visible) return;
    const { width: w, height: h } = ctx.canvas;
    const project = (x: number, y: number, z: number) => {
      const a = new T.Vector3(x, base + y, z).project(camera);
      return [((1 + a.x) * w) / 2, ((1 - a.y) * h) / 2];
    };
    ctx.save();
    if (camera.position.z > -85) {
      const [l] = project(-gap, 0, -85),
        [r] = project(gap, 0, -85);
      ctx.beginPath();
      ctx.rect(l, 0, r - l, h);
      ctx.clip();
    }
    const [x, y] = project(0, center, logoZ);
    const unit = h / (camera.position.z - logoZ);
    const g = ctx.createRadialGradient(x, y, 0, x, y, unit * 4);
    g.addColorStop(0, "#007367");
    g.addColorStop(1, "#00040500");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (const { r, z } of rings) {
      if (z >= camera.position.z - 0.3) continue;
      const [cx, cy] = project(0, center, z);
      ctx.strokeStyle = "#47ffdf55";
      ctx.beginPath();
      ctx.arc(cx, cy, (r * h) / (camera.position.z - z), 0, Math.PI * 2);
      ctx.stroke();
    }
    const s = unit * scale;
    ctx.drawImage(flat, x - 66 * s, y - 50 * s, 132 * s, 100 * s);
    ctx.restore();
  }
  return {
    update,
    paint,
    dispose() {
      scene.remove(root);
      resources.forEach((r) => r.dispose());
    },
  };
}
