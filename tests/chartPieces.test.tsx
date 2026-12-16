import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AxisTicks } from "../app/components/charts/axisTicks";
import { ChartFrame } from "../app/components/charts/chartFrame";
import { paddedExtent } from "../app/components/charts/extent";
import { linePath } from "../app/components/charts/linePath";
import { PlotScaleLabels } from "../app/components/charts/plotScaleLabels";
import { HRule, ThresholdBand } from "../app/components/charts/rules";
import { PlaneChangeLines, planeQuadrants, scorePlane } from "../app/components/charts/scorePlane";
import { GapColumns, SeriesPaths } from "../app/components/charts/series";

/*
 * The drawing pieces the hand-drawn charts share. Each chart moved onto them had to draw
 * byte-for-byte what it drew before, so these pin the exact strings and attributes, not
 * just their shape: a change here moves every chart that uses the piece.
 */
const svg = (children: ReactNode) => renderToStaticMarkup(<svg>{children}</svg>);

describe("linePath", () => {
  it("opens with M, joins with L, and rounds with toFixed", () => {
    assert.equal(linePath([[0, 10], [5.555, 2.004]]), "M0.00 10.00 L5.55 2.00");
  });

  it("keeps each chart's own rounding and separators", () => {
    const points = [[1, 2], [3.25, 4.75]] as const;
    assert.equal(linePath(points, { digits: 1, join: "" }), "M1.0 2.0L3.3 4.8");
    assert.equal(linePath(points, { pair: "," }), "M1.00,2.00 L3.25,4.75");
  });

  it("breaks the line at a missing reading and starts the next run with M", () => {
    assert.equal(linePath([[0, 0], null, [2, 2], [3, 3], null], { digits: 0 }), "M0 0 M2 2 L3 3");
    assert.equal(linePath([]), "");
  });
});

describe("paddedExtent", () => {
  it("pads the readings' range at both ends and skips missing ones", () => {
    assert.deepEqual(paddedExtent([0.2, null, 0.6, undefined], { pad: 0.1, fallback: [0, 1] }), [0.1, 0.7]);
  });

  it("keeps zero inside the domain when asked", () => {
    assert.deepEqual(paddedExtent([1, 2], { pad: 0.5, includeZero: true, fallback: [0, 1] }), [-0.5, 2.5]);
  });

  it("falls back when there is nothing to scale", () => {
    assert.deepEqual(paddedExtent([null], { pad: 0.1, fallback: [-0.5, 0.5] }), [-0.5, 0.5]);
  });
});

describe("ChartFrame", () => {
  it("names a labelled chart", () => {
    const html = renderToStaticMarkup(<ChartFrame viewBox="0 0 10 10" className="w-full" label="Funding pressure, 44" />);
    assert.equal(html, '<svg viewBox="0 0 10 10" class="w-full" aria-label="Funding pressure, 44"></svg>');
  });

  it("draws a title and description first and names the drawing by their ids", () => {
    const html = renderToStaticMarkup(
      <ChartFrame viewBox="0 0 10 10" labelId="p1" title="Funding pressure: 44" desc="Trigger at 76.">
        <rect />
      </ChartFrame>,
    );
    assert.equal(
      html,
      '<svg viewBox="0 0 10 10" aria-labelledby="p1-title p1-desc"><title id="p1-title">Funding pressure: 44</title><desc id="p1-desc">Trigger at 76.</desc><rect></rect></svg>',
    );
    assert.match(renderToStaticMarkup(<ChartFrame viewBox="0 0 1 1" labelId="q" title="T" />), /aria-labelledby="q-title"><title id="q-title">T<\/title><\/svg>/);
  });

  it("hides a chart whose words are on the page beside it", () => {
    assert.equal(renderToStaticMarkup(<ChartFrame viewBox="0 0 1 1" />), '<svg viewBox="0 0 1 1" aria-hidden="true"></svg>');
  });
});

