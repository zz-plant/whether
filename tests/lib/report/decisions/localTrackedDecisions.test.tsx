import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  evaluateTrackedDecisions,
  formatTrackedDecisionsMarkdown,
  LOCAL_TRACKED_DECISIONS_EVENT,
  parseTrackedDecisions,
  readTrackedDecisions,
  removeTrackedLocalDecision,
  saveTrackedLocalDecision,
  summarizeTrackedDecisions,
  type TrackedLocalDecision,
} from "../../../../lib/report/decisions/localTrackedDecisions";
import { TrackedDecisionsQueue } from "../../../../app/components/home/TrackedDecisionsQueue";

const makeDecision = (overrides: Partial<TrackedLocalDecision>): TrackedLocalDecision => ({
  id: "dec-1",
  title: "Hire senior engineer",
  area: "hiring",
  recordedAt: "2026-11-01T00:00:00.000Z",
  recordDate: "2026-11-01",
  assumptions: {
    tightness: 60,
    riskAppetite: 55,
    tightnessThreshold: 70,
    riskAppetiteThreshold: 50,
    runwayFloorMonths: 18,
    monthlyBurnUsd: 100_000,
  },
  ...overrides,
});

/**
 * Runs `run` with a stand-in `window`, then puts back whatever was there.
 * `defineProperty` rather than an assignment: the test's fake is not a `Window`,
 * and asserting it into the global's type would hide that from the compiler.
 */
const withFakeWindow = (fakeWindow: unknown, run: () => void): void => {
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
  const originalWindow = Reflect.get(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: fakeWindow, configurable: true, writable: true });
  try {
    run();
  } finally {
    if (hadWindow) {
      Object.defineProperty(globalThis, "window", { value: originalWindow, configurable: true, writable: true });
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  }
};

const fakeStorageWindow = (store: Map<string, string>, events: string[] = []) => ({
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  },
  dispatchEvent: (event: Event) => {
    events.push(event.type);
    return true;
  },
});

describe("local tracked decisions", () => {
  it("parses valid entries and skips malformed JSON or incomplete objects", () => {
    assert.deepEqual(parseTrackedDecisions(null), []);
    assert.deepEqual(parseTrackedDecisions("not-json"), []);
    const valid = makeDecision({ id: "ok" });
    const parsed = parseTrackedDecisions(JSON.stringify([valid, { id: "bad" }, null]));
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0]?.id, "ok");
  });

  it("evaluates and sorts decisions RECONSIDER -> WATCH -> STAND using macro and company figures", () => {
    const stand = makeDecision({
      id: "stand",
      title: "Keep support contractor",
      assumptions: {
        tightness: 85,
        riskAppetite: 45,
        tightnessThreshold: 70,
        riskAppetiteThreshold: 50,
        runwayFloorMonths: 12,
      },
    });
    const watch = makeDecision({
      id: "watch",
      title: "Expand paid acquisition",
      assumptions: {
        tightness: 85,
        riskAppetite: 45,
        tightnessThreshold: 70,
        riskAppetiteThreshold: 50,
        runwayFloorMonths: 20,
      },
    });
    const reconsider = makeDecision({
      id: "reconsider",
      title: "Sign annual cloud commit",
      assumptions: {
        tightness: 60,
        riskAppetite: 55,
        tightnessThreshold: 70,
        riskAppetiteThreshold: 50,
        runwayFloorMonths: 18,
      },
    });

    const evaluated = evaluateTrackedDecisions([stand, watch, reconsider], {
      tightness: 85,
      riskAppetite: 45,
      runwayMonths: 15,
      monthlyBurnUsd: 100_000,
    });

    assert.deepEqual(
      evaluated.map((item) => [item.decision.id, item.verdict]),
      [
        ["reconsider", "RECONSIDER"],
        ["watch", "WATCH"],
        ["stand", "STAND"],
      ],
    );

    const markdown = formatTrackedDecisionsMarkdown(evaluated, "Dec 1, 2026");
    assert.match(markdown, /Whether decision check \(Dec 1, 2026\) — 1 to reconsider, 1 to watch/);
    assert.match(markdown, /- Sign annual cloud commit: RECONSIDER/);
    assert.match(markdown, /- Expand paid acquisition: WATCH/);
    assert.match(markdown, /No change: Keep support contractor/);

    assert.equal(summarizeTrackedDecisions([evaluated[0]!]), "1 decision to reconsider");
    assert.equal(summarizeTrackedDecisions([evaluated[1]!]), "1 decision to watch");
    assert.equal(summarizeTrackedDecisions([evaluated[2]!]), "1 tracked decision — no change");
    assert.equal(summarizeTrackedDecisions([evaluated[2]!, evaluated[2]!]), "All 2 tracked decisions — no change");
  });

  it("server-renders TrackedDecisionsQueue empty so hydration stays clean", () => {
    const html = renderToStaticMarkup(
      <TrackedDecisionsQueue tightness={90} riskAppetite={49} recordDateLabel="Dec 1, 2026" />,
    );
    assert.equal(html, "");
  });

  it("saves, replaces and removes decisions in browser storage, newest first", () => {
    const store = new Map<string, string>();
    const events: string[] = [];

    withFakeWindow(fakeStorageWindow(store, events), () => {
      saveTrackedLocalDecision(makeDecision({ id: "first", title: "First" }));
      saveTrackedLocalDecision(makeDecision({ id: "second", title: "Second" }));
      saveTrackedLocalDecision(makeDecision({ id: "first", title: "First, renamed" }));

      assert.deepEqual(
        readTrackedDecisions().map((decision) => [decision.id, decision.title]),
        [
          ["first", "First, renamed"],
          ["second", "Second"],
        ],
      );
      assert.equal(events.filter((type) => type === LOCAL_TRACKED_DECISIONS_EVENT).length, 3);

      removeTrackedLocalDecision("first");
      assert.deepEqual(readTrackedDecisions().map((decision) => decision.id), ["second"]);
    });
  });

  it("reads as empty off the client and keeps only the newest 25 decisions", () => {
    assert.deepEqual(readTrackedDecisions(), []);

    const store = new Map<string, string>();
    withFakeWindow(fakeStorageWindow(store), () => {
      for (let index = 0; index < 30; index += 1) {
        saveTrackedLocalDecision(makeDecision({ id: `decision-${index}`, title: `Decision ${index}` }));
      }
      const stored = readTrackedDecisions();
      assert.equal(stored.length, 25);
      assert.equal(stored[0]?.id, "decision-29");
      assert.equal(stored.at(-1)?.id, "decision-5");
    });
  });
});
