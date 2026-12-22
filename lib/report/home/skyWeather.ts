/**
 * What the homepage's sky draws, read off the week's two scores (2026-12-22).
 *
 * Every mark in the sky is a reading, so two weeks look alike only when they read alike:
 *
 *   the sun's height     risk appetite, 0 at the horizon and 100 at the top (the moon's, at night)
 *   the contour lines    funding pressure: closer together as it rises, as isobars are
 *   the cloud cover      what risk appetite is short of 100
 *   snow, rain, rays     the condition the two scores make, in the amount the scores give
 *
 * The seed is the reading's own date, so a week's sky is the same on every visit and in every
 * picture taken of it. Pure, so the sentence under the scores and the drawing cannot part.
 */
import type { RegimeKey } from "../../types";

/** The order the shader knows the conditions by (`app/components/home/skyRenderer.ts`). */
const SKY_KIND: Record<RegimeKey, number> = { EXPANSION: 0, DEFENSIVE: 1, VOLATILE: 2, SCARCITY: 3 };

export type SkyWeather = {
  kind: number;
  /** Risk appetite as a share, 0 to 1. */
  risk: number;
  /** Funding pressure as a share, 0 to 1. */
  pressure: number;
  /** Where in the noise field this week's clouds and lines start. */
  seed: number;
};

const share = (score: number) => Math.min(Math.max(score, 0), 100) / 100;

/** A steady number in 0 to 100 from a reading's date. */
const seedOf = (date: string) => {
  let hash = 2166136261;
  for (const character of date) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return ((hash >>> 0) % 10000) / 100;
};

export const buildSkyWeather = ({
  regime,
  tightness,
  riskAppetite,
  recordDate,
}: {
  regime: RegimeKey;
  tightness: number;
  riskAppetite: number;
  recordDate: string;
}): SkyWeather => ({
  kind: SKY_KIND[regime],
  risk: share(riskAppetite),
  pressure: share(tightness),
  seed: seedOf(recordDate),
});

/** How to read the drawing, in one line under the scores. */
export const SKY_KEY = "The sky is this week’s reading. Its lines crowd together as money gets harder to raise, and its sun or moon climbs as investors take more risk.";
