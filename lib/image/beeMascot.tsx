import type { ReactElement } from "react";
import type { RegimeKey } from "../regimeEngine";
import { REGIME_LABELS } from "../regimePresentation";
import { OG_SKY } from "./ogTheme";

/*
 * The bee (2026-12-08): the site's one mascot, drawn in four poses, one per
 * condition, read from the week's label and nothing else.
 *
 * - Sunny: out foraging far from the hive.
 * - Cloudy: working a flower close to home.
 * - Stormy: back at the hive, guarding the entrance.
 * - Freezing: in the winter cluster on the comb, living off stored honey.
 *
 * Honey is runway; the poses are the guidance in a picture. It is a figure,
 * not a reading, so it stays off the brief, the record and the answer pages,
 * where a number is the point. It appears where a reader has nothing else to
 * look at: the Monday email's header, an empty search, an empty preset list,
 * the 404 and the weekly social card.
 *
 * One drawing serves the site, the social card (satori) and the email header
 * (a PNG drawn from this, `scripts/generate-bee-mascot.tsx`), so it is plain
 * SVG with presentation attributes: satori takes no style objects inside an
 * <svg>. The ground is the condition's day sky from `OG_SKY.light`, the same
 * values as tokens.css, on every theme: the bee is a picture with its own
 * daylight, legible on the dark email and the night card alike.
 *
 * `motion` adds the class hooks app/styles/mascot.css animates. The motion plays
 * once on arrival, under five seconds, and holds still under reduced motion and
 * in screenshot mode; satori and the PNG never get it.
 */

const INK = "#0f1419";
const GOLD = "#e8a81c";
const PAPER = "#ffffff";
const WAX = "#e2b65e";
const LEAF = "#3c7a4a";
const STORM_CLOUD = "#141a33";
const RAIN = "#dfe6f5";
const COMB_PANEL = "#fff8e8";
const COMB_EMPTY = "#f6e2b0";
const COMB_EDGE = "#9a6a12";

/** What each pose shows, for a picture that has to say it in words. */
export const BEE_POSES: Record<RegimeKey, string> = {
  EXPANSION: "A bee out foraging far from the hive",
  DEFENSIVE: "A bee working a flower close to the hive",
  VOLATILE: "A bee back at the hive, guarding the entrance",
  SCARCITY: "Bees in the winter cluster, living off stored honey",
};

/** The pose and the label it stands for, as one accessible name. */
export const beeMascotLabel = (regime: RegimeKey) => `${BEE_POSES[regime]}: ${REGIME_LABELS[regime]} this week`;

/** The width and height the Monday email sets its header bee at; the file is drawn at twice this. */
export const BEE_EMAIL_SIZE = 96;

/** The email header's file for a condition, served from public/. */
export const beeMascotImagePath = (regime: RegimeKey) => `/mascot/bee-${REGIME_LABELS[regime].toLowerCase()}.png`;

type Motion = "wings" | "bob" | "sway" | "drift" | "drift-back" | "rain" | "snow" | "breathe" | "trail";

const motionClass = (on: boolean, name: Motion) => (on ? `bee-motion bee-motion-${name}` : undefined);

/*
 * One bee, facing left unless flipped. Rounder than a real one on purpose: a deep
 * body, a big eye with a glint and a cheek are what read as a character at 96px.
 * `asleep` closes the eye into a contented arc (the winter cluster); `guard` sets a brow over it (the
 * storm). The legs are two short strokes, so it stands on what it lands on.
 */
const CHEEK = "#f2907a";

