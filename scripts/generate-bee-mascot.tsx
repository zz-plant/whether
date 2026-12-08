#!/usr/bin/env bun
/**
 * The Monday email's header picture: the bee in each condition's pose, as a PNG.
 *
 * Mail clients draw no inline SVG and Gmail drops data URIs, so the email links a
 * file served from public/. It is drawn from the same `BeeScene` the site and the
 * social card use, through next/og (satori and resvg, already the OG route's
 * renderer), at twice the size the email sets it so it stays sharp on a dense
 * screen. Run after changing lib/image/beeMascot.tsx; `--check` fails when a file
 * is missing or differs.
 *
 *   bun run assets:mascot [-- --check]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ImageResponse } from "next/og";
import { BEE_EMAIL_SIZE, BeeScene, beeMascotImagePath } from "../lib/image/beeMascot";
import { REGIME_ORDER } from "../lib/regimePresentation";

const DRAWN = BEE_EMAIL_SIZE * 2;

const root = join(import.meta.dirname, "..");
const check = process.argv.includes("--check");
const mismatches: string[] = [];

for (const regime of REGIME_ORDER) {
  const response = new ImageResponse(
    (
      <div style={{ display: "flex", width: DRAWN, height: DRAWN }}>
        <BeeScene regime={regime} size={DRAWN} radius={24} decorative />
      </div>
    ),
    { width: DRAWN, height: DRAWN },
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  const destination = join(root, "public", beeMascotImagePath(regime));
  const unchanged = existsSync(destination) && readFileSync(destination).equals(bytes);
  if (unchanged) continue;
  if (check) {
    mismatches.push(destination);
    continue;
  }
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, bytes);
  console.log(`wrote ${destination}`);
}

if (mismatches.length > 0) {
  console.error(`Bee mascot PNGs are stale; run bun scripts/generate-bee-mascot.tsx:\n${mismatches.join("\n")}`);
  process.exit(1);
}
