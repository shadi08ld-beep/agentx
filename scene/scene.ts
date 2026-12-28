import * as T from "three";
import { createWorld } from "./geometry";
import { frame, timing } from "./motion";

export function mountScene(stage: HTMLElement) {
  const canvas = stage.querySelector("canvas")!;
  let renderer: T.WebGLRenderer | undefined;
  let failed = false;
  function fallback(error: unknown) {
    console.warn("Agent X using CSS rendering", error);
    failed = true;
    delete stage.dataset.webgl;
  }
  try {
    if (canvas.getContext("webgl2")) {
      renderer = new T.WebGLRenderer({
        canvas,
        alpha: false,
        powerPreference: "low-power",
      });
      renderer.debug.onShaderError = (_, program) =>
        fallback(_.getProgramInfoLog(program));
    }
  } catch (error) {
    fallback(error);
  }
  const camera = new T.PerspectiveCamera(
    (2 * Math.atan(0.5) * 180) / Math.PI,
    1,
    0.001,
    20,
  );
  const hero = stage.querySelector<HTMLElement>(".hero")!;
  let world: ReturnType<typeof createWorld>;
  let progress = 0,
    raf = 0,
    last = 0;
  let journey: { from: number; to: number; start: number } | undefined;
  const range = () =>
    Math.max(document.documentElement.scrollHeight - innerHeight, 1);
  const current = () => T.MathUtils.clamp(scrollY / range(), 0, 1);
  function draw() {
    if (!world) return;
    const f = frame(progress, world.center);
    camera.position.set(0, f.y, f.z);
    world.update(f);
    stage.style.setProperty("--hero", String(f.hero));
    stage.style.setProperty("--out", String(f.out));
    hero.inert = f.hero < 0.05;
    stage.style.setProperty("--approach", String(Math.min(1, progress / 0.55)));
    stage.style.setProperty("--mist", String(f.light));
    if (!renderer || failed || renderer.getContext().isContextLost()) return;
    try {
      renderer.render(world.scene, camera);
      if (!failed) stage.dataset.webgl = "ready";
    } catch (error) {
      fallback(error);
    }
  }
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (w * h)));
    renderer?.setPixelRatio(ratio);
    renderer?.setSize(w, h, false);
    world?.dispose();
    world = createWorld(camera.aspect);
    for (const item of world.scene.children)
      if (item instanceof T.Points)
        item.material.uniforms.scale.value = ratio * Math.min(w, h) * 0.017;
    progress = current();
    draw();
  }
  function tick(now: number) {
    raf = 0;
    if (journey) {
      const t = Math.min(1, (now - journey.start) / timing.exploreMs);
      scrollTo(
        0,
        range() *
          T.MathUtils.lerp(journey.from, journey.to, t * t * (3 - 2 * t)),
      );
      if (t === 1) journey = undefined;
    }
    const target = current();
    progress = T.MathUtils.lerp(
      progress,
      target,
      1 - Math.exp(-Math.min(now - last, 50) / timing.smoothingMs),
    );
    last = now;
    if (Math.abs(target - progress) < 0.0001) progress = target;
    draw();
    if (journey || target !== progress) wake();
  }
  function wake() {
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function cancel() {
    journey = undefined;
  }
  function go(to: number) {
    journey = { from: current(), to, start: performance.now() };
    wake();
  }
  function lost() {
    delete stage.dataset.webgl;
  }
  canvas.addEventListener("webglcontextlost", lost);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  canvas.addEventListener("webglcontextrestored", wake);
  resize();
  const listeners = {
    resize,
    scroll: wake,
    wheel: cancel,
    touchstart: cancel,
    keydown: cancel,
  };
  for (const [name, fn] of Object.entries(listeners))
    window.addEventListener(name, fn, { passive: true });
  return {
    go,
    dispose() {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextrestored", wake);
      for (const [name, fn] of Object.entries(listeners))
        window.removeEventListener(name, fn);
      world?.dispose();
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      delete stage.dataset.webgl;
      renderer?.dispose();
    },
  };
}
