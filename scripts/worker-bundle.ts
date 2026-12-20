/**
 * The built worker bundle's marker and the "is it current for this tree?" check.
 *
 * The landmark audit (`check-main-content-landmarks.mjs`) builds the bundle when it is
 * missing or older than its sources, then serves it (`scripts/serve-worker.mjs`). The
 * production deploy (`cloudflare-run.ts`, `--skip-build-if-current`) reuses that same
 * bundle instead of building a second time, so one Workers Builds push pays one Vite build,
 * not two. Both callers decide with the same check, so the deploy never trusts a bundle the
 * audit would have rebuilt.
 *
 * The bundle is the Build Output the Cloudflare Vite plugin writes (`.cloudflare/output/v0/`).
 * Its root `config.json` records how it was built, and only a production build counts: a Worker
 * Preview build lands in the same directory (the branch build makes one) and must never be what
 * `deploy:cloudflare` reuses.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

export const WORKER_BUNDLE_OUTPUT = ".cloudflare/output/v0";
export const WORKER_BUNDLE_MARKER = `${WORKER_BUNDLE_OUTPUT}/config.json`;
// Everything the bundle is compiled from. A source newer than the marker means the output was
// built before an edit; auditing or deploying it would report on the last build, not this tree.
export const WORKER_BUNDLE_SOURCES = [
  "app",
  "worker",
  "lib",
  "public",
  "content",
  "data",
  "vite.config.ts",
  "cloudflare.config.ts",
  "package.json",
  "bun.lock",
];

type BundleMarker = { buildContext?: { mode?: string; isPreview?: boolean } };

function isBundleMarker(value: unknown): value is BundleMarker {
  if (typeof value !== "object" || value === null) return false;
  const ctx: unknown = Reflect.get(value, "buildContext");
  if (ctx === undefined) return true;
  if (typeof ctx !== "object" || ctx === null) return false;
  const mode: unknown = Reflect.get(ctx, "mode");
  const isPreview: unknown = Reflect.get(ctx, "isPreview");
  return (mode === undefined || typeof mode === "string") && (isPreview === undefined || typeof isPreview === "boolean");
}

const isProductionBuild = (marker: string): boolean => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(marker, "utf8"));
    if (!isBundleMarker(parsed)) return false;
    return parsed.buildContext?.mode === "production" && parsed.buildContext?.isPreview === false;
  } catch {
    return false;
  }
};

/**
 * Whether the built worker bundle is a production build that is current for the tree at
 * `cwd`: the marker exists, records a production build that is not a preview, and no bundled
 * source is newer.
 * Metadata-only walk; no content hashing. A find error means "not provably current", so
 * the caller rebuilds — a wasted build is cheaper than a deploy of stale code.
 */
export function isWorkerBundleCurrent(cwd = process.cwd()): boolean {
  const marker = join(cwd, WORKER_BUNDLE_MARKER);
  if (!existsSync(marker) || !isProductionBuild(marker)) return false;
  const newer = spawnSync(
    "find",
    [...WORKER_BUNDLE_SOURCES.filter((entry) => existsSync(join(cwd, entry))), "-newer", marker],
    { cwd, encoding: "utf8" },
  );
  return newer.status === 0 && newer.stdout.trim() === "";
}