describe("AxisTicks", () => {
  it("puts y labels right-aligned at their value, nudged onto their line", () => {
    const html = svg(<AxisTicks axis="y" values={[0, 50]} at={(v) => 100 - v} label={(v) => `${v}%`} labelAt={20} labelOffset={3} fontSize={9} />);
    assert.equal(
      html,
      '<svg><text x="20" y="103" text-anchor="end" font-size="9" fill="var(--app-text-muted)">0%</text><text x="20" y="53" text-anchor="end" font-size="9" fill="var(--app-text-muted)">50%</text></svg>',
    );
  });

  it("draws a gridline or tick mark with each label, with a dash per value", () => {
    const grid = svg(<AxisTicks axis="y" values={[0, 1]} at={(v) => v * 10} labelAt={0} fontSize={8} line={{ from: 5, to: 95, stroke: "red", dash: (v) => (v === 0 ? "none" : "2 3") }} />);
    assert.match(grid, /<g><line x1="5" x2="95" y1="0" y2="0" stroke="red" stroke-dasharray="none"><\/line><text/);
    assert.match(grid, /<g><line x1="5" x2="95" y1="10" y2="10" stroke="red" stroke-dasharray="2 3"><\/line>/);
    const ticks = svg(<AxisTicks axis="x" values={[2]} at={(v) => v * 10} labelAt={40} fontSize={8} line={{ from: 30, to: 33, stroke: "blue" }} />);
    assert.equal(
      ticks,
      '<svg><g><line x1="20" x2="20" y1="30" y2="33" stroke="blue"></line><text x="20" y="40" text-anchor="middle" font-size="8" fill="var(--app-text-muted)">2</text></g></svg>',
    );
  });
});

describe("HRule and ThresholdBand", () => {
  it("draws a level from the frame's left edge, passing its stroke through", () => {
    assert.equal(svg(<HRule y={12} x2="100" stroke="black" strokeWidth="0.5" />), '<svg><line x1="0" x2="100" y1="12" y2="12" stroke="black" stroke-width="0.5"></line></svg>');
  });

  it("shades a band between two edges given in either order", () => {
    const band = '<svg><rect x="0" y="20" width="100" height="10" fill="var(--line-crossed)" fill-opacity="0.2"></rect></svg>';
    assert.equal(svg(<ThresholdBand from={20} to={30} width="100" />), band);
    assert.equal(svg(<ThresholdBand from={30} to={20} width="100" />), band);
  });
});

describe("PlotScaleLabels", () => {
  it("sets each label at its value's height as page text the plot does not stretch", () => {
    const html = renderToStaticMarkup(<PlotScaleLabels values={[0, 100]} top={(v) => 100 - v} width="w-8" />);
    assert.match(html, /^<div aria-hidden="true" class="absolute inset-y-0 right-full mr-1\.5 w-8 text-right/);
    assert.match(html, /<span class="absolute right-0 -translate-y-1\/2" style="top:100%">0<\/span><span class="absolute right-0 -translate-y-1\/2" style="top:0%">100<\/span>/);
  });
});

describe("the conditions plane", () => {
  const plane = scorePlane({ left: 10, top: 20, size: 100 });

  it("maps both scores onto the plot and clamps readings past either end to its edge", () => {
    assert.deepEqual([plane.left, plane.top, plane.right, plane.bottom], [10, 20, 110, 120]);
    assert.equal(plane.xFor(50), 60);
    assert.equal(plane.yFor(25), 45);
    assert.equal(plane.xFor(140), 110);
    assert.equal(plane.yFor(-5), 20);
  });

  it("cuts the four corners at the change lines, Sunny top right", () => {
    const quadrants = planeQuadrants(plane, 60, 70);
    assert.deepEqual(
      quadrants.map((q) => [q.regime, q.x, q.y, q.width, q.height]),
      [
        ["SCARCITY", 10, 70, 50, 50],
        ["DEFENSIVE", 60, 70, 50, 50],
        ["VOLATILE", 10, 20, 50, 50],
        ["EXPANSION", 60, 20, 50, 50],
      ],
    );
    assert.equal(quadrants[3].fill, "var(--phase-expansion)");
  });

  it("draws both change lines across the whole plot", () => {
    assert.equal(
      svg(<PlaneChangeLines box={plane} boundaryX={60} boundaryY={70} />),
      '<svg><line x1="60" y1="20" x2="60" y2="120" stroke="var(--phase-boundary)" stroke-width="1.5"></line><line x1="10" y1="70" x2="110" y2="70" stroke="var(--phase-boundary)" stroke-width="1.5"></line></svg>',
    );
  });
});

describe("a series with holes", () => {
  it("draws each unbroken run and shades each missing reading", () => {
    assert.equal(
      svg(<SeriesPaths paths={["M0 0L1 1", "M3 3L4 4"]} stroke="var(--ink)" dash="4 2" />),
      '<svg><path d="M0 0L1 1" fill="none" stroke="var(--ink)" stroke-dasharray="4 2" stroke-width="2"></path><path d="M3 3L4 4" fill="none" stroke="var(--ink)" stroke-dasharray="4 2" stroke-width="2"></path></svg>',
    );
    assert.equal(svg(<GapColumns columns={[{ x: 1, width: 2 }]} height="100" />), '<svg><rect x="1" y="0" width="2" height="100" fill="var(--border-subtle)"></rect></svg>');
  });
});
