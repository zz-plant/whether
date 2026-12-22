import Link from "next/link";
import type { CSSProperties } from "react";

/**
 * An index of short names, as link tiles on one ruled sheet: the companies, the roles. Both
 * were underlined words in columns on the bare ground (until 2026-12-22), fifty of them on
 * /companies, with a hit area widened by hand because the words were the targets.
 */
export function LinkTileList({
  links,
  minWidth,
}: {
  links: ReadonlyArray<{ href: string; label: string; note?: string }>;
  /** The narrowest a tile gets before the grid drops a column. */
  minWidth: string;
}) {
  const columns: CSSProperties & { "--tile-min": string } = { "--tile-min": minWidth };
  return (
    <ul className="weather-tile-list" style={columns}>
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href}>
            <span>{link.label}</span>
            {link.note ? <span className="text-xs text-[var(--app-text-muted)]">{link.note}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
