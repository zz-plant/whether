import type { SVGProps } from "react";

/**
 * whether.work's own icons (2026-12-22). They replace a stock set, and one rule draws all of
 * them: a line, and where the thing has a part that matters, that part filled. The sun's disc,
 * the bolt under the cloud, the seat already taken in Hiring, the sand that has run through.
 * The filled part is what holds at 16px, where an outline alone turns grey.
 *
 * - One 24 by 24 grid, round caps and joins, one stroke weight, `currentColor` throughout, so
 *   an icon takes the ink of the words beside it in both themes.
 * - Arrows, chevrons, the tick and the cross are lines only: they point, and picture nothing.
 * - Each is one or two paths and no hooks, so an icon renders on the server with no script.
 * - `aria-hidden` unless a caller says otherwise: the words beside an icon carry its meaning.
 */
export type IconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & { size?: number | string; title?: string };
export type Icon = { (props: IconProps): React.JSX.Element; displayName: string };

/** The one stroke weight for icons drawn by the shared pieces and by the host's own icons. */
export const ICON_STROKE_WIDTH = 1.8;

const draw = (displayName: string, line: string | null, filled?: string): Icon => {
  const name = displayName.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
  const Drawn = ({ size = 24, title: _title, className, ...props }: IconProps) => (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={ICON_STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ? `icon icon-${name} ${className}` : `icon icon-${name}`}
      {...props}
    >
      {line ? <path d={line} /> : null}
      {filled ? <path d={filled} fill="currentColor" strokeWidth={0.8} /> : null}
    </svg>
  );
  Drawn.displayName = displayName;
  return Drawn;
};

const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;

/* The four conditions. */
export const Sun = draw("Sun", "M12 1.9v2.3M12 19.8v2.3M1.9 12h2.3M19.8 12h2.3M4.86 4.86l1.63 1.63M17.51 17.51l1.63 1.63M4.86 19.14l1.63-1.63M17.51 6.49l1.63-1.63", dot(12, 12, 4.2));
export const Cloud = draw("Cloud", "M8 9A6.1 6.1 0 0 1 19.5 10.9a4 4 0 0 1-.9 7.4", "M5.7 20.4a3.3 3.3 0 0 1 .1-6.6 4.7 4.7 0 0 1 8.8 1.2 2.75 2.75 0 0 1-.2 5.4z");
export const CloudLightning = draw("CloudLightning", "M6.6 15A4.4 4.4 0 0 1 6 6.6 6.2 6.2 0 0 1 17.8 7.4a3.9 3.9 0 0 1 .3 7.6", "M13.2 10.4 8.4 16.7h3.1l-1 4.9 5-6.6h-3.2z");
export const Snowflake = draw("Snowflake", "M12 2.2v19.6M3.51 7.1l16.98 9.8M3.51 16.9l16.98-9.8M9.6 3.6 12 5.9l2.4-2.3M9.6 20.4l2.4-2.3 2.4 2.3M3.53 9.88l3.19-.93-.79-3.23M18.07 18.28l-.79-3.23 3.19-.93M5.93 18.28l.79-3.23-3.19-.93M20.47 9.88l-3.19-.93.79-3.23", "M12 9.2l2.42 1.4v2.8L12 14.8l-2.42-1.4v-2.8z");

/* The five decision areas. */
export const Users = draw("Users", "M2.6 20.2v-1.3a4.9 4.9 0 0 1 4.9-4.9h3.2a4.9 4.9 0 0 1 4.9 4.9v1.3M18.6 6.2v6.4M15.4 9.4h6.4", dot(9.1, 7.3, 3.4));
export const Route = draw("Route", "M9.4 18.7h7.2a3.5 3.5 0 0 0 0-7H7.4a3.5 3.5 0 0 1 0-7h4.8M20.9 4.7a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z", dot(5.3, 18.7, 2.7));
export const Landmark = draw("Landmark", "M5.8 12.2v5.2M12 12.2v5.2M18.2 12.2v5.2M3 21h18", "M12 2.9 20.8 8.6H3.2z");
export const Wallet = draw("Wallet", "M17.9 7.7V5.6A1.7 1.7 0 0 0 16.2 3.9H5a1.9 1.9 0 0 0 0 3.8h13.8a1.8 1.8 0 0 1 1.8 1.8M3.1 5.8v12.4A1.9 1.9 0 0 0 5 20.1h13.8a1.8 1.8 0 0 0 1.8-1.8", "M16 11.6h5.2v4.6H16a2.3 2.3 0 0 1 0-4.6z");
export const Sprout = draw("Sprout", "M12 20.9V13M6.6 20.9h10.8M11.9 16.3C7 16.3 4 13.7 3.4 8.9c4.3-.1 7.2 1.5 8.3 4.9", "M12.2 12.7c-.1-5.3 2.9-8.4 8.3-8.5.1 5.3-2.9 8.4-8.3 8.5z");

