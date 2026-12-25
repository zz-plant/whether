"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { DEFAULT_OPERATOR_STAGE, operatorStageLabel, type OperatorStage } from "../../lib/report/company/operatorStage";
import { parseBriefImageVariant, type BriefImageLayout, type BriefImageTheme } from "../../lib/image/briefImageTemplate";
import { buildSupportedImageBriefSearchParams } from "../../lib/report/home/imageBriefSearchParams";
import { useOperatorStage } from "../components/useOperatorStage";
import { locationSearchSource, useBrowserSource } from "../components/browserSource";
import { ActionLink, PlainActionLink } from "../components/ui/actionLink";
import { Fold } from "../components/ui/fold";
import { LabeledSegmentedControl, type SegmentedOption } from "../components/ui/segmentedControl";
import { CopyMeetingSlideButton } from "../components/CopyMeetingSlideButton";
import { CopyImageCardButton } from "../components/CopyImageCardButton";
import { warmAsset } from "../components/assetWarmup";
import { SharePortraitCardButton } from "./sharePortraitCardButton";

/**
 * The week as a file: the board slide and the picture.
 *
 * Each is drawn where the reader who needs it already is. The slide is the board's
 * version of the week, so it opens when they say it is for their board; the picture
 * sits beside the Slack post and the social posts it is attached to. Until 2026-12-22
 * both were cards in a section of their own under the text formats, so a reader sending
 * a board slide chose "Slide text" from one list and found the slide itself further down.
 *
 * The slide's three files draw one payload at one geometry (`lib/export/boardSlideDeck.ts`,
 * `lib/export/meetingSlideExport.ts`), so there is one drawing over three buttons. The
 * SVG is written by hand rather than rasterized, so it opens in Figma or Keynote as
 * editable vector.
 *
 * `layout=` and `theme=` on the picture's route reflow the same payload rather than
 * cropping it (`lib/image/briefImageTemplate.tsx`). The pickers rewrite every link and
 * the copy button with the choice, so what leaves the page is the picture on it. The
 * default options stay out of the link: the route falls back to them.
 *
 * Every file is a plain anchor, not a router link: the router fetches a link's page ahead
 * as it scrolls into view, and for these that was a second render of the file per reader.
 *
 * Both routes answer with `s-maxage=3600`, so the edge renders each at most once an hour
 * however many readers look. Each image carries its intrinsic size, so its box is
 * reserved before it arrives. `unoptimized`: the worker's optimizer resizes static
 * assets, and these are rendered by routes; the slide is SVG besides.
 */

const boardSlideFile = (stage: OperatorStage, format: "pptx" | "pdf") =>
  `/api/export/board-slide?format=${format}&stage=${stage}`;
const boardSlidePicture = (stage: OperatorStage) => `/api/image/slide?stage=${stage}`;

/** The picture's address for a stage, a shape and a theme, with the brief context the reader arrived with. */
export const buildBriefPictureHref = (
  stage: OperatorStage,
  /** The brief context in the address, normalized to the keys the card route reads. */
  source: { get(name: string): string | null },
  layout: BriefImageLayout = "standard",
  theme: BriefImageTheme = "light",
): string => {
  const params = buildSupportedImageBriefSearchParams(source);
  /* The stage set on this page wins over a stale `stage=` in the arrival link:
     it is the same choice the slide is drawn for. */
  params.set("stage", stage);
  if (layout !== "standard") params.set("layout", layout);
  if (theme !== "light") params.set("theme", theme);
  return `/api/image/brief?${params.toString()}`;
};

/* Fetched on the way to the press, so the file is ready when it lands. */
const warmOn = (href: string) => ({
  onPointerEnter: () => warmAsset(href),
  onPointerDown: () => warmAsset(href),
  onFocus: () => warmAsset(href),
});

const useSlideStage = () => {
  const { stage } = useOperatorStage();
  return { stage: stage ?? DEFAULT_OPERATOR_STAGE, chosen: stage !== null };
};

/** The board slide's one leading action, in the place every text version has its copy button. */
export function BoardSlidePrimaryAction() {
  const { stage } = useSlideStage();
  const href = boardSlideFile(stage, "pptx");
  return (
    <PlainActionLink href={href} variant="primary" download="" {...warmOn(href)}>
      Download PPTX
    </PlainActionLink>
  );
}

