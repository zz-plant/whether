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

const bee = ({
  x,
  y,
  scale = 1,
  flip = false,
  wings = true,
  bob = false,
  sway = false,
  motion,
}: {
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
  wings?: boolean;
  bob?: boolean;
  sway?: boolean;
  motion: boolean;
}) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
    <g className={motionClass(motion && sway, "sway")}>
      <g className={motionClass(motion && bob, "bob")}>
        <ellipse cx={0} cy={0} rx={18} ry={14} fill={GOLD} />
        <path d="M0 -14 L5 -13.4 Q6.5 0 5 13.4 L0 14 Q1.5 0 0 -14Z" fill={INK} />
        <path d="M9 -12.1 L13 -9.7 Q14.5 0 13 9.7 L9 12.1 Q10.5 0 9 -12.1Z" fill={INK} />
        <path d="M17 -2.2 L25 0 L17 2.2Z" fill={INK} />
        <ellipse cx={0} cy={0} rx={18} ry={14} fill="none" stroke={INK} strokeWidth={2.5} />
        <circle cx={-19} cy={-1} r={9.5} fill={INK} />
        <circle cx={-22} cy={-3.5} r={2.8} fill={PAPER} />
        <circle cx={-22.8} cy={-3.6} r={1.3} fill={INK} />
        <path d="M-23.5 2.6 Q-20.5 5.4 -17.5 2.6" fill="none" stroke={PAPER} strokeWidth={1.6} strokeLinecap="round" />
        <path d="M-22 -9 Q-26 -19 -31 -20" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <path d="M-16.5 -9.5 Q-16.5 -20 -20.5 -23.5" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <circle cx={-31} cy={-20} r={2} fill={INK} />
        <circle cx={-20.5} cy={-23.5} r={2} fill={INK} />
        <g className={motionClass(motion && wings, "wings")}>
          <ellipse cx={-3} cy={-15} rx={7} ry={11} transform="rotate(-20 -3 -15)" fill={PAPER} fillOpacity={0.78} stroke={INK} strokeWidth={2} />
          <ellipse cx={6} cy={-15} rx={7} ry={11} transform="rotate(20 6 -15)" fill={PAPER} fillOpacity={0.78} stroke={INK} strokeWidth={2} />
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
      {bee({ x: 128, y: 172, scale: 1, flip: true, wings: false, sway: true, motion })}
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
          {bee({ x: -17, y: 12, scale: 0.82, wings: false, motion })}
          {bee({ x: 21, y: 15, scale: 0.82, flip: true, wings: false, motion })}
          {bee({ x: 3, y: -12, scale: 0.88, wings: false, motion })}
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
