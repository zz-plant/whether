"use client";

import { useEffect } from "react";

/**
 * The sky, carried from page to page (2026-12-22).
 *
 * Follow a link to another page and the sky stays where it is, taking the next page's height,
 * while the words change over it. Until then the old page gave way to a grey placeholder and
 * the new one was drawn from nothing, so every change of page flashed.
 *
 * It is the browser's own view transition around the router's navigation, and it changes
 * nothing about it: the click, the address and the focus are the router's. The old page is
 * held for as long as the next one takes to arrive, up to `HOLD_MS`. Past that the
 * placeholder shows as before, because a page that looks stuck is worse than one that
 * flashes. A browser without view transitions, or a reader who asks for less motion, gets
 * the plain change. Pages opened by a full load keep the stylesheet's cross-fade
 * (surfaces.css).
 */
const HOLD_MS = 600;

/** Where each page's sky is; the first on the page is the one carried (forecast.css). */
const SKY = ".weather-hero-sky, .weather-report-banner, .weather-page-sky, .weather-hero-card:not(:has(.weather-hero-sky))";

/** What stays put above the sky while it moves. */
const FIXED = [[".site-masthead", "masthead"], ["nav[aria-label='Primary, mobile']", "tab-bar"]] as const;

const name = (element: HTMLElement | null, value: string) => {
  if (element) element.style.viewTransitionName = value;
};

/** The colour the sky moves in: the next page's own, or the last one's where it has none. */
const dye = (sky: HTMLElement | null) => {
  const style = sky ? getComputedStyle(sky) : null;
  const [top, base] = [style?.getPropertyValue("--regime-sky-top"), style?.getPropertyValue("--regime-sky")];
  if (top && base) document.documentElement.style.setProperty("--sky-carried", `linear-gradient(180deg, ${top}, ${base})`);
};

/** The page a click is taking the reader to, when the router has taken the click. */
const destinationOf = (event: MouseEvent) => {
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  /* The router's link cancels the browser's own navigation. A link nobody cancelled is a full load. */
  if (!link || !event.defaultPrevented || link.origin !== location.origin || link.pathname === location.pathname) return null;
  return link.pathname;
};

const arrived = (pathname: string) => location.pathname === pathname && !document.querySelector("section[aria-busy='true']");

/* On a timer: the browser draws no frames while it holds the old page. */
const whenArrived = async (pathname: string) => {
  const limit = performance.now() + HOLD_MS;
  while (!arrived(pathname) && performance.now() < limit) {
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
};

export function SkyCarry() {
  useEffect(() => {
    let carrying = false;
    const carry = (event: MouseEvent) => {
      const pathname = destinationOf(event);
      if (!pathname || carrying || !("startViewTransition" in document)) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      carrying = true;
      let sky = document.querySelector<HTMLElement>(SKY);
      const fixed = FIXED.map(([selector, value]) => [document.querySelector<HTMLElement>(selector), value] as const);
      name(sky, "sky");
      dye(sky);
      for (const [element, value] of fixed) name(element, value);
      const transition = document.startViewTransition(async () => {
        await whenArrived(pathname);
        name(sky, "");
        sky = document.querySelector<HTMLElement>(SKY);
        name(sky, "sky");
        dye(sky);
      });
      const done = () => {
        name(sky, "");
        document.documentElement.style.removeProperty("--sky-carried");
        for (const [element] of fixed) name(element, "");
        carrying = false;
      };
      /* A second click, or a hidden tab, skips the drawing. The page has changed either way. */
      transition.ready.catch(() => undefined);
      transition.finished.then(done, done);
    };
    /* On the window, after the router's own handler has had the click. */
    window.addEventListener("click", carry);
    return () => window.removeEventListener("click", carry);
  }, []);
  return null;
}
