"use client";

import { useId, type ReactNode } from "react";
import { cn } from "./cn";

/**
 * The one segmented control.
 *
 * Three of these shipped, drawn to look the same and built three different
 * ways. On the home brief a reader met all three within one scroll:
 *
 * | Control | Container | ARIA | Keyboard | History |
 * | --- | --- | --- | --- | --- |
 * | Cadence  | `fieldset` | `aria-current` | arrows | `router.replace` |
 * | Stage    | `div`      | `role="tablist"` + `aria-selected` | arrows, Home/End | `router.push` |
 * | Runway   | `fieldset` | `aria-pressed` | none | local only |
 *
 * So two controls that look identical disagreed about what Back means, one of
 * them promised a tab relationship it has no panel for, and the third offered
 * no keyboard movement at all. Each choice had a comment defending it in
 * isolation and none of them could see the other two.
 *
 * What they all are is "pick one of these, and the page shows you that one" —
 * a radio group. Not a tablist: that pattern promises `tabpanel` children, and
 * a screen reader announcing "tab, 1 of 4" over a control that re-renders a
 * page is describing something that is not there. Not `aria-current` either,
 * which marks the current item *within a set of links*.
 *
 * **Real `<input type="radio">`, not `role="radio"` on a button.** Two of the
 * three hand-rolled their own roving tabindex and arrow keys, and the third
 * simply had none. A native radio group is already the whole pattern — arrows
 * move and select, Home and End reach the ends, the group is one tab stop,
 * and it survives a stylesheet failing to load — so the keyboard handler these
 * controls kept reimplementing, inconsistently, is deleted rather than shared.
 * The input carries the semantics and the `<span>` beside it carries the paint.
 *
 * Selection is a callback. The URL, the cookie and the local-state variants
 * differ in what they do with a choice, not in how a choice is made, and
 * pushing that difference down here is what let the three drift.
 */

export type SegmentedOption<Key extends string> = {
  key: Key;
  label: string;
  /**
   * Secondary text. In the "segmented" strip it follows the label above `sm`
   * and hides on a phone; in "choices" it is the option's second line at every
   * width, because there it carries the answer rather than a gloss — on the
   * decision picker, the area's state badge, which brings its own ink.
   */
  sublabel?: ReactNode;
  /** A decorative glyph before the label (`aria-hidden`; the label still names the option). */
  icon?: ReactNode;
  /** Native tooltip for the option. */
  title?: string;
  /**
   * Off the scale an `ordinal` control draws: set after a gap, with no tick. Bootstrapped is
   * not a stage after Series B+, so it does not sit on the Seed → Series B+ rule.
   */
  apart?: boolean;
};

type SegmentedControlProps<Key extends string> = {
  options: readonly SegmentedOption<Key>[];
  /** The selected key. `undefined` renders the group with nothing selected. */
  value: Key | undefined;
  onSelect: (key: Key) => void;
  /** Names the group for assistive tech. Required — an unlabelled radio group
   *  announces four choices and no question. */
  ariaLabel: string;
  /** Called on hover and focus, for a control whose selection navigates. */
  onPrefetch?: (key: Key) => void;
  /**
   * "segmented" (default): one strip, for two to four short options.
   * "choices": each option framed on its own, for a longer list that wraps.
   * Five decisions in one strip wrapped onto two rows inside a single box, and
   * with nothing selected the row read as a line of plain text, not as five
   * things to press.
   */
  layout?: "segmented" | "choices";
  /**
   * The options are points on one ordered scale (runway bands, funded stages): engrave a rule
   * along the foot of the track with a tick under each key and a pointer under the chosen one.
   */
  ordinal?: boolean;
  /**
   * Set the sublabel under the label at every width, rather than after it from `sm` up. For a
   * strip whose sublabels say what each choice changes, which wrapped mid-phrase beside the label.
   */
  stackSublabel?: boolean;
  /**
   * The choice is made and the page has not answered yet: `aria-busy` on the group, and the
   * chosen lamp breathes until it does (controls.css). For a control whose selection waits
   * on a navigation.
   */
  busy?: boolean;
  /**
   * The group may be left with nothing chosen: pressing the chosen option again (a click, or
   * Space on it) clears it, and the legend says so. For a choice that is optional, like the
   * runway band an investor update may carry. Arrows still move and select as in any radio
   * group, so only a press on the option already chosen clears.
   */
  onClear?: () => void;
  className?: string;
};

/* The paint is on the classes in app/styles/controls.css (§XXVI): the track is
   a recessed well, each option a key that stands proud when chosen, lights its
   lamp, and sinks while pressed. Utilities here only lay the parts out. */
const CONTAINER = {
  segmented: "weather-segment-track inline-flex flex-wrap items-stretch gap-0.5",
  /* A grid that fills the row: every option the same width, five across where
     they fit, two on a phone with an odd last one spanning the row (`even`,
     because the legend is the group's first child: `odd` stretched the last of
     four or six and left a hole beside the one before it). As a
     wrapping flex row the cards stopped two-thirds of the way across and left
     a one-card orphan under the pair. */
  choices:
    "grid grid-cols-2 gap-2 sm:[grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))] max-sm:[&>*:nth-child(even):last-child]:col-span-2",
} as const;

