/**
 * After a production release, reads the main pages, and goes back to the version before it if
 * one of them stopped working.
 *
 * Runs at the end of Cloudflare's own build (`scripts/cloudflare-run.ts`), from outside the
 * Worker, so it still works when the new version cannot run at all. It uses the token the
 * build deploys with. Going back needs `WHETHER_RELEASE_UNDO=1` among the build's variables in
 * Cloudflare; without it a broken release is reported and left alone.
 *
 * What keeps it from undoing a good release:
 * - A page has to fail every one of several tries spread over more than a minute.
 * - A page that was already down before the release does not count against it.
 * - An answer that says nothing about the site (a refusal by the bot rules, a connection this
 *   machine could not make) does not count either way.
 * - It undoes only its own release: if another version is live by then, it stops.
 *
 * It cannot loop. Going back starts no build, and the failed check on the commit holds routine
 * merges (`lib/delivery/releaseWatch.ts`) until a person fixes or reverts it.
 */
import { z } from "zod";

import { missingSmokeMarkers, SMOKE_PAGE_CHECKS, type PageCheck } from "./smoke-page-checks.ts";

const SITE = "https://whether.work";
const DEPLOYMENTS_URL =
  "https://api.cloudflare.com/client/v4/accounts/df6ed8218af41dca3279a09ccc58e5f5/workers/scripts/whether/deployments";

const PAGE_TRIES = 5;
const BETWEEN_TRIES_MS = 20_000;
const PAGE_TIMEOUT_MS = 25_000;
/** A new version reaches every location within seconds; the first try waits for it. */
const SETTLE_MS = 15_000;

type PageState = { ok: true } | { ok: false; why: string } | { ok: null; why: string };
type Pages = Map<string, PageState>;

export type ReleaseCheckDeps = {
  fetcher: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  log: (line: string) => void;
  pages: readonly PageCheck[];
  token: string | undefined;
};

export const releaseCheckDeps = (env: NodeJS.ProcessEnv): ReleaseCheckDeps => ({
  fetcher: fetch,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log: (line) => console.log(`[release-check] ${line}`),
  pages: SMOKE_PAGE_CHECKS,
  token: env.CLOUDFLARE_API_TOKEN,
});

const readPage = async ({ fetcher }: ReleaseCheckDeps, check: PageCheck): Promise<PageState> => {
  try {
    const response = await fetcher(`${SITE}${check.path}`, {
      headers: { accept: "text/html", "user-agent": "Whether-Release-Check/1.0 (+https://github.com/zz-plant/whether)" },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });
    /* The edge refusing this machine is not the page failing. */
    if ([401, 403, 429].includes(response.status)) return { ok: null, why: `answered ${response.status}` };
    if (response.status !== 200) return { ok: false, why: `answered ${response.status}` };
    const missing = missingSmokeMarkers(await response.text(), check);
    return missing.length === 0 ? { ok: true } : { ok: false, why: `is missing "${missing.join('", "')}"` };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") return { ok: false, why: "did not answer in time" };
    return { ok: null, why: "could not be reached from here" };
  }
};

/** Reads each page until it works or runs out of tries; what is left is how it failed last. A single unclear answer makes the page unclear. */
const readPages = async (deps: ReleaseCheckDeps, tries: number): Promise<Pages> => {
  const states: Pages = new Map();
  let pending = [...deps.pages];
  for (let attempt = 1; attempt <= tries && pending.length > 0; attempt += 1) {
    if (attempt > 1) await deps.sleep(BETWEEN_TRIES_MS);
    const read = await Promise.all(pending.map(async (check) => ({ check, state: await readPage(deps, check) })));
    for (const { check, state } of read) {
      const before = states.get(check.path);
      states.set(check.path, state.ok === false && before?.ok === null ? before : state);
    }
    pending = read.filter(({ state }) => state.ok !== true).map(({ check }) => check);
  }
  return states;
};

const deploymentsSchema = z.object({
  result: z.object({
    deployments: z.array(
      z.object({
        created_on: z.string(),
        versions: z.array(z.object({ version_id: z.string(), percentage: z.number() })),
      }),
    ),
  }),
});

const requestDeployments = async ({ fetcher, token }: ReleaseCheckDeps, body?: unknown): Promise<unknown> => {
  if (!token) throw new Error("no Cloudflare token in this build");
  const response = await fetcher(DEPLOYMENTS_URL, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`Cloudflare answered ${response.status}`);
  return response.json();
};

/** The version all of production is on, or null while traffic is split between two. */
const readLiveVersion = async (deps: ReleaseCheckDeps): Promise<string | null> => {
  const { deployments } = deploymentsSchema.parse(await requestDeployments(deps)).result;
  const newest = deployments.toSorted((left, right) => right.created_on.localeCompare(left.created_on))[0];
  const [only] = newest?.versions ?? [];
  return newest?.versions.length === 1 && only ? only.version_id : null;
};

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : "unknown error");

/** What the release replaces: the version to go back to, and which main pages work now. Never throws. */
export type BeforeRelease = { version: string | null; pages: Pages };

export const readBeforeRelease = async (deps: ReleaseCheckDeps): Promise<BeforeRelease> => {
  const version = await readLiveVersion(deps).catch((error: unknown) => {
    deps.log(`could not read the version that is live now: ${reasonOf(error)}`);
    return null;
  });
  return { version, pages: await readPages(deps, 2) };
};

export type ReleaseVerdict = "healthy" | "unclear" | "broken" | "undone";

/**
 * Whether `version`, just released, serves the main pages; and with `undo`, back to
 * `before.version` if it does not. "broken" means a person has to act.
 */
export const checkRelease = async (
  deps: ReleaseCheckDeps,
  { version, before, undo }: { version: string; before: BeforeRelease; undo: boolean },
): Promise<ReleaseVerdict> => {
  const { log } = deps;
  await deps.sleep(SETTLE_MS);
  const after = await readPages(deps, PAGE_TRIES);

  const broken: string[] = [];
  let unclear = 0;
  for (const [path, state] of after) {
    if (state.ok === true) continue;
    log(`${path} ${state.why}`);
    if (state.ok === null) {
      unclear += 1;
    } else if (before.pages.get(path)?.ok === false) {
      log(`${path} was already failing before this release`);
    } else {
      broken.push(path);
    }
  }
  if (broken.length === 0) {
    log(unclear > 0 ? `${unclear} of ${after.size} main pages could not be judged from this machine` : "the main pages work");
    return unclear > 0 ? "unclear" : "healthy";
  }

  log(`this release broke ${broken.join(", ")}`);
  if (!undo) {
    log("WHETHER_RELEASE_UNDO is not 1, so it stays live");
    return "broken";
  }
  if (!before.version || before.version === version) {
    log("there is no earlier version to go back to");
    return "broken";
  }
  try {
    if ((await readLiveVersion(deps)) !== version) {
      log("another version is live now, so there is nothing of this release to undo");
      return "broken";
    }
    await requestDeployments(deps, {
      strategy: "percentage",
      versions: [{ version_id: before.version, percentage: 100 }],
      annotations: { "workers/message": `Went back from ${version}: ${broken.join(", ")} stopped working` },
    });
  } catch (error) {
    log(`could not go back: ${reasonOf(error)}`);
    return "broken";
  }
  log(`went back to version ${before.version}`);
  await deps.sleep(SETTLE_MS);
  const restored = await readPages(deps, PAGE_TRIES);
  const stillDown = broken.filter((path) => restored.get(path)?.ok !== true);
  if (stillDown.length > 0) log(`${stillDown.join(", ")} still failing after going back`);
  return "undone";
};
