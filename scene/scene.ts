import * as T from "three";
import { createWorld } from "./geometry";
import { frame, timing } from "./motion";
import { paint } from "./software";

export function mountScene(stage: HTMLElement) {
  const host = stage.querySelector<HTMLElement>(".canvas-host")!;
  const hero = stage.querySelector<HTMLElement>(".hero")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  const camera = new T.PerspectiveCamera(
    (2 * Math.atan(0.5) * 180) / Math.PI,
    1,
    0.02,
    60,
  );
  let renderer: T.WebGLRenderer | undefined,
    world: ReturnType<typeof createWorld> | undefined;
  let cpu: CanvasRenderingContext2D | null = null;
  let failed = false,
    lost = false,
    raf = 0,
    width = 0,
    height = 0;
  let journey: { from: number; to: number; start: number } | undefined;
  const range = () =>
    Math.max(document.documentElement.scrollHeight - innerHeight, 1);
  const current = () => T.MathUtils.clamp(scrollY / range(), 0, 1);
  function fallback(reason: unknown) {
    console.warn("Agent X: using Canvas2D perspective rendering", reason);
    failed = true;
  }
  function initialize() {
    try {
      const context = canvas.getContext("webgl2", {
        alpha: false,
        powerPreference: "high-performance",
      });
      if (!context) {
        fallback("WebGL2 unavailable");
        return;
      }
      renderer = new T.WebGLRenderer({ canvas, context, alpha: false });
      renderer.debug.onShaderError = (gl, program, vs, fs) =>
        fallback([
          gl.getProgramInfoLog(program),
          gl.getShaderInfoLog(vs),
          gl.getShaderInfoLog(fs),
        ]);
    } catch (error) {
      fallback(error);
    }
  }
  function draw() {
    if (!world || reduced.matches) return;
    const f = frame(current(), world.centerY, world.mobile);
    camera.position.set(0, f.y, f.z);
    camera.rotation.set(f.pitch, 0, 0);
    world.update(f);
    stage.style.setProperty("--hero", String(f.hero));
    stage.style.setProperty("--out", String(f.out));
    hero.inert = f.hero < 0.05;
    let active = canvas;
    if (renderer && !failed && !lost) {
      try {
        renderer.render(world.scene, camera);
      } catch (error) {
        fallback(error);
      }
    }
    if (failed || lost) {
      cpu ??= document.createElement("canvas").getContext("2d");
      if (!cpu) {
        stage.dataset.mode = "static";
        hero.inert = false;
        return;
      }
      active = cpu.canvas;
      if (active.width !== width || active.height !== height) {
        active.width = width;
        active.height = height;
      }
      paint(cpu, camera, world, f);
    }
    if (host.firstChild !== active) host.replaceChildren(active);
    stage.dataset.mode = active === canvas ? "webgl" : "canvas2d";
  }
  function resize() {
    if (reduced.matches) {
      journey = undefined;
      stage.dataset.mode = "reduced";
      hero.inert = false;
      return;
    }
    if (!stage.dataset.mode || stage.dataset.mode === "reduced")
      stage.dataset.mode = "starting";
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    if (!renderer && !failed) initialize();
    if (width !== w || height !== h || !world) {
      width = w;
      height = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const ratio = Math.min(
        devicePixelRatio || 1,
        w <= h ? 1.75 : 2,
        Math.sqrt(2400000 / (w * h)),
      );
      renderer?.setDrawingBufferSize(w, h, ratio);
      world?.dispose();
      world = createWorld(camera.aspect);
      world.setPointScale(ratio, w, h);
    }
    draw();
  }
  function tick(now: number) {
    raf = 0;
    if (journey) {
      const t = T.MathUtils.clamp(
        (now - journey.start) / timing.exploreMs,
        0,
        1,
      );
      scrollTo(
        0,
        range() *
          T.MathUtils.lerp(journey.from, journey.to, t * t * (3 - 2 * t)),
      );
      if (t === 1) journey = undefined;
    }
    draw();
    if (journey) wake();
  }
  function wake() {
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function cancel() {
    journey = undefined;
  }
  function go(to: number) {
    if (reduced.matches || stage.dataset.mode === "static") {
      scrollTo(0, to * range());
      return;
    }
    journey = { from: current(), to, start: performance.now() };
    wake();
  }
  function onLoss(e: Event) {
    e.preventDefault();
    lost = true;
    console.warn("Agent X: WebGL context lost");
    wake();
  }
  function restore() {
    lost = false;
    width = 0;
    resize();
  }
  canvas.addEventListener("webglcontextlost", onLoss);
  canvas.addEventListener("webglcontextrestored", restore);
  reduced.addEventListener("change", resize);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  const listeners = {
    scroll: wake,
    wheel: cancel,
    touchstart: cancel,
    keydown: cancel,
    pageshow: resize,
    resize,
  };
  for (const [name, fn] of Object.entries(listeners))
    window.addEventListener(name, fn, { passive: true });
  resize();
  return {
    go,
    dispose() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      reduced.removeEventListener("change", resize);
      canvas.removeEventListener("webglcontextlost", onLoss);
      canvas.removeEventListener("webglcontextrestored", restore);
      for (const [name, fn] of Object.entries(listeners))
        window.removeEventListener(name, fn);
      world?.dispose();
      renderer?.dispose();
      host.replaceChildren();
    },
  };
}
