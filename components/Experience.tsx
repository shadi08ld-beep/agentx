"use client";
import { useEffect, useRef, useState } from "react";
import Brand from "./Brand";
import { mountScene } from "../scene/scene";
import { timing } from "../scene/motion";

export default function Experience() {
  const stage = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const travel = useRef<((end: number) => void) | null>(null);
  useEffect(() => {
    const { dispose, go } = mountScene(stage.current!);
    travel.current = go;
    return dispose;
  }, []);
  function move(end: number) {
    setOpen(false);
    travel.current?.(end);
  }
  return (
    <main style={{ height: timing.scrollScreens * 100 + "svh" }}>
      <div ref={stage} className="stage">
        <div className="backup" aria-hidden="true">
          <div className="pool" />
          <div className="passage">
            <div className="arch" />
            <div className="ground" />
          </div>
        </div>
        <canvas aria-hidden="true" />
        <section className="hero">
          <header>
            <Brand />
            <button
              className="menu"
              aria-expanded={open}
              aria-label="Menu"
              onClick={() => setOpen(!open)}
            >
              <i />
              <i />
              <i />
            </button>
            <nav className={open ? "open" : ""}>
              <button onClick={() => move(0)}>Home</button>
              <button onClick={() => move(1)}>How it works</button>
              <span>Contact</span>
            </nav>
          </header>
          <h1>
            <em>Agent X</em>More leads.
            <br />
            More meetings.
          </h1>
          <p>
            Your agent works 24/7 to <br className="desktop" />
            bring
            <br className="mobile" /> more qualified leads{" "}
            <br className="desktop" />
            through
            <br className="mobile" /> your door.
          </p>
          <a
            href="#end"
            className="explore"
            onClick={(e) => {
              if (travel.current) {
                e.preventDefault();
                move(1);
              }
            }}
          >
            <em>Explore</em>
            <svg viewBox="0 0 68 18" fill="none" stroke="currentColor">
              <path d="M1 9H65M58 2L66 9L58 16" />
            </svg>
          </a>
        </section>
        <section className="outcome">
          <div className="label">The Outcome</div>
          <h2>
            A consistent
            <br className="mobile" /> stream of
            <br />
            qualified
            <br className="mobile" /> <em>opportunities</em>.
          </h2>
        </section>
      </div>
      <div id="end" />
    </main>
  );
}
