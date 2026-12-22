"use client";

import { useEffect, useRef, useState } from "react";
import type { SkyWeather } from "../../../lib/report/home/skyWeather";
import type { SkyColour, SkyPalette, SkyRenderer } from "./skyRenderer";

/**
 * The homepage's sky, drawn from the week's two scores and moving slowly (2026-12-22).
 *
 * It costs the first paint nothing: the stylesheet draws the sky (forecast.css) and this
 * fades in over it once the page is idle. It draws 24 frames a second at most, only while
 * the sky is on screen and the tab is in front, at a capped number of pixels. A device that
 * cannot keep up gets fewer pixels, then a still. A reader who asks for less motion, or a
 * data saver, gets the still from the start, and so do print and screenshot mode. Moving
 * for more than five seconds, it carries its own pause (WCAG 2.2.2).
 */
const FRAME_MS = 1000 / 24;
const MAX_PIXELS = 1_100_000;
const MAX_SCALE = 1.25;
/** The moment a still is taken at: far enough in for the snow and rain to be spread out. */
const STILL_AT = 40;

const toColour = (value: string): SkyColour | null => {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim())?.[1];
  if (hex) {
    const channel = (from: number) => Number.parseInt(hex.slice(from, from + 2), 16) / 255;
    return [channel(0), channel(2), channel(4)];
  }
  const [r, g, b] = (value.match(/[\d.]+/g) ?? []).map(Number);
  return r === undefined || g === undefined || b === undefined ? null : [r / 255, g / 255, b / 255];
};

const readPalette = (sky: HTMLElement): SkyPalette | null => {
  const style = getComputedStyle(sky);
  const read = (name: string) => toColour(style.getPropertyValue(name));
  const [top, base, ink, light] = [read("--regime-sky-top"), read("--regime-sky"), read("--regime-sky-ink"), read("--regime-sky-light")];
  return top && base && ink && light ? { top, base, ink, light, night: document.documentElement.dataset.theme === "dark" } : null;
};

const wantsStill = () => {
  const connection: unknown = Reflect.get(navigator, "connection");
  const savesData = typeof connection === "object" && connection !== null && Reflect.get(connection, "saveData") === true;
  return savesData
    || document.documentElement.dataset.screenshot === "true"
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};

const whenIdle = (task: () => void) => {
  if ("requestIdleCallback" in window) {
    const id = window.requestIdleCallback(task, { timeout: 2500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(task, 600);
  return () => clearTimeout(id);
};

export function LivingSky({ weather }: { weather: SkyWeather }) {
  const holder = useRef<HTMLSpanElement>(null);
  const held = useRef(false);
  const wake = useRef<() => void>(() => undefined);
  const [state, setState] = useState<"css" | "still" | "moving" | "paused">("css");
  const { kind, risk, pressure, seed } = weather;

  useEffect(() => {
    const canvas = holder.current?.querySelector("canvas");
    const sky = holder.current?.closest<HTMLElement>("[data-hero-sky]");
    if (!canvas || !sky) return;
    let renderer: SkyRenderer | null = null;
    let frame = 0;
    let seconds = STILL_AT;
    let last = 0;
    let slow = 0;
    let quality = 1;
    let onScreen = true;
    let still = wantsStill();
    let gone = false;

    const size = () => {
      const { width, height } = sky.getBoundingClientRect();
      if (!renderer || width < 1 || height < 1) return;
      const scale = Math.min(window.devicePixelRatio || 1, MAX_SCALE, Math.sqrt(MAX_PIXELS / (width * height))) * quality;
      renderer.resize(Math.round(width * scale), Math.round(height * scale));
    };
    const paint = () => {
      const palette = readPalette(sky);
      if (palette) renderer?.paint(palette);
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const gap = now - last;
      if (gap < FRAME_MS - 2) return;
      /* Six late frames in a row, and the drawing gives way: half the pixels, then a still. */
      slow = last && gap > FRAME_MS * 2.4 && gap < 1000 ? slow + 1 : 0;
      if (slow > 6) {
        slow = 0;
        if (quality > 0.5) {
          quality = 0.5;
          size();
        } else {
          still = true;
          setState("still");
          stop();
        }
      }
      seconds += Math.min(gap, 100) / 1000;
      last = now;
      renderer?.draw(seconds);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };
    const run = () => {
      if (!renderer) return;
      if (still || held.current || !onScreen || document.hidden) {
        stop();
        renderer.draw(seconds);
      } else if (!frame) {
        frame = requestAnimationFrame(tick);
      }
    };
    wake.current = run;

    const cancelIdle = whenIdle(() => {
      void import("./skyRenderer").then(({ createSkyRenderer }) => {
        if (gone) return;
        renderer = createSkyRenderer(canvas);
        if (!renderer) return;
        renderer.read({ kind, risk, pressure, seed });
        paint();
        size();
        renderer.draw(seconds);
        setState(still ? "still" : held.current ? "paused" : "moving");
        run();
      });
    });

    const repaint = () => {
      paint();
      run();
    };
    const themes = new MutationObserver(repaint);
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const sizes = new ResizeObserver(() => {
      size();
      run();
    });
    sizes.observe(sky);
    const sight = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      run();
    });
    sight.observe(sky);
    const lost = (event: Event) => {
      event.preventDefault();
      stop();
      renderer = null;
      setState("css");
    };
    canvas.addEventListener("webglcontextlost", lost);
    document.addEventListener("visibilitychange", run);
    return () => {
      gone = true;
      cancelIdle();
      stop();
      themes.disconnect();
      sizes.disconnect();
      sight.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      document.removeEventListener("visibilitychange", run);
    };
  }, [kind, risk, pressure, seed]);

  const toggle = () => {
    held.current = !held.current;
    setState(held.current ? "paused" : "moving");
    wake.current();
  };

  return (
    <>
      <span ref={holder} aria-hidden="true" className="weather-living-sky" data-living-sky={state}>
        <canvas />
      </span>
      {state === "moving" || state === "paused" ? (
        <button type="button" onClick={toggle} className="weather-sky-hold weather-focus-ring" data-print-hide aria-label={state === "paused" ? "Move the sky" : "Hold the sky still"} title={state === "paused" ? "Move the sky" : "Hold the sky still"}>
          {/* A player's solid marks: the outlined pair is an area on hold and an area restarted. */}
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            {state === "paused" ? <path d="M2.5 1.2v9.6L10.5 6z" /> : <path d="M2 1h2.8v10H2zM7.2 1H10v10H7.2z" />}
          </svg>
        </button>
      ) : null}
    </>
  );
}