/* Where an area stands against its pause line. */
export const Pause = draw("Pause", null, "M6.6 4.6h3v14.8h-3zM14.4 4.6h3v14.8h-3z");
export const Play = draw("Play", null, "M7.4 4.7v14.6L19.2 12z");
export const CircleDashed = draw("CircleDashed", "M9.1 3.8a8.7 8.7 0 0 1 5.8 0M20.2 9.1a8.7 8.7 0 0 1 0 5.8M14.9 20.2a8.7 8.7 0 0 1-5.8 0M3.8 14.9a8.7 8.7 0 0 1 0-5.8", dot(12, 12, 2.9));

/* Pointers: lines only. */
export const ArrowRight = draw("ArrowRight", "M4 12h15.6M13.4 5.8l6.2 6.2-6.2 6.2");
export const ChevronDown = draw("ChevronDown", "M5.6 9l6.4 6.4L18.4 9");
export const ChevronUp = draw("ChevronUp", "M5.6 15 12 8.6l6.4 6.4");
export const ChevronLeft = draw("ChevronLeft", "M15 5.6 8.6 12l6.4 6.4");
export const ChevronRight = draw("ChevronRight", "M9 5.6l6.4 6.4L9 18.4");
export const CornerRightUp = draw("CornerRightUp", "M4.5 20h6.4a3.4 3.4 0 0 0 3.4-3.4V4.2M8.6 9.9l5.7-5.7L20 9.9");
export const Maximize2 = draw("Maximize2", "M14.4 3.8h5.8v5.8M20.2 3.8l-6.6 6.6M9.6 20.2H3.8v-5.8M3.8 20.2l6.6-6.6");
export const Download = draw("Download", "M12 3.6v11.6M6.8 10.2l5.2 5.2 5.2-5.2M4 20.2h16");
export const Check = draw("Check", "M4.4 12.9l5 5L19.6 6.8");
export const X = draw("X", "M5.8 5.8l12.4 12.4M18.2 5.8 5.8 18.2");
export const Menu = draw("Menu", "M4 6.4h16M4 12h16M4 17.6h9.4");
export const RotateCcw = draw("RotateCcw", "M3.9 4.4v5.2h5.2M4.3 9.6a8.4 8.4 0 1 1-.7 3.6");
export const Loader2 = draw("Loader2", "M12 3.4a8.6 8.6 0 1 1-8.6 8.6");
export const Terminal = draw("Terminal", "M4.2 6l6 6-6 6M12.6 18.4h7.2");

