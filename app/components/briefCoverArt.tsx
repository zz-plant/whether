import { COVER_HEIGHT, COVER_WIDTH, type BriefCover } from "../../lib/report/brief/briefCover";

/**
 * A published brief's artwork (`lib/report/brief/briefCover.ts`, `app/styles/brief-cover.css`). It
 * takes its colors from the `data-regime` around it, so it is a night sky after dark, and it is
 * drawn on the server with no script.
 */
export function BriefCoverArt({ cover, small = false }: { cover: BriefCover; small?: boolean }) {
  /* At a thumbnail's size the falling marks are noise and only every other line can be told apart. */
  const contours = small ? cover.contours.filter((_, index) => index % 2 === 0) : cover.contours;
  const marks = small ? cover.marks.filter((mark, index) => mark.kind === "ray" || index % 3 === 0) : cover.marks;
  return (
    <svg className="brief-cover-art" data-small={small || undefined} viewBox={`0 0 ${COVER_WIDTH} ${COVER_HEIGHT}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g className="brief-cover-contours">{contours.map((path) => <path key={path} d={path} />)}</g>
      <circle className="brief-cover-sun" cx={cover.sun.x} cy={cover.sun.y} r={small ? cover.sun.r * 1.3 : cover.sun.r} />
      {marks.map((mark) => <path key={mark.path} className="brief-cover-mark" data-mark={mark.kind} d={mark.path} opacity={mark.opacity} />)}
      {cover.hills.map((hill) => <path key={hill.path} className="brief-cover-hill" data-back={hill.back} d={hill.path} />)}
    </svg>
  );
}
