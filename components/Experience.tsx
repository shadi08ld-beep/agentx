"use client";
import { useEffect, useRef } from "react";
import Brand from "./Brand";
import { mountScene } from "../scene/scene";
import { timing, route } from "../scene/motion";

export default function Experience() {
  const menu = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  const travel = useRef<((end: number) => void) | null>(null);
  useEffect(() => {
    const { dispose, go } = mountScene(stage.current!);
    travel.current = go;
    const desktop = matchMedia("(min-width: 769px)");
    const closeMenu = () => menu.current?.close();
    desktop.addEventListener("change", closeMenu);
    return () => {
      desktop.removeEventListener("change", closeMenu);
      dispose();
    };
  }, []);
  function move(end: number) {
    menu.current?.close();
    travel.current?.(end);
  }
  const links = (
    <>
      <button onClick={() => move(0)}>Home</button>
      <button onClick={() => move(route.first)}>How it works</button>
      <button onClick={() => move(route.length)}>Contact</button>
    </>
  );
  return (
    <main
      style={{
        height: (1 + (timing.scrollScreens - 1) * route.length) * 100 + "svh",
      }}
    >
      <nav aria-label="Main navigation">
        <button
          className="brand"
          aria-label="Agent X home"
          onClick={() => move(0)}
        >
          <Brand />
        </button>
        {links}
        <button
          className="menu-toggle"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          onClick={() => menu.current?.showModal()}
        >
          <i />
          <i />
          <i />
        </button>
      </nav>
      <dialog ref={menu} className="mobile-menu" aria-label="Navigation">
        <Brand />
        <button
          className="close"
          aria-label="Close navigation"
          onClick={() => menu.current?.close()}
        >
          {" "}
          <svg width="22" height="22" viewBox="0 0 22 22" stroke="currentColor">
            <path d="M3 3L19 19M19 3L3 19" />
          </svg>
        </button>
        <div className="choices">{links}</div>
      </dialog>
      <div ref={stage} className="stage">
        <div className="canvas-host" aria-hidden="true" />
        <section className="hero">
          <div aria-hidden="true" className="passage">
            <div className="arch" />
            <div className="ground" />
          </div>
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
        <section className="finale">
          <Brand />
          <div className="closing">
            <h3>Agent X</h3>
            <em>Your next customer awaits.</em>
            <span>Coming soon</span>
          </div>
        </section>
      </div>
      <div id="end" />
    </main>
  );
}
