import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { BEE_EMAIL_SIZE, BEE_POSES, BeeScene, beeMascotImagePath, beeMascotLabel } from "../../../lib/image/beeMascot";
import { OG_SKY } from "../../../lib/image/ogTheme";
import { REGIME_LABELS, REGIME_ORDER } from "../../../lib/regimePresentation";
import { renderReportOgImage } from "../../../app/api/og/reportImageTemplate";
import type { HomeSharePreview } from "../../../lib/report/home/homeSharePreview";

const root = join(import.meta.dirname, "../../..");

/*
 * The bee (2026-12-08): one pose per condition, read from the week's label, drawn
 * once for the site, the social card and the email header, and kept off the pages
 * where a reading is the point.
 */
describe("the bee", () => {
  it("draws each condition's own pose on that condition's day sky, and names both", () => {
    for (const regime of REGIME_ORDER) {
      const html = renderToStaticMarkup(<BeeScene regime={regime} />);
      assert.ok(html.includes(`aria-label="${beeMascotLabel(regime)}"`), `${regime} is named by its pose`);
      assert.ok(beeMascotLabel(regime).includes(REGIME_LABELS[regime]), `${regime}'s name carries the label`);
      assert.ok(beeMascotLabel(regime).startsWith(BEE_POSES[regime]));
      const sky = OG_SKY.light[regime];
      assert.ok(html.includes(`stop-color="${sky.top}"`) && html.includes(`stop-color="${sky.base}"`), `${regime} stands on its sky`);
    }
    const poses = new Set(REGIME_ORDER.map((regime) => renderToStaticMarkup(<BeeScene regime={regime} decorative />).replace(/bee-sky-\w+/g, "")));
    assert.equal(poses.size, 4, "four different pictures");
  });

  it("moves only where a page asks, and hides from a reader when the words beside it say the condition", () => {
    const still = renderToStaticMarkup(<BeeScene regime="VOLATILE" />);
    assert.doesNotMatch(still, /bee-motion/, "satori and the PNG get no class hooks");
    const moving = renderToStaticMarkup(<BeeScene regime="VOLATILE" motion />);
    assert.match(moving, /class="bee-motion bee-motion-rain"/);
    const decorative = renderToStaticMarkup(<BeeScene regime="VOLATILE" decorative />);
    assert.match(decorative, /aria-hidden="true"/);
    assert.doesNotMatch(decorative, /role="img"/);
  });

  it("holds still under reduced motion and settles inside five seconds otherwise", () => {
    const css = readFileSync(join(root, "app/styles/mascot.css"), "utf8");
    const rules = [...css.matchAll(/animation:\s*bee-[\w-]+\s+([\d.]+)s[^;]*?\s(\d+)(?:\s+reverse)?;/g)];
    assert.ok(rules.length >= 8, "every motion is a finite animation");
    for (const [rule, seconds, count] of rules) {
      assert.ok(Number(seconds) * Number(count) <= 5, `${rule.trim()} ends within five seconds`);
    }
    assert.doesNotMatch(css, /infinite/, "nothing loops");
    const motionBlock = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
    assert.ok(css.indexOf("animation:") > css.indexOf("@media (prefers-reduced-motion: no-preference)"), "animations are declared only for readers who allow motion");
    assert.match(motionBlock, /html:not\(\[data-screenshot="true"\]\)/, "screenshot mode draws one still frame");
  });

  it("has an email header file for every condition, drawn at twice the size the email sets it", () => {
    for (const regime of REGIME_ORDER) {
      const file = join(root, "public", beeMascotImagePath(regime));
      assert.ok(existsSync(file), `${file} exists (bun run assets:mascot)`);
      const png = readFileSync(file);
      assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
      assert.equal(png.readUInt32BE(16), BEE_EMAIL_SIZE * 2, "width");
      assert.equal(png.readUInt32BE(20), BEE_EMAIL_SIZE * 2, "height");
      assert.ok(statSync(file).size < 40_000, "small enough for a mail client to fetch at once");
    }
  });

  it("sits on the weekly social card in the week's pose", () => {
    const preview: HomeSharePreview = {
      title: "Freezing: Freeze new commitments - Whether",
      description: "",
      url: "https://whether.work/",
      imageUrl: "https://whether.work/api/og",
      imageAlt: "",
      eyebrow: "Whether weekly brief",
      audienceLabel: "For operators this week",
      weekLabel: "Dec 7, 2026",
      statusLabel: "Freezing",
      regime: "SCARCITY",
      contextLabel: null,
      headline: "Freeze new commitments and protect runway.",
      whyItMatters: "Approve only renewals and hires that bring in revenue.",
      operatingStanceLine: "Freeze new commitments and protect runway.",
      changeSummary: "Conditions tightened.",
      immediateDecision: "Freeze new commitments and protect runway.",
      flipCondition: "Funding pressure at or below 66 for two readings in a row",
      confidenceLabel: "MED",
      sourceLabel: "US Treasury",
      isHistorical: false,
      isFallback: false,
    };
    const html = renderToStaticMarkup(renderReportOgImage(preview));
    assert.match(html, /bee-sky-scarcity/);
    assert.doesNotMatch(html, /bee-sky-(expansion|defensive|volatile)/);
  });

  /* The brief, the record and the answers are readings; a figure there competes with
     the number a reader came for. */
  it("stays off the brief, the record and the answer pages", () => {
    const offLimits = ["app/brief", "app/history", "app/answers", "app/api/og/answerImageTemplate.tsx", "app/api/og/briefChartTemplate.tsx", "app/api/og/staticTemplate.tsx", "lib/image/briefImageTemplate.tsx"];
    const files = offLimits.flatMap((path) => {
      const full = join(root, path);
      if (!existsSync(full)) return [];
      if (statSync(full).isFile()) return [full];
      return readdirSync(full, { recursive: true, encoding: "utf8" })
        .filter((name) => /\.(tsx?|mdx?)$/.test(name))
        .map((name) => join(full, name));
    });
    assert.ok(files.length > 10, "the scan reaches those pages");
    const drawing = files.filter((file) => /beeMascot|BeeScene/.test(readFileSync(file, "utf8")));
    assert.deepEqual(drawing, []);
  });
});
