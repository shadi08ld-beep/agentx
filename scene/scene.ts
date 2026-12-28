import { createFinale } from "./finale";
import * as T from "three";
import { createWorld } from "./geometry";
import { createProcess } from "./process";
import { frame, timing, route, processFrame, reveal } from "./motion";
import { paint } from "./software";

export function mountScene(stage: HTMLElement) {
  const host = stage.querySelector<HTMLElement>(".canvas-host")!;
  const hero = stage.querySelector<HTMLElement>(".hero")!;
  const steps = Array.from(stage.querySelectorAll<HTMLElement>(".step"));
  const closing = stage.querySelector<HTMLElement>(".finale")!;
  let finale: ReturnType<typeof createFinale> | undefined;
  const hint = stage.querySelector<HTMLElement>(".next")!;
  let processScene: ReturnType<typeof createProcess> | undefined;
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
    const p = current() * route.length;
    const f = frame(p, world.centerY, world.mobile);
    const trip = processFrame(p, world.centerY, world.mobile);
    if (p > 1) {
      f.z = trip.z;
      f.y = trip.y;
      f.pitch = trip.pitch;
      f.out = trip.out;
    }
    hint.inert = f.out < 0.9;
    steps.forEach((el, i) => {
      const value = reveal(p, i);
      el.style.setProperty("--show", String(value));
      el.inert = value < 0.05;
    });
    if (p > route.departure)
      finale ??= createFinale(world.scene, camera.aspect, world.centerY);
    finale?.update(p, trip.flight);
    closing.style.setProperty(
      "--arrival",
      String(T.MathUtils.smootherstep(p, 4.35, 4.62)),
    );
    camera.position.set(trip.x, f.y, f.z);
    camera.rotation.set(f.pitch, trip.yaw, 0);
    world.climb(trip.bend);
    world.update(f);
    if (p > route.crestStart)
      processScene ??= createProcess(world.scene, camera.aspect);
    processScene?.update(p, f.z, world.centerY, canvas.height);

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
      finale?.paint(cpu, camera);
      if (f.z < -19) processScene?.paint(cpu, camera);
    }
    if (host.firstChild !== active) host.replaceChildren(active);
    stage.dataset.mode = active === canvas ? "webgl" : "canvas2d";
  }
  function resize() {
    if (reduced.matches) {
      hint.inert = false;
      steps.forEach((el) => (el.inert = false));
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
      finale?.dispose();
      finale = undefined;
      processScene?.dispose();
      processScene = undefined;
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
      scrollTo(
        0,
        to === route.length
          ? closing.offsetTop
          : to === 0
            ? 0
            : to === 1
              ? hero.offsetHeight
              : steps[0].offsetTop,
      );
      return;
    }
    journey = {
      from: current(),
      to: to / route.length,
      start: performance.now(),
    };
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
      finale?.dispose();
      finale = undefined;
      processScene?.dispose();
      processScene = undefined;
      world?.dispose();
      renderer?.dispose();
      host.replaceChildren();
    },
  };
}