const bee = ({
  x,
  y,
  scale = 1,
  flip = false,
  wings = true,
  bob = false,
  sway = false,
  asleep = false,
  guard = false,
  motion,
}: {
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
  wings?: boolean;
  bob?: boolean;
  sway?: boolean;
  asleep?: boolean;
  guard?: boolean;
  motion: boolean;
}) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
    <g className={motionClass(motion && sway, "sway")}>
      <g className={motionClass(motion && bob, "bob")}>
        <path d="M-5 13 L-7 19.5 M5 14 L4.5 20" fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
        <ellipse cx={0} cy={0} rx={18} ry={15} fill={GOLD} />
        <path d="M0 -15 L5 -14.4 Q6.6 0 5 14.4 L0 15 Q1.6 0 0 -15Z" fill={INK} />
        <path d="M9 -13 L13 -10.4 Q14.6 0 13 10.4 L9 13 Q10.6 0 9 -13Z" fill={INK} />
        <path d="M17 -2.4 L25.5 0 L17 2.4Z" fill={INK} />
        <ellipse cx={0} cy={0} rx={18} ry={15} fill="none" stroke={INK} strokeWidth={2.5} />
        <circle cx={-18} cy={-1} r={10.8} fill={INK} />
        {asleep ? (
          <path d="M-25.4 -2.2 Q-21.8 -6.6 -18.2 -2.2" fill="none" stroke={PAPER} strokeWidth={1.8} strokeLinecap="round" />
        ) : (
          <>
            <circle cx={-21.6} cy={-3.6} r={3.8} fill={PAPER} />
            <circle cx={-22.5} cy={-3.4} r={2} fill={INK} />
            <circle cx={-21.7} cy={-4.3} r={0.75} fill={PAPER} />
          </>
        )}
        {guard ? <path d="M-26.8 -5.6 L-17.6 -8.8" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" /> : null}
        <circle cx={-15.4} cy={2.8} r={2.2} fill={CHEEK} />
        <path d="M-25 2.6 Q-22 5.6 -19 2.8" fill="none" stroke={PAPER} strokeWidth={1.6} strokeLinecap="round" />
        <path d="M-22 -10.4 Q-26 -20 -31 -21" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <path d="M-16 -11.2 Q-16.5 -21 -20.5 -24.5" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <circle cx={-31} cy={-21} r={2.2} fill={INK} />
        <circle cx={-20.5} cy={-24.5} r={2.2} fill={INK} />
        <g className={motionClass(motion && wings, "wings")}>
          <ellipse cx={-2.5} cy={-16.5} rx={7.5} ry={11.5} transform="rotate(-22 -2.5 -16.5)" fill={PAPER} fillOpacity={0.78} stroke={INK} strokeWidth={2} />
          <ellipse cx={7} cy={-16} rx={7} ry={11} transform="rotate(20 7 -16)" fill={PAPER} fillOpacity={0.78} stroke={INK} strokeWidth={2} />
        </g>
      </g>
    </g>
  </g>
);

const hive = ({ x, y, scale }: { x: number; y: number; scale: number }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M-26 30 Q-29 -8 0 -22 Q29 -8 26 30Z" fill={WAX} stroke={INK} strokeWidth={2.5} />
    <path d="M-27.5 18 Q0 23 27.5 18" fill="none" stroke={INK} strokeWidth={1.8} />
    <path d="M-26 6 Q0 11 26 6" fill="none" stroke={INK} strokeWidth={1.8} />
    <path d="M-20 -6 Q0 -1 20 -6" fill="none" stroke={INK} strokeWidth={1.8} />
    <path d="M-8 30 Q0 19 8 30Z" fill={INK} />
    <rect x={-33} y={29} width={66} height={6} rx={2} fill={INK} />
  </g>
);

const PETALS = [0, 1, 2, 3, 4].map((k) => {
  const angle = ((k * 72 - 90) * Math.PI) / 180;
  return { cx: Math.round(7 * Math.cos(angle) * 10) / 10, cy: Math.round(7 * Math.sin(angle) * 10) / 10 };
});

const flower = ({ x, y, scale, stem }: { x: number; y: number; scale: number; stem: number }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d={`M0 0 Q3 ${stem * 0.5} 0 ${stem}`} fill="none" stroke={LEAF} strokeWidth={2.5} strokeLinecap="round" />
    <path d={`M1 ${stem * 0.55} Q10 ${stem * 0.4} 12 ${stem * 0.3} Q4 ${stem * 0.35} 1 ${stem * 0.55}Z`} fill={LEAF} />
    {PETALS.map((petal) => (
      <circle key={`${petal.cx},${petal.cy}`} cx={petal.cx} cy={petal.cy} r={5.5} fill={PAPER} stroke={INK} strokeWidth={1.6} />
    ))}
    <circle cx={0} cy={0} r={4.2} fill={GOLD} stroke={INK} strokeWidth={1.6} />
  </g>
);

