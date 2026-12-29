import type { RetrievalEvent, RetrievalFamily } from "./retrievalTelemetry";

type RetrievalNodeReport = {
  path: string;
  family: RetrievalFamily;
  kind: "hub" | "leaf";
  liveFetchers: number;
  verifiedLiveFetchers: number;
  unverifiedLiveFetchers: number;
  searchIndex: number;
  human: number;
  training: number;
  monitor: number;
  unknown: number;
  markdown: number;
  siblingsMedian: number;
  /** null means the node has retrieval traffic and no sibling baseline yet ("new"). */
  lift: number | null;
  frontier: boolean;
};

type RetrievalReport = {
  nodes: RetrievalNodeReport[];
  totals: {
    events: number;
    liveFetchers: number;
    verifiedLiveFetchers: number;
    searchIndex: number;
    human: number;
    training: number;
    monitor: number;
    unknown: number;
  };
  thresholds: { minRetrieval: number; liftThreshold: number };
};

const median = (values: readonly number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

/** Median of a sorted array after removing one occurrence of `removed`, in O(1). */
const medianExcluding = (sorted: readonly number[], removed: number): number => {
  const remaining = sorted.length - 1;
  if (remaining <= 0) return 0;
  const index = sorted.indexOf(removed);
  if (index < 0) return median(sorted);
  if (remaining % 2 === 1) {
    const middle = Math.floor(remaining / 2);
    return sorted[middle < index ? middle : middle + 1] ?? 0;
  }
  const lower = remaining / 2 - 1;
  const upper = remaining / 2;
  const lowerValue = sorted[lower < index ? lower : lower + 1] ?? 0;
  const upperValue = sorted[upper < index ? upper : upper + 1] ?? 0;
  return (lowerValue + upperValue) / 2;
};

/**
 * Group retrieval events by taxonomy node, keep actor classes separate, and flag nodes
 * that break out above their sibling median. Verified retrieval is shown beside all
 * claimed retrieval so an unconfigured CIDR map cannot masquerade as verified demand.
 */
export const summarizeRetrievalEvents = (
  events: readonly RetrievalEvent[],
  options: { minRetrieval?: number; liftThreshold?: number } = {},
): RetrievalReport => {
  const minRetrieval = options.minRetrieval ?? 3;
  const liftThreshold = options.liftThreshold ?? 2;
  const byPath = new Map<string, RetrievalNodeReport>();
  const totals = { events: events.length, liveFetchers: 0, verifiedLiveFetchers: 0, searchIndex: 0, human: 0, training: 0, monitor: 0, unknown: 0 };

  for (const event of events) {
    const existing = byPath.get(event.path) ?? {
      path: event.path,
      family: event.family,
      kind: event.kind,
      liveFetchers: 0,
      verifiedLiveFetchers: 0,
      unverifiedLiveFetchers: 0,
      searchIndex: 0,
      human: 0,
      training: 0,
      monitor: 0,
      unknown: 0,
      markdown: 0,
      siblingsMedian: 0,
      lift: 0,
      frontier: false,
    };
    if (event.markdown) existing.markdown += 1;
    if (event.actor === "live-fetcher") {
      existing.liveFetchers += 1;
      totals.liveFetchers += 1;
      if (event.ipVerified) {
        existing.verifiedLiveFetchers += 1;
        totals.verifiedLiveFetchers += 1;
      } else {
        existing.unverifiedLiveFetchers += 1;
      }
    } else if (event.actor === "search-index") {
      existing.searchIndex += 1;
      totals.searchIndex += 1;
    } else if (event.actor === "human") {
      existing.human += 1;
      totals.human += 1;
    } else if (event.actor === "training") {
      existing.training += 1;
      totals.training += 1;
    } else if (event.actor === "monitor") {
      existing.monitor += 1;
      totals.monitor += 1;
    } else {
      existing.unknown += 1;
      totals.unknown += 1;
    }
    byPath.set(event.path, existing);
  }

  const nodes = [...byPath.values()];
  const sortedByFamily = new Map<string, number[]>();
  for (const node of nodes) {
    const counts = sortedByFamily.get(node.family) ?? [];
    counts.push(node.liveFetchers);
    sortedByFamily.set(node.family, counts);
  }
  for (const counts of sortedByFamily.values()) counts.sort((left, right) => left - right);
  for (const node of nodes) {
    const familyCounts = sortedByFamily.get(node.family) ?? [];
    node.siblingsMedian = familyCounts.length <= 1 ? 0 : medianExcluding(familyCounts, node.liveFetchers);
    node.lift = node.siblingsMedian > 0 ? node.liveFetchers / node.siblingsMedian : node.liveFetchers > 0 ? null : 0;
    node.frontier =
      node.liveFetchers >= minRetrieval &&
      (node.siblingsMedian === 0 || (node.lift !== null && node.lift >= liftThreshold));
  }

  nodes.sort((left, right) => {
    if (left.frontier !== right.frontier) return left.frontier ? -1 : 1;
    if (left.verifiedLiveFetchers !== right.verifiedLiveFetchers) return right.verifiedLiveFetchers - left.verifiedLiveFetchers;
    if (left.liveFetchers !== right.liveFetchers) return right.liveFetchers - left.liveFetchers;
    return left.path.localeCompare(right.path);
  });

  return { nodes, totals, thresholds: { minRetrieval, liftThreshold } };
};

export const formatRetrievalReport = (report: RetrievalReport): string => {
  const lines = [
    `Retrieval taxonomy report — ${report.totals.events} events · ${report.totals.liveFetchers} live fetchers (${report.totals.verifiedLiveFetchers} verified) · ${report.totals.searchIndex} search index · ${report.totals.human} human · ${report.totals.training} training · ${report.totals.monitor} monitor · ${report.totals.unknown} unknown`,
    "",
    "| Node | Family | Live fetchers | Verified | Search index | Human | Training | Markdown | Sibling median | Lift | Frontier |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
  ];
  for (const node of report.nodes) {
    const lift = node.lift === null ? "new" : node.lift.toFixed(1);
    lines.push(
      `| ${node.path} | ${node.family} | ${node.liveFetchers} | ${node.verifiedLiveFetchers} | ${node.searchIndex} | ${node.human} | ${node.training} | ${node.markdown} | ${node.siblingsMedian.toFixed(1)} | ${lift} | ${node.frontier ? "yes" : ""} |`,
    );
  }
  lines.push(
    "",
    `Frontier: retrieval >= ${report.thresholds.minRetrieval} and at least ${report.thresholds.liftThreshold}x the sibling median.`,
  );
  return lines.join("\n");
};
