/**
 * Export static permanent redirects from `next.config.js` into Cloudflare Bulk Redirects CSV format.
 *
 * Cloudflare Bulk Redirects run at the edge before the Worker is invoked, saving Worker CPU and
 * latency for legacy aliases. Conditional (`has`) and parameterized mid-path/regex rules cannot be
 * represented in Bulk Redirects CSV and remain in `next.config.js` (reported as `skipped`).
 *
 * Usage:
 *   bun scripts/export-bulk-redirects.ts [--origin https://whether.work] [--out artifacts/bulk-redirects.csv]
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

export type NextRedirectEntry = {
  source: string;
  destination: string;
  permanent?: boolean;
  statusCode?: number;
  has?: Array<{ type: string; key: string }>;
};

export type BulkRedirectExportResult = {
  csv: string;
  exportedCount: number;
  skipped: NextRedirectEntry[];
};

const CSV_HEADER =
  "source_url,target_url,status_code,preserve_query_string,include_subdomains,subpath_matching,preserve_path_suffix";

const escapeCsvField = (value: string): string =>
  /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

const normalizeOrigin = (origin: string): string => origin.replace(/\/+$/, "");

const toAbsoluteUrl = (origin: string, pathOrUrl: string): string => {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${origin}${normalizedPath}`;
};

const WILDCARD_SUFFIX = "/:path*";

/**
 * Converts Next.js redirect entries into Cloudflare Bulk Redirects CSV rows.
 */
export function buildBulkRedirectsCsv(
  entries: readonly NextRedirectEntry[],
  options: { origin?: string } = {},
): BulkRedirectExportResult {
  const origin = normalizeOrigin(options.origin ?? "https://whether.work");
  const rows: string[] = [CSV_HEADER];
  const skipped: NextRedirectEntry[] = [];

  for (const entry of entries) {
    if (entry.has && entry.has.length > 0) {
      skipped.push(entry);
      continue;
    }

    const statusCode = entry.statusCode ?? (entry.permanent === false ? 307 : 308);
    const isWildcardSource = entry.source.endsWith(WILDCARD_SUFFIX);
    const baseSource = isWildcardSource ? entry.source.slice(0, -WILDCARD_SUFFIX.length) : entry.source;
    const isWildcardDest = entry.destination.endsWith(WILDCARD_SUFFIX);
    const baseDest = isWildcardDest ? entry.destination.slice(0, -WILDCARD_SUFFIX.length) : entry.destination;

    // Mid-path parameters (e.g. `:company`, `:stage`) or regex patterns stay in Worker/Next routing.
    if (baseSource.includes(":") || baseDest.includes(":") || baseSource.includes("(") || baseDest.includes("(")) {
      skipped.push(entry);
      continue;
    }

    const sourceUrl = toAbsoluteUrl(origin, baseSource || "/");
    const targetUrl = toAbsoluteUrl(origin, baseDest || "/");
    const subpathMatching = isWildcardSource ? "TRUE" : "FALSE";
    const preservePathSuffix = isWildcardSource && isWildcardDest ? "TRUE" : "FALSE";

    rows.push(
      [
        sourceUrl,
        targetUrl,
        String(statusCode),
        "TRUE",
        "FALSE",
        subpathMatching,
        preservePathSuffix,
      ]
        .map(escapeCsvField)
        .join(","),
    );
  }

  return {
    csv: `${rows.join("\n")}\n`,
    exportedCount: rows.length - 1,
    skipped,
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  let origin = "https://whether.work";
  let outPath: string | null = null;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--origin" && args[i + 1]) {
      origin = args[i + 1] ?? origin;
      i += 1;
    } else if (arg === "--out" && args[i + 1]) {
      outPath = args[i + 1] ?? null;
      i += 1;
    }
  }

  const require = createRequire(import.meta.url);
  const nextConfigModule: unknown = require("../next.config.js");
  let entries: NextRedirectEntry[] = [];
  if (typeof nextConfigModule === "object" && nextConfigModule !== null && "redirectEntries" in nextConfigModule) {
    const value: unknown = Reflect.get(nextConfigModule, "redirectEntries");
    if (Array.isArray(value)) {
      entries = value.filter((entry): entry is NextRedirectEntry => typeof entry === "object" && entry !== null && typeof Reflect.get(entry, "source") === "string" && typeof Reflect.get(entry, "destination") === "string");
    }
  }
  const result = buildBulkRedirectsCsv(entries, { origin });

  if (outPath) {
    writeFileSync(outPath, result.csv, "utf8");
    console.log(
      `[redirects:export-csv] wrote ${result.exportedCount} bulk redirects to ${outPath} (${result.skipped.length} dynamic/conditional rules kept in Worker)`,
    );
  } else {
    process.stdout.write(result.csv);
  }
}