const cloud = ({
  x,
  y,
  scale,
  fill = PAPER,
  opacity = 0.85,
  className,
}: {
  x: number;
  y: number;
  scale: number;
  fill?: string;
  opacity?: number;
  className?: string;
}) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <g className={className}>
      <ellipse cx={0} cy={0} rx={22} ry={12} fill={fill} fillOpacity={opacity} />
      <ellipse cx={-14} cy={3} rx={14} ry={9} fill={fill} fillOpacity={opacity} />
      <ellipse cx={15} cy={4} rx={13} ry={8} fill={fill} fillOpacity={opacity} />
      <ellipse cx={2} cy={-8} rx={13} ry={10} fill={fill} fillOpacity={opacity} />
    </g>
  </g>
);

const RAIN_DROPS = Array.from({ length: 14 * 10 }, (_, index) => {
  const column = Math.floor(index / 10);
  const row = index % 10;
  const x = column * 15 + (row % 2) * 7;
  const y = -24 + row * 24;
  return { x, y };
});

const rain = ({ motion }: { motion: boolean }) => (
  <g stroke={RAIN} strokeWidth={1.6} strokeOpacity={0.55} strokeLinecap="round" className={motionClass(motion, "rain")}>
    {RAIN_DROPS.map(({ x, y }) => (
      <line key={`${x},${y}`} x1={x} y1={y} x2={x - 4} y2={y + 10} />
    ))}
  </g>
);

const SNOW_POINTS = [[14, 6], [52, 22], [88, 2], [126, 30], [164, 12], [190, 34], [30, 32], [108, 18], [70, 36], [150, 0]] as const;
const SNOW_FLAKES = Array.from({ length: 6 }, (_, row) => SNOW_POINTS.map(([x, y]) => ({ x, y: y - 40 + row * 40 }))).flat();

const snow = ({ motion }: { motion: boolean }) => (
  <g fill={PAPER} fillOpacity={0.95} className={motionClass(motion, "snow")}>
    {SNOW_FLAKES.map(({ x, y }) => (
      <circle key={`${x},${y}`} cx={x} cy={y} r={1.8} />
    ))}
  </g>
);

const ground = ({ color = INK, opacity = 0.25, y = 190 }: { color?: string; opacity?: number; y?: number }) => (
  <path d={`M0 ${y} Q100 ${y - 6} 200 ${y}`} fill="none" stroke={color} strokeWidth={2} strokeOpacity={opacity} />
);

/*
 * The winter comb, close up: fewer, bigger cells than a whole frame, so the cluster reads at
 * 72px. The cells nearest the cluster are empty wax (the honey they have eaten through), so
 * the bees stand on pale cells and not on gold the same colour as their bodies.
 */
const COMB_RADIUS = 11;
const COMB_CENTER = { x: 100, y: 106 };
const COMB_CELLS = Array.from({ length: 7 * 7 }, (_, index) => {
  const row = Math.floor(index / 7);
  const column = index % 7;
  const dx = Math.sqrt(3) * COMB_RADIUS;
  const cx = 38 + column * dx + (row % 2 ? dx / 2 : 0);
  const cy = 56 + row * 1.5 * COMB_RADIUS;
  const points = [0, 1, 2, 3, 4, 5]
    .map((k) => {
      const angle = ((60 * k + 30) * Math.PI) / 180;
      return `${(cx + COMB_RADIUS * Math.cos(angle)).toFixed(1)},${(cy + COMB_RADIUS * Math.sin(angle)).toFixed(1)}`;
    })
    .join(" ");
  const eaten = Math.hypot((cx - COMB_CENTER.x) * 0.85, cy - COMB_CENTER.y) < 44;
  return { points, honey: !eaten && (row * 7 + column) % 5 !== 2, inside: cx <= 160 };
}).filter((cell) => cell.inside);

