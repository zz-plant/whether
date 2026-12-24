import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createRef, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Fold } from "../../../../app/components/ui/fold";
import { UrlDetails } from "../../../../app/components/ui/urlDetails";

/* The one fold (ui-ux-standards §XII): every hand-written `<details>` under app/ renders
   through it, so what it renders is what those pages served before. */

const controlsCss = readFileSync(new URL("../../../../app/styles/controls.css", import.meta.url), "utf8");

const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));
const components = (dir: string, out: string[] = []): string[] => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== "mockups" && name !== "node_modules") components(full, out);
    } else if (name.endsWith(".tsx")) out.push(full);
  }
  return out;
};
/* Prose names the element too ("Native <details>, so the text stays server-rendered"). */
const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/* The one hand-written fold left, and why: its summary carries a `title` and
   `data-reading-location`, and it chooses between two summaries, which a fold that
   draws one summary from props cannot carry without changing its markup. */
const HAND_WRITTEN_ALLOWED = new Set(["packages/ui/src/fold.tsx", "app/components/home/CompanyCalibration.tsx"]);

describe("Fold", () => {
  it("renders a native details whose summary and body are in the server HTML", () => {
    const html = renderToStaticMarkup(
      <Fold summary="Show the exact arithmetic">
        <p>Inputs</p>
      </Fold>,
    );
    assert.equal(
      html,
      '<details class="weather-auto-chevron"><summary>Show the exact arithmetic</summary><p>Inputs</p></details>',
    );
  });

  it("opts into the disclosure contract on the details by default, ahead of the caller's classes", () => {
    const html = renderToStaticMarkup(<Fold className="group mb-3" summary="Why">x</Fold>);
    assert.match(html, /^<details class="weather-auto-chevron group mb-3">/);
    // The contract it opts into is the one controls.css defines: target, focus ring and chevron.
    assert.match(controlsCss, /\.weather-auto-chevron > summary \{/);
    assert.match(controlsCss, /\.weather-auto-chevron > summary::after \{/);
    assert.match(controlsCss, /\.weather-auto-chevron\[open\] > summary::after \{/);
  });

  it("can opt in on the summary instead, or not at all", () => {
    const onSummary = renderToStaticMarkup(<Fold chevron="summary" summary="Why">x</Fold>);
    assert.equal(onSummary, '<details><summary data-chevron="true">Why</summary>x</details>');
    assert.match(controlsCss, /summary\[data-chevron\],/);

    const none = renderToStaticMarkup(
      <Fold chevron="none" className="max-w-md" summaryClassName="weather-hit w-fit cursor-pointer" summary="Scores">x</Fold>,
    );
    assert.equal(none, '<details class="max-w-md"><summary class="weather-hit w-fit cursor-pointer">Scores</summary>x</details>');
    assert.doesNotMatch(none, /weather-auto-chevron|data-chevron/);
  });

  it("names the repeated summary styles once", () => {
    const summaryClass = (element: ReactElement) => /<summary class="([^"]*)"/.exec(renderToStaticMarkup(element))?.[1];
    assert.equal(
      summaryClass(<Fold tone="section" summary="s" />),
      "flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-sky-200 hover:text-slate-100",
    );
    assert.equal(
      summaryClass(<Fold tone="inline" summary="s" />),
      "cursor-pointer select-none font-medium text-slate-300 hover:text-slate-100",
    );
    // A label takes its ink from the site: the tone, then the caller's classes.
    assert.equal(summaryClass(<Fold tone="label" summaryClassName="text-slate-400" summary="s" />), "text-xs font-semibold text-slate-400");
    assert.equal(summaryClass(<Fold summaryClassName="px-3 text-xs" summary="s" />), "px-3 text-xs");
    assert.doesNotMatch(renderToStaticMarkup(<Fold summary="s" />), /<summary class=/, "no tone and no classes, no class attribute");
  });

  it("passes open through as the native attribute", () => {
    assert.match(renderToStaticMarkup(<Fold open summary="s" />), /^<details class="weather-auto-chevron" open="">/);
    assert.doesNotMatch(renderToStaticMarkup(<Fold open={false} summary="s" />), /\sopen/);
    assert.doesNotMatch(renderToStaticMarkup(<Fold open={undefined} summary="s" />), /\sopen/);
  });

  it("puts id, data and aria attributes on the details, in the order the caller wrote them", () => {
    const html = renderToStaticMarkup(
      <Fold id="template" className="group" data-runway-fold aria-label="Template" open tone="section" summary="s" />,
    );
    assert.match(html, /^<details id="template" class="weather-auto-chevron group" data-runway-fold="true" aria-label="Template" open="">/);
    // With no className the contract class comes first, as the hand-written tags had it.
    assert.match(
      renderToStaticMarkup(<Fold data-decision-explore open summary="s" />),
      /^<details class="weather-auto-chevron" data-decision-explore="true" open="">/,
    );
  });

  it("hands its ref to the details element (React 19: ref is a prop)", () => {
    const ref = createRef<HTMLDetailsElement>();
    const element = Fold({ ref, summary: "s" });
    assert.ok(isValidElement(element));
    assert.equal(element.type, "details");
    const props: unknown = element.props;
    assert.ok(typeof props === "object" && props !== null && "ref" in props);
    assert.equal(props.ref, ref);
  });

  it("is a server component: no client directive", () => {
    const source = readFileSync(new URL("../../../../packages/ui/src/fold.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(source, /^\s*["']use client["']/m);
  });

  it("is the only details under app/, bar the one fold it cannot carry", () => {
    const handWritten = [...components(join(repoRoot, "app")), ...components(join(repoRoot, "packages/ui"))]
      .filter((path) => /<details[\s>]/.test(withoutComments(readFileSync(path, "utf8"))))
      .map((path) => relative(repoRoot, path))
      .filter((path) => !HAND_WRITTEN_ALLOWED.has(path));
    assert.deepEqual(handWritten, [], "render these through Fold (or UrlDetails when the state belongs in the link)");
  });

  it("carries UrlDetails, whose markup is exactly what its caller passes", () => {
    const html = renderToStaticMarkup(
      <UrlDetails id="why" queryKey="why" initialOpen className="weather-auto-chevron weather-panel" summaryClassName="text-sm" summary="Why this call">
        <p>Signal breakdown</p>
      </UrlDetails>,
    );
    assert.equal(
      html,
      '<details id="why" class="weather-auto-chevron weather-panel" open=""><summary class="text-sm">Why this call</summary><p>Signal breakdown</p></details>',
    );
  });
});