/* 44px on touch, dropping to 36px only for a fine pointer (controls.css).
   The focus ring is drawn on the painted span from the input's own
   `:focus-visible`, so keyboard focus stays visible with the input clipped.
   Hover, checked and pressed are `.peer:*` rules in controls.css: the radio is
   stretched over the option, so the pointer is always over the input. */
const OPTION_BASE =
  "weather-segment-option flex min-h-[44px] min-w-[2.75rem] cursor-pointer items-center justify-center gap-1.5 px-3 py-1.5 text-fluid-nano font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-400";

const OPTION = {
  segmented: OPTION_BASE,
  choices: cn(OPTION_BASE, "w-full justify-start"),
} as const;

const Lamp = () => <span className="weather-segment-lamp" aria-hidden="true" />;

export function SegmentedControl<Key extends string>({
  options,
  value,
  onSelect,
  ariaLabel,
  onPrefetch,
  layout = "segmented",
  ordinal = false,
  stackSublabel = false,
  busy = false,
  onClear,
  className,
}: SegmentedControlProps<Key>) {
  /* One name per rendered group. The home brief mounts three of these, and a
     shared name would make twelve options into one group — picking a stage
     would clear the cadence. */
  const groupName = useId();

  return (
    <fieldset
      className={className ? `${CONTAINER[layout]} ${className}` : CONTAINER[layout]}
      data-ordinal={ordinal ? "" : undefined}
      aria-busy={busy || undefined}
    >
      <legend className="sr-only">
        {ariaLabel}
        {onClear ? <span>. Press the chosen option again to clear it.</span> : null}
      </legend>
      {options.map((option) => (
        <label
          key={option.key}
          title={option.title}
          className={cn("relative inline-flex", ordinal && "flex-col", option.apart && "weather-segment-apart")}
        >
          <input
            type="radio"
            name={groupName}
            value={option.key}
            checked={option.key === value}
            onChange={() => onSelect(option.key)}
            /* A press on a radio that is already checked fires click and no change. An arrow
               key checks the next radio before its click, so `value` still names the old one
               and nothing clears. */
            onClick={onClear && option.key === value ? onClear : undefined}
            onFocus={onPrefetch ? () => onPrefetch(option.key) : undefined}
            /* The input is stretched over the whole option, so hover, touch and
               focus all land on it and the prefetch hooks stay on the interactive
               element rather than on the label wrapping it. A phone never hovers,
               so pointerdown/touchstart start the prefetch on the tap itself. */
            onMouseEnter={onPrefetch ? () => onPrefetch(option.key) : undefined}
            onPointerDown={onPrefetch ? () => onPrefetch(option.key) : undefined}
            onTouchStart={onPrefetch ? () => onPrefetch(option.key) : undefined}
            className="peer absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
          />
          <span className={OPTION[layout]} data-layout={layout}>
            <Lamp />
            {(layout === "choices" || stackSublabel) && option.sublabel ? (
              <span className="flex flex-col items-start text-left leading-tight">
                <span className="inline-flex items-center gap-1.5">
                  {option.icon}
                  {option.label}
                </span>
                <span className="mt-0.5 text-fluid-nano font-normal text-slate-400">{option.sublabel}</span>
              </span>
            ) : (
              <>
                {option.icon ? <span className="mr-1.5 inline-flex">{option.icon}</span> : null}
                {/* The name stays on one line; the sublabel beside it wraps. "Series A"
                    broke after "Series" once the default's sublabel said so. */}
                <span className="whitespace-nowrap">{option.label}</span>
                {option.sublabel ? (
                  /* `text-slate-400`, not `opacity-60` on the inherited ink
                     (2026-11-02): 60% over the track's ground measured 3.5:1 in
                     the dark theme and 2.53:1 in the light one, under the 4.5:1
                     a 12.8px label needs. The muted role is 7.1:1 and 6.2:1. */
                  <span className="ml-1 hidden font-normal text-slate-400 sm:inline">· {option.sublabel}</span>
                ) : null}
              </>
            )}
          </span>
          {ordinal && !option.apart ? <span className="weather-segment-scale" aria-hidden="true" /> : null}
        </label>
      ))}
    </fieldset>
  );
}

/**
 * A segmented control with its visible name before it, on one wrapping row. The stage and
 * runway selectors, the share page's runway band and the image pickers each wrote this row
 * by hand: an eyebrow with a gap, then the control. The legend still names the group for a
 * screen reader (`ariaLabel`), so the visible name may be shorter ("Stage" over "Company
 * stage"). Anything after the control (a note under it) is `children`, on the same row
 * container so it can take the full width.
 */
export function LabeledSegmentedControl<Key extends string>({
  label,
  labelClassName,
  rowClassName,
  children,
  ...control
}: SegmentedControlProps<Key> & {
  label: ReactNode;
  labelClassName?: string;
  /** Classes for the row; `className` goes to the control, as on `SegmentedControl`. */
  rowClassName?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", rowClassName)}>
      <span className={cn("type-eyebrow mr-1", labelClassName)}>{label}</span>
      <SegmentedControl {...control} />
      {children}
    </div>
  );
}
