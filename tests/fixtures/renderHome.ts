import { mock, setSystemTime } from "bun:test";
import { cloneElement, isValidElement, type ReactNode } from "react";
import type { unstable_cache } from "next/cache";
import snapshotFallback from "../../data/snapshot_fallback.json";
import { BRIEF_ARTIFACT_ELEMENT_ID } from "../../app/components/briefArtifactScript";
import { resetOperatingSnapshotStore } from "../../lib/operatingState/snapshotStore";
import { parseBriefArtifact, type BriefArtifact } from "../../lib/report/brief/briefArtifact";
import type { HomePageSearchParams } from "../../lib/report/home/homeMetadata";
import { assembleHomePage } from "../../lib/report/home/homePageAssembler";
import * as homePageAssemblyLoader from "../../lib/report/home/homePageAssemblyLoader";
import { createHomePageReportDataLoader } from "../../lib/report/home/homePageData";
import { parseOperatorContextFromCookies } from "../../lib/report/company/operatorContext";
import { loadReportDataSafe } from "../../lib/report/data/reportData";
import type { RegimeKey } from "../../lib/regimeEngine";
import { mountRouter, renderToHtml } from "./renderPage";

/** The report the live homepage is assembled from. */
export type HomeReading = Extract<Awaited<ReturnType<typeof loadReportDataSafe>>, { ok: true }>["data"];

export type HomeRenderOptions = {
  /** The page's query, as a link carries it: `{ cadence: "monthly" }`, `{ month: "3", year: "2023" }`. */
  searchParams?: HomePageSearchParams;
  /** The request's cookie header, for a reader with a stage, a runway or an open area. */
  cookie?: string;
  /** The page while the operating-state store is down: the bundled reading, marked as a saved copy. */
  savedCopy?: boolean;
  /** Changes the live reading before the page is assembled from it, for a week the bundled one is not. */
  reading?: (data: HomeReading) => HomeReading;
};

type Scores = { tightness: number; riskAppetite: number };

/**
 * A `reading` with other scores, the move since the earlier reading, and conditions they fall in,
 * read as a week far enough from its lines that the next one is not expected to change them.
 */
export const readingAt =
  (scores: Scores, since: Scores, regime: RegimeKey = "EXPANSION") =>
  (data: HomeReading): HomeReading => ({
    ...data,
    assessment: {
      ...data.assessment,
      regime,
      scores: { ...data.assessment.scores, ...scores, tightnessPressure: scores.tightness },
      diagnostics: { ...data.assessment.diagnostics, confidence: "HIGH", transitionWatch: false },
    },
    reportDynamics: {
      ...data.reportDynamics,
      changedSignals: data.reportDynamics.changedSignals.map((signal) =>
        signal.key === "tightness" || signal.key === "riskAppetite" ? { ...signal, delta: since[signal.key] } : signal,
      ),
    },
  });

const mockAny: any = mock;
const uncached: typeof unstable_cache = (load) => load;
const realLoader = { ...homePageAssemblyLoader };

/*
 * The homepage, rendered from `app/page.tsx` offline.
 *
 * Nothing is served in the suite, so the real read falls back to the bundled reading and marks
 * it a saved copy. `savedCopy` keeps that page. Otherwise the marks come off, so the route takes
 * its live path over the bundled numbers, and the clock stands at the reading's own fetch time,
 * so nothing about its age moves the page as the weeks go by. The route's loader reads the
 * request's cookies and the data cache, neither of which exists outside a request; this is the
 * same assembly with the cookie passed in and no cache.
 *
 * A file that uses it calls `serveUnreachableUpstreams()` first. The stand-ins go in on every
 * render, because `mock.module` is process-wide and the last file to call it wins.
 */