export function BoardSlideVersion() {
  const { stage, chosen } = useSlideStage();
  const files = [
    {
      href: boardSlideFile(stage, "pdf"),
      label: "Download PDF",
      use: "One page, for a pre-read that goes out by email or gets opened on a phone.",
      download: true,
    },
    {
      href: boardSlidePicture(stage),
      label: "Open SVG",
      use: "Stays sharp at projector size, and every label is still editable text in Figma or Keynote.",
      download: false,
    },
  ];
  return (
    <div className="weather-sidebar items-start gap-6 [--aside:18rem] [--main-min:58%]" data-share-file="board-slide">
      <div className="overflow-hidden rounded-md border border-[color:var(--border-default)] bg-[var(--bg-nested)]">
        <Image
          src={boardSlidePicture(stage)}
          width={1200}
          height={675}
          alt="This week's board slide: the guidance, its pause line and what would change it, with both scores under them."
          unoptimized
          loading="lazy"
          className="h-auto w-full"
        />
      </div>
      <div className="space-y-4">
        <p className="text-fluid-sm leading-relaxed text-slate-300">
          {`Drawn for a ${operatorStageLabel(stage)} company${chosen ? ", the stage you picked." : "."} `}
          <ActionLink href="/" variant="inline">{chosen ? "Change it on the brief" : "Pick your own stage on the brief"}</ActionLink>
        </p>
        <ul className="space-y-3">
          {files.map((file) => (
            <li key={file.label} className="space-y-1">
              {/* A file is served as an attachment, so it lands in the download tray from this
                  tab; the drawing opens in a new one. */}
              <PlainActionLink
                href={file.href}
                variant="ghost"
                {...warmOn(file.href)}
                {...(file.download ? { download: "" } : { target: "_blank", rel: "noreferrer" })}
              >
                {file.label}
              </PlainActionLink>
              <p className="text-xs leading-relaxed text-slate-400">{file.use}</p>
            </li>
          ))}
          <li className="space-y-1">
            <CopyMeetingSlideButton />
            <p className="text-xs leading-relaxed text-slate-400">
              The same slide as formatted text, for Notion, Keynote or Google Slides.
            </p>
          </li>
        </ul>
      </div>
    </div>
  );
}

const PICTURE_SHAPES: readonly SegmentedOption<BriefImageLayout>[] = [
  { key: "standard", label: "Standard" },
  { key: "landscape", label: "Landscape" },
  { key: "square", label: "Square" },
  { key: "portrait", label: "Portrait" },
];

const PICTURE_THEMES: readonly SegmentedOption<BriefImageTheme>[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
];

/** The week as a PNG, beside the posts it is attached to. */
export function BriefPicture() {
  const { stage } = useOperatorStage();
  /* The brief context rides in the address the visitor arrived with; empty
     until hydration, like every browser value this page reads. */
  const search = useBrowserSource(locationSearchSource);
  const source = useMemo(() => new URLSearchParams(search), [search]);
  const [layout, setLayout] = useState<BriefImageLayout>("standard");
  const [theme, setTheme] = useState<BriefImageTheme>("light");
  const { width, height } = parseBriefImageVariant(new URLSearchParams({ layout, theme }));
  const href = buildBriefPictureHref(stage ?? DEFAULT_OPERATOR_STAGE, source, layout, theme);
  return (
    <section className="space-y-3" aria-labelledby="share-picture-heading" data-share-file="picture">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 id="share-picture-heading" className="text-sm font-semibold text-slate-100">A picture to go with it</h4>
        <p className="text-fluid-nano font-medium tabular-nums text-slate-400">{`PNG · ${width}×${height}`}</p>
      </div>
      {/* One 3:2 frame whatever the shape, so choosing a tall one does not push the buttons down. */}
      <div className="flex aspect-[3/2] items-center justify-center overflow-hidden rounded-md border border-[color:var(--border-default)] bg-[var(--bg-nested)]">
        <Image
          src={href}
          width={width}
          height={height}
          alt="This week's brief card: the guidance and both scores."
          unoptimized
          loading="lazy"
          className="h-full w-full object-contain"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <CopyImageCardButton imagePath={href} />
        {/* The route sends no Content-Disposition, so the anchor's `download` is what makes it save. */}
        <PlainActionLink href={href} variant="ghost" download="whether-brief.png" {...warmOn(href)}>
          Download PNG
        </PlainActionLink>
        <SharePortraitCardButton />
      </div>
      {/* The standard light picture fits every place on this page, so the choice is one press
          behind it rather than six keys beside it. */}
      <Fold summaryClassName="w-fit text-fluid-sm font-medium text-slate-300" summary="Another shape or theme">
        <div className="space-y-3 pt-3">
          <LabeledSegmentedControl label="Shape" ariaLabel="Picture shape" options={PICTURE_SHAPES} value={layout} onSelect={setLayout} />
          <LabeledSegmentedControl label="Theme" ariaLabel="Picture theme" options={PICTURE_THEMES} value={theme} onSelect={setTheme} />
          <p>
            <PlainActionLink href={href} variant="inline" target="_blank" rel="noreferrer">
              Open it full size
            </PlainActionLink>
          </p>
        </div>
      </Fold>
    </section>
  );
}
