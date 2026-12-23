/**
 * The artwork on a published brief (2026-12-22), drawn from the figures its record stored.
 *
 *   the hills            the week's own rates, 1-month to 10-year, left to right. The fainter
 *                        ones behind are the briefs before it, nearest first
 *   the sun or moon      risk appetite, 0 at the horizon and 100 at the top
 *   the contour lines    funding pressure: more of them, closer together, as it rises
 *   snow, rain, cloud    the condition, as on the home page's sky
 *
 * Every number comes from the frozen record and nothing is stored, so the same week draws the
 * same cover for good and a new brief has one the moment it is published. A week that did not
 * store a figure leaves its part out: the first briefs kept no rates, so they have no hills.
 */
import type { PublishedBrief } from "./publishedBriefs";

export const COVER_WIDTH = 960;
export const COVER_HEIGHT = 420;

type Point = { x: number; y: number };
export type BriefCover = {
  sun: Point & { r: number };
  contours: string[];
  /** Farthest first, so the week's own hills are drawn last. `back` is how many briefs behind it each one is. */
  hills: { path: string; back: number }[];
  marks: { kind: "snow" | "rain" | "cloud" | "ray"; path: string; opacity: number }[];
};

/** Rates in months to maturity, placed by the log of it: a month to a quarter is a short step, two to ten years a long one. */
const MATURITIES = [["oneMonth", 1], ["threeMonth", 3], ["twoYear", 24], ["tenYear", 120]] as const;
/** The rates a hill can stand for. Fixed, so a taller hill is a higher rate on every cover. */
const LOWEST_RATE = 3;
const HIGHEST_RATE = 5.5;
const HILLS_BEHIND = 4;

const round = (value: number) => Math.round(value * 10) / 10;
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** A steady stream of numbers in 0 to 1 from a week's slug. */
const streamOf = (slug: string) => {
  let state = 2166136261;
  for (const character of slug) state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507) ^ Math.imul(state ^ (state >>> 13), 3266489909);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
};

/** One smooth line through the points, level at both edges of the picture. */
const smooth = (points: readonly Point[]) =>
  points.slice(1).reduce((path, point, index) => {
    const from = points[index] ?? point;
    const middle = round((from.x + point.x) / 2);
    return `${path}C${middle} ${round(from.y)} ${middle} ${round(point.y)} ${round(point.x)} ${round(point.y)}`;
  }, `M${round(points[0]?.x ?? 0)} ${round(points[0]?.y ?? 0)}`);

type CoverRecord = Pick<PublishedBrief, "slug" | "regime" | "scores" | "inputs">;

const hillFor = (yields: NonNullable<CoverRecord["inputs"]>["yields"], back: number) => {
  const span = Math.log(120);
  const points = MATURITIES.flatMap(([key, months]) => {
    const rate = yields[key];
    if (rate === null || rate === undefined) return [];
    const height = clamp((rate - LOWEST_RATE) / (HIGHEST_RATE - LOWEST_RATE), 0, 1);
    return [{ x: 110 + (Math.log(months) / span) * 740, y: COVER_HEIGHT + 30 - height * 270 - back * 24 }];
  });
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 3) return null;
  const line = smooth([{ x: -10, y: first.y + 26 }, ...points, { x: COVER_WIDTH + 10, y: last.y + 14 }]);
  return `${line}V${COVER_HEIGHT}H-10Z`;
};

const contoursFor = (pressure: number, next: () => number) => {
  const count = Math.round(4 + clamp(pressure, 0, 100) / 7);
  const [first, second, tilt] = [next() * 6.3, next() * 6.3, next() * 50 - 25];
  const bottom = 300;
  return Array.from({ length: count }, (_, index) => {
    const share = (index + 0.5) / count;
    const points = Array.from({ length: 7 }, (__, step) => ({
      x: -10 + (step * (COVER_WIDTH + 20)) / 6,
      y: 24 + share * bottom + Math.sin(step * 1.15 + first + share * 1.7) * 26 + Math.sin(step * 2.1 + second - share) * 11 + (step / 6 - 0.5) * tilt,
    }));
    return smooth(points);
  });
};

const marksFor = (regime: CoverRecord["regime"], sun: BriefCover["sun"], next: () => number): BriefCover["marks"] => {
  if (regime === "EXPANSION") {
    return Array.from({ length: 16 }, (_, index) => {
      const angle = (index / 16) * Math.PI * 2;
      const [from, to] = [sun.r + 14, sun.r + 14 + 16 + next() * 26];
      const at = (radius: number) => `${round(sun.x + Math.cos(angle) * radius)} ${round(sun.y + Math.sin(angle) * radius)}`;
      return { kind: "ray", path: `M${at(from)}L${at(to)}`, opacity: 0.7 };
    });
  }
  if (regime === "DEFENSIVE") {
    return Array.from({ length: 7 }, () => {
      const [x, y, width] = [next() * COVER_WIDTH - 80, 40 + next() * 190, 150 + next() * 260];
      return { kind: "cloud", path: `M${round(x)} ${round(y)}h${round(width)}`, opacity: round(0.3 + next() * 0.4) };
    });
  }
  const falling = regime === "VOLATILE" ? "rain" : "snow";
  return Array.from({ length: falling === "rain" ? 64 : 54 }, () => {
    const [x, y, size] = [next() * COVER_WIDTH, next() * (COVER_HEIGHT - 60), next()];
    const path = falling === "rain" ? `M${round(x)} ${round(y)}l${round(-8 - size * 12)} ${round(28 + size * 44)}` : `M${round(x)} ${round(y)}h.01`;
    return { kind: falling, path, opacity: round(0.3 + size * 0.6) };
  });
};

/** `earlier` is the briefs before this one, newest first. */
export const buildBriefCover = (brief: CoverRecord, earlier: readonly CoverRecord[]): BriefCover => {
  const next = streamOf(brief.slug);
  /* A week with no stored score puts its sun at the middle, where its condition word reads clearly and no height is claimed. */
  const risk = brief.scores?.riskAppetite ?? 50;
  const sun = { x: round(610 + next() * 190), y: round(245 - (clamp(risk, 0, 100) / 100) * 190), r: 46 };
  const behind = earlier.filter((week) => week.inputs).slice(0, HILLS_BEHIND);
  const own = brief.inputs ? hillFor(brief.inputs.yields, 0) : null;
  return {
    sun,
    contours: brief.scores ? contoursFor(brief.scores.tightness, next) : [],
    hills: own
      ? [
          ...behind.flatMap((week, index) => {
            const path = week.inputs ? hillFor(week.inputs.yields, index + 1) : null;
            return path ? [{ path, back: index + 1 }] : [];
          }).reverse(),
          { path: own, back: 0 },
        ]
      : [],
    marks: marksFor(brief.regime, sun, next),
  };
};

/** How to read a cover, naming only what this one draws. */
export const describeBriefCover = (cover: BriefCover) => {
  const parts = [
    ...(cover.hills.length > 0 ? [`the hills are the week’s 1-month to 10-year rates${cover.hills.length > 1 ? ", with earlier weeks behind them" : ""}`] : []),
    ...(cover.contours.length > 0 ? ["the lines get closer together as funding pressure rises", "the sun or moon is higher when risk appetite is"] : []),
  ];
  const [first, ...rest] = parts;
  if (!first) return "We didn’t store scores or rates for this week. The cover shows only the conditions.";
  const said = first.charAt(0).toUpperCase() + first.slice(1);
  return `Drawn from this week’s record. ${rest.length === 0 ? said : `${[said, ...rest.slice(0, -1)].join(", ")}, and ${rest.at(-1)}`}.`;
};