const withHome = async <Result>(
  { searchParams = {}, cookie = "", savedCopy = false, reading }: HomeRenderOptions,
  draw: (page: ReactNode) => Promise<Result>,
): Promise<Result> => {
  const liveRead: typeof loadReportDataSafe = async (...args) => {
    const result = await loadReportDataSafe(...args);
    if (!result.ok) return result;
    const live = { ...result.data, treasury: { ...result.data.treasury, fallback_at: null, fallback_reason: null } };
    return { ...result, data: reading ? reading(live) : live };
  };
  mountRouter("/");
  mockAny.module("../../lib/report/home/homePageAssemblyLoader", () => ({
    ...realLoader,
    loadHomePageAssembly: async (params?: HomePageSearchParams) => {
      const operatorContext = parseOperatorContextFromCookies(cookie);
      const homepage = await assembleHomePage(
        { searchParams: params, operatorContext },
        { loadHomePageReportData: createHomePageReportDataLoader(savedCopy ? { testCache: uncached } : { testCache: uncached, loadReportDataSafe: liveRead }) },
      );
      return { homepage, reportData: homepage.reportResult.ok ? homepage.reportResult.data : homepage.reportResult.fallback, operatorContext };
    },
  }));

  const store = resetOperatingSnapshotStore();
  if (savedCopy) {
    Object.assign(store, {
      readLatest: async () => {
        throw new Error("operating state unavailable");
      },
    });
  } else {
    setSystemTime(new Date(snapshotFallback.fetched_at));
  }
  try {
    const { default: HomePage } = await import("../../app/page");
    return await draw(HomePage({ searchParams: Promise.resolve(searchParams) }));
  } finally {
    resetOperatingSnapshotStore();
    if (!savedCopy) setSystemTime();
  }
};

const rendered = new Map<string, Promise<string>>();

/** The homepage's HTML. A render takes about 100 ms, so one with the same options is kept. */
export const renderHome = (options: HomeRenderOptions = {}): Promise<string> => {
  const page = () => withHome(options, renderToHtml);
  if (options.reading) return page();
  const key = JSON.stringify(options);
  const html = rendered.get(key) ?? page();
  rendered.set(key, html);
  return html;
};

/** Calls each async server component down to the first one that returns the page's own elements. */
const resolveServerComponents = async (node: ReactNode): Promise<ReactNode> => {
  if (!isValidElement<{ children?: ReactNode }>(node)) return node;
  if (typeof node.type === "function" && node.type.constructor.name === "AsyncFunction") {
    return resolveServerComponents(await Reflect.apply(node.type, undefined, [node.props]));
  }
  return typeof node.type === "symbol" ? resolveServerComponents(node.props.children) : node;
};

/**
 * Opens the page's own sections (`app/components/home/Home*.tsx`) where they stand, so the
 * elements each one draws are in the tree. A section is what is handed the whole `week`
 * (`app/homePageModel.ts`), which stays on the server and goes to nothing else.
 */
const openSections = (node: ReactNode): ReactNode => {
  if (Array.isArray(node)) return node.map(openSections);
  if (!isValidElement<Record<string, unknown>>(node)) return node;
  if (typeof node.type === "function" && "week" in node.props) {
    return openSections(Reflect.apply(node.type, undefined, [node.props]));
  }
  const props = Object.entries(node.props).map(([name, prop]) => [name, isValidElement(prop) || Array.isArray(prop) ? openSections(prop) : prop]);
  return cloneElement(node, Object.fromEntries(props));
};

/** The homepage as the elements it hands its components, for `propsHandedTo`. */
export const homeElements = (options: HomeRenderOptions = {}): Promise<ReactNode> =>
  withHome(options, async (page) => openSections(await resolveServerComponents(page)));

/** The brief the page publishes for the share panel, the palette and the presentation frames. */
export const publishedArtifact = (html: string): BriefArtifact => {
  const island = html.split(`id="${BRIEF_ARTIFACT_ELEMENT_ID}">`)[1]?.split("</script>")[0];
  const artifact = island ? parseBriefArtifact(island) : null;
  if (!artifact) throw new Error("the homepage publishes no brief artifact");
  return artifact;
};