const scenes: Record<RegimeKey, (motion: boolean) => ReactElement> = {
  EXPANSION: (motion) => (
    <>
      <circle cx={38} cy={40} r={24} fill={PAPER} fillOpacity={0.35} />
      {ground({})}
      {hive({ x: 34, y: 160, scale: 0.62 })}
      <path
        d="M46 150 Q70 70 136 78"
        fill="none"
        stroke={INK}
        strokeWidth={2}
        strokeOpacity={0.45}
        strokeDasharray="2 7"
        strokeLinecap="round"
        className={motionClass(motion, "trail")}
      />
      {flower({ x: 162, y: 172, scale: 0.55, stem: 30 })}
      {flower({ x: 182, y: 178, scale: 0.45, stem: 22 })}
      {bee({ x: 150, y: 70, scale: 0.95, flip: true, bob: true, motion })}
    </>
  ),
  DEFENSIVE: (motion) => (
    <>
      {cloud({ x: 52, y: 46, scale: 1.1, className: motionClass(motion, "drift") })}
      {cloud({ x: 150, y: 30, scale: 0.8, className: motionClass(motion, "drift-back") })}
      {ground({})}
      {hive({ x: 54, y: 155, scale: 0.95 })}
      {flower({ x: 132, y: 140, scale: 1.15, stem: 44 })}
      {bee({ x: 132, y: 112, scale: 0.85, bob: true, motion })}
    </>
  ),
  VOLATILE: (motion) => (
    <>
      {cloud({ x: 70, y: 26, scale: 1.6, fill: STORM_CLOUD, opacity: 0.9 })}
      {cloud({ x: 160, y: 18, scale: 1.3, fill: STORM_CLOUD, opacity: 0.9 })}
      {rain({ motion })}
      {ground({ color: "#eef2f9", opacity: 0.35, y: 192 })}
      {hive({ x: 92, y: 140, scale: 1.45 })}
      {bee({ x: 128, y: 171, scale: 1, flip: true, wings: false, sway: true, guard: true, motion })}
    </>
  ),
  SCARCITY: (motion) => (
    <>
      {snow({ motion })}
      <rect x={26} y={44} width={148} height={128} rx={14} fill={COMB_PANEL} stroke={INK} strokeWidth={2.5} />
      {COMB_CELLS.map((cell) => (
        <polygon key={cell.points} points={cell.points} fill={cell.honey ? GOLD : COMB_EMPTY} stroke={COMB_EDGE} strokeWidth={1.3} />
      ))}
      <rect x={26} y={44} width={148} height={128} rx={14} fill="none" stroke={INK} strokeWidth={2.5} />
      <g transform="translate(100 110)">
        <g className={motionClass(motion, "breathe")}>
          {bee({ x: -17, y: 12, scale: 0.82, wings: false, asleep: true, motion })}
          {bee({ x: 21, y: 15, scale: 0.82, flip: true, wings: false, asleep: true, motion })}
          {bee({ x: 3, y: -12, scale: 0.88, wings: false, asleep: true, motion })}
        </g>
      </g>
      <path d="M26 186 Q100 178 174 186" fill="none" stroke={INK} strokeWidth={2} strokeOpacity={0.25} />
    </>
  ),
};

/**
 * The bee in this week's pose, on its sky. `size` is the drawn width and height in
 * px; `radius` the corner of the sky at that size. `label` overrides the accessible
 * name; pass `decorative` where the words beside it already say the condition.
 */
export const BeeScene = ({
  regime,
  size = 160,
  radius = 14,
  motion = false,
  decorative = false,
  label,
}: {
  regime: RegimeKey;
  size?: number;
  radius?: number;
  motion?: boolean;
  decorative?: boolean;
  label?: string;
}): ReactElement => {
  const sky = OG_SKY.light[regime];
  const skyId = `bee-sky-${regime.toLowerCase()}`;
  const corner = Math.round(((radius * 200) / size) * 10) / 10;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      xmlns="http://www.w3.org/2000/svg"
      className={motion ? "bee-mascot" : undefined}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label ?? beeMascotLabel(regime) })}
    >
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky.top} />
          <stop offset="1" stopColor={sky.base} />
        </linearGradient>
        <clipPath id={`${skyId}-clip`}>
          <rect width={200} height={200} rx={corner} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${skyId}-clip)`}>
        <rect width={200} height={200} fill={`url(#${skyId})`} />
        {scenes[regime](motion)}
      </g>
    </svg>
  );
};
