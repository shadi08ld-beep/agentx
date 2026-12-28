"use client";
import { useEffect, useRef, useState } from "react";
import Brand from "./Brand";
import { mountScene } from "../scene/scene";
import { timing, route } from "../scene/motion";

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
    <main
      style={{
        height: (1 + (timing.scrollScreens - 1) * route.length) * 100 + "svh",
      }}
    >
      <div ref={stage} className="stage">
        <div className="canvas-host" aria-hidden="true" />
        <section className="hero">
          <div aria-hidden="true" className="passage">
            <div className="arch" />
            <div className="ground" />
          </div>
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
              <button onClick={() => move(route.first)}>How it works</button>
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
            href="#outcome"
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
        <section id="outcome" className="outcome">
          <div aria-hidden="true" className="pool" />
          <div className="label">The Outcome</div>
          <h2>
            A consistent
            <br className="mobile" /> stream of
            <br />
            qualified
            <br className="mobile" /> <em>opportunities</em>.
          </h2>
          <button className="next" onClick={() => move(route.first)}>
            Scroll for the process
            <svg
              width="16"
              height="17"
              viewBox="0 0 16 17"
              stroke="currentColor"
              fill="none"
            >
              <path d="M8 0V16M2 10L8 16L14 10" />
            </svg>
          </button>
        </section>
        {[
          [
            "Define your",
            "ideal customer",
            "We identify the businesses, industries and decision-makers most likely to benefit from your services.",
          ],
          [
            "Equip",
            "your agent",
            "We give your agent the context, knowledge and tools it needs to represent your business.",
          ],
          [
            "Deploy",
            "your agent",
            "Your agent researches businesses, generates qualified leads, studies prospects and identifies commercial opportunities around the clock.",
          ],
          [
            "Receive qualified",
            "opportunities",
            "Receive detailed reports and notify your closer when a qualified opportunity is ready for the next step.",
          ],
        ].map(([title, accent, body], i) => (
          <section key={title} className={"step " + (i % 2 ? "right" : "")}>
            <article>
              <span>0{i + 1}</span>
              <h3>
                {title} <em>{accent}</em>
              </h3>
              <div>{body}</div>
            </article>
          </section>
        ))}
      </div>
      <div id="end" />
    </main>
  );
}