/* Things: a line, and the part that matters filled. */
export const Search = draw("Search", "M17.6 10.4a7.2 7.2 0 1 1-14.4 0 7.2 7.2 0 0 1 14.4 0zM15.7 15.7l5.1 5.1");
export const ZoomIn = draw("ZoomIn", "M17.6 10.4a7.2 7.2 0 1 1-14.4 0 7.2 7.2 0 0 1 14.4 0zM15.7 15.7l5.1 5.1M10.4 7.4v6M7.4 10.4h6");
export const Copy = draw("Copy", "M5.6 15.2h-.3a1.9 1.9 0 0 1-1.9-1.9V5.3a1.9 1.9 0 0 1 1.9-1.9h8a1.9 1.9 0 0 1 1.9 1.9v.3", "M10.7 9h8.2a1.7 1.7 0 0 1 1.7 1.7v8.2a1.7 1.7 0 0 1-1.7 1.7h-8.2A1.7 1.7 0 0 1 9 18.9v-8.2A1.7 1.7 0 0 1 10.7 9z");
export const CopyCheck = draw("CopyCheck", "M5.6 15.2h-.3a1.9 1.9 0 0 1-1.9-1.9V5.3a1.9 1.9 0 0 1 1.9-1.9h8a1.9 1.9 0 0 1 1.9 1.9v.3M10.7 8.8h8.2a1.9 1.9 0 0 1 1.9 1.9v8.2a1.9 1.9 0 0 1-1.9 1.9h-8.2a1.9 1.9 0 0 1-1.9-1.9v-8.2a1.9 1.9 0 0 1 1.9-1.9zM12 15l2 2 3.6-4");
export const Share2 = draw("Share2", "M8 10.9l7.4-4.2M8 13.1l7.4 4.2", dot(5.8, 12, 2.6) + dot(17.8, 5.4, 2.6) + dot(17.8, 18.6, 2.6));
export const Home = draw("Home", "M2.8 11 12 3.4l9.2 7.6M5 9.6v8.9a1.9 1.9 0 0 0 1.9 1.9h10.2a1.9 1.9 0 0 0 1.9-1.9V9.6", "M10 14.2h4v5.9h-4z");
export const LayoutGrid = draw("LayoutGrid", "M14.6 3.8h4.2a1.4 1.4 0 0 1 1.4 1.4v4.2h-5.6zM3.8 14.6h5.6v5.6H5.2a1.4 1.4 0 0 1-1.4-1.4zM14.6 14.6h5.6v4.2a1.4 1.4 0 0 1-1.4 1.4h-4.2z", "M5.2 3.6h4.4v6H3.6V5.2a1.6 1.6 0 0 1 1.6-1.6z");
export const Archive = draw("Archive", "M4.8 11.4v6.9a1.9 1.9 0 0 0 1.9 1.9h10.6a1.9 1.9 0 0 0 1.9-1.9v-6.9M9.8 13.6h4.4", "M4 4.2h16a.8.8 0 0 1 .8.8v3a.8.8 0 0 1-.8.8H4a.8.8 0 0 1-.8-.8V5a.8.8 0 0 1 .8-.8z");
export const BookOpen = draw("BookOpen", "M12 20C9.9 18.3 6.9 17.6 2.8 17.8V4.8C6.9 4.6 9.9 5.3 12 7z", "M14 7.1c1.8-1.4 4.2-2.1 7.2-2.1v12.6c-3 .1-5.4.8-7.2 2.1z");
export const Presentation = draw("Presentation", "M2.8 4h18.4M4.6 4v9.9a1.9 1.9 0 0 0 1.9 1.9h11a1.9 1.9 0 0 0 1.9-1.9V4M8.4 20.6l3.6-4.4 3.6 4.4", "M8.2 9.8h1.8v2.6H8.2zM14 7.2h1.8v5.2H14z");
export const Hourglass = draw("Hourglass", "M5 2.9h14M5 21.1h14M6.8 2.9v2.9c0 3 5.2 4 5.2 6.2 0-2.2 5.2-3.2 5.2-6.2V2.9M6.8 21.1v-2.9c0-3 5.2-4 5.2-6.2 0 2.2 5.2 3.2 5.2 6.2v2.9", "M9 18.8c0-1.8 1.8-2.6 3-3.6 1.2 1 3 1.8 3 3.6z");
export const Moon = draw("Moon", null, "M20.3 14.4A8.7 8.7 0 0 1 9.6 3.7a8.7 8.7 0 1 0 10.7 10.7z");
export const TriangleAlert = draw("TriangleAlert", "M10.4 4.2 2.6 17.6a1.9 1.9 0 0 0 1.6 2.8h15.6a1.9 1.9 0 0 0 1.6-2.8L13.6 4.2a1.9 1.9 0 0 0-3.2 0zM12 9.2v4", dot(12, 16.7, 0.9));
export const ImageIcon = draw("Image", "M5.4 3.8h13.2a1.8 1.8 0 0 1 1.8 1.8v12.8a1.8 1.8 0 0 1-1.8 1.8H5.4a1.8 1.8 0 0 1-1.8-1.8V5.6a1.8 1.8 0 0 1 1.8-1.8z", `M6.6 17.2l4.6-5.4 2.4 2.8 1.4-1.6 2.6 4.2z${dot(15.2, 8.6, 1.3)}`);
export const Calendar = draw("Calendar", "M3.8 11.2v7a1.9 1.9 0 0 0 1.9 1.9h12.6a1.9 1.9 0 0 0 1.9-1.9v-7M8 2.6v2.6M16 2.6v2.6", "M5.7 5.2h12.6a1.9 1.9 0 0 1 1.9 1.9v1.7H3.8V7.1a1.9 1.9 0 0 1 1.9-1.9z");
export const FileText = draw("FileText", "M12.6 3.2H6.8a1.9 1.9 0 0 0-1.9 1.9v13.8a1.9 1.9 0 0 0 1.9 1.9h10.4a1.9 1.9 0 0 0 1.9-1.9v-7.3M8.6 13h5M8.6 16.8h6.8", "M14.6 3.3l4.6 4.9h-4.6z");
export const History = draw("History", "M3.9 4.4v5.2h5.2M4.3 9.6a8.4 8.4 0 1 1-.7 3.6M12 7.8v4.6l3.2 1.9");

/** The × inside the shared close key (`CLOSE_CONTROL_CLASS`), decorative: the key carries the label. */
export const CloseIcon = ({ className = "h-4 w-4", ...props }: IconProps) => <X className={className} {...props} />;
