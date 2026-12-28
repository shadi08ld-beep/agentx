import * as T from "three";
import { createWorld } from "./geometry";
import { frame, timing } from "./motion";

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function mountScene(stage: HTMLElement) {
  const host = stage.querySelector<HTMLElement>(".canvas-host")!;
  const isSoftwareGl = detectSoftwareGl();

  // Create a fresh canvas per mount so React StrictMode double-mount never
  // collides with a disposed WebGL context.
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  host.replaceChildren(canvas);

  let renderer: T.WebGLRenderer | undefined;
  try {
    renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
    });
    renderer.debug.onShaderError = (gl, program) => {
      console.error("Agent X WebGL shader error:", gl.getProgramInfoLog(program));
    };
  } catch (error) {
    console.error("Agent X WebGL initialization failed:", error);
  }

  const camera = new T.PerspectiveCamera(
    (2 * Math.atan(0.5) * 180) / Math.PI,
    1,
    0.02,
    60,
  );
  const hero = stage.querySelector<HTMLElement>(".hero")!;
  let world: ReturnType<typeof createWorld> | undefined;
  let progress = 0;
  let raf = 0;
  let syncTimer = 0;
  let last = 0;
  let renderBusy = false;
  let renderDirty = false;
  let journey: { from: number; to: number; start: number } | undefined;

  const range = () =>
    Math.max(document.documentElement.scrollHeight - innerHeight, 1);
  const current = () => T.MathUtils.clamp(scrollY / range(), 0, 1);

  function afterDraw(cb: () => void) {
    if (!renderer) {
      cb();
      return;
    }
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        syncTimer = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        syncTimer = window.setTimeout(cb, 24);
      }
    };
    syncTimer = window.setTimeout(poll, 5);
  }

  function draw() {
    if (!world) return;
    const f = frame(progress, world.centerY, world.mobile);
    camera.position.set(0, f.y, f.z);
    camera.rotation.set(f.pitch, 0, 0);
    world.update(f);

    stage.style.setProperty("--hero", String(f.hero));
    stage.style.setProperty("--out", String(f.out));
    hero.inert = f.hero < 0.05;

    if (!renderer || renderer.getContext().isContextLost()) return;
    renderer.render(world.scene, camera);
  }

  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    const mobile = w <= h;
    const pixelBudget = mobile ? 1850000 : 2800000;
    const maxDpr = isSoftwareGl ? 1 : mobile ? 1.75 : 2;
    const ratio = Math.min(
      devicePixelRatio || 1,
      maxDpr,
      Math.sqrt(pixelBudget / (w * h)),
    );

    renderer?.setPixelRatio(ratio);
    renderer?.setSize(w, h, false);

    world?.dispose();
    world = createWorld(camera.aspect);
    world.setPointScale(ratio, w, h);

    progress = current();
    last = 0;
    draw();
  }

  function tick(now: number) {
    raf = 0;
    if (journey) {
      const t = Math.min(1, (now - journey.start) / timing.exploreMs);
      const eased = t * t * t * (t * (t * 6 - 15) + 10);
      scrollTo(0, range() * T.MathUtils.lerp(journey.from, journey.to, eased));
      if (t >= 1) journey = undefined;
    }

    const target = current();
    const dt = last > 0 ? Math.min(Math.max(now - last, 4), 34) : 16;
    last = now;

    if (isSoftwareGl && !journey) {
      progress = target;
    } else {
      const alpha = 1 - Math.exp(-dt / timing.smoothingMs);
      progress = T.MathUtils.lerp(progress, target, alpha);
      if (Math.abs(target - progress) < 0.00015) progress = target;
    }

    renderBusy = true;
    renderDirty = false;
    draw();

    const finish = () => {
      renderBusy = false;
      if (journey || Math.abs(current() - progress) > 0.00015 || renderDirty) {
        wake();
      } else {
        last = 0;
      }
    };

    if (isSoftwareGl) {
      afterDraw(finish);
    } else {
      finish();
    }
  }

  function wake() {
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    if (!raf) {
      raf = requestAnimationFrame(tick);
    }
  }

  function cancel() {
    journey = undefined;
  }

  function go(to: number) {
    const target = T.MathUtils.clamp(to, 0, 1);
    const from = current();
    if (Math.abs(target - from) < 0.001) return;
    journey = { from, to: target, start: performance.now() };
    wake();
  }

  function lost(e: Event) {
    e.preventDefault();
  }

  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", resize);

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();

  const listeners: Record<string, EventListener> = {
    resize,
    scroll: wake,
    wheel: cancel,
    touchstart: cancel,
    keydown: cancel,
  };
  for (const [name, fn] of Object.entries(listeners)) {
    window.addEventListener(name, fn, { passive: true });
  }

  return {
    go,
    dispose() {
      cancelAnimationFrame(raf);
      clearTimeout(syncTimer);
      canvas.removeEventListener("webglcontextrestored", resize);
      canvas.removeEventListener("webglcontextlost", lost);
      for (const [name, fn] of Object.entries(listeners)) {
        window.removeEventListener(name, fn);
      }
      world?.dispose();
      observer.disconnect();
      renderer?.dispose();
      canvas.remove();
    },
  };
}
