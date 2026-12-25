/**
 * Every check `scripts/run-checks.mjs` can run, and the named sets the gates run.
 *
 * Each list exists once, here: `.husky/pre-push` runs `--preset pre-push` and
 * `check:vinext` runs `--preset deploy`. `tests/scripts/deployGateTestScope.test.ts` holds every
 * consumer to this file. Side-effect free: the tests import this, not `run-checks.mjs`.
 *
 * Why each task is in or out of a gate: docs/agents/lessons/toolchain-and-gates.md and
 * docs/agents/lessons/automation-and-deploy-gate.md.
 */
import { isDeployGate } from "./deploy-gate.ts";

export type CheckTask = { name: string; script: string; onDemand?: boolean };

type CheckPreset = {
  deployGate: boolean;
  repeatFailures?: boolean;
  stages: string[][];
};

/** Declaration order is run order and report order, whatever order a caller names them in. */
const CHECK_TASKS: CheckTask[] = [
  { name: "lint", script: "lint" },
  // Type-aware oxlint: slowest task, has flaked once, so pre-push and `check` but not deploy.
  { name: "lint:types", script: "lint:types" },
  { name: "typecheck", script: "typecheck" },
  { name: "test", script: "test" },
  // The suite six months on, so a test that passes only until some date fails while its author is
  // here. Never in the deploy preset: there it would stop a release today over a day in June.
  { name: "test:ahead", script: "test:ahead" },
  // The tests that import the changed files. On demand: `test` covers it wherever the suite runs.
  { name: "test:changed", script: "test:changed", onDemand: true },
  { name: "assets", script: "assets:gate" },
  // Counts the suppressions that could turn every other ratchet green without a fix.
  { name: "suppressions", script: "check:suppressions" },
  // Exports nothing references, held at zero.
  { name: "dead-exports", script: "check:dead-exports" },
  // Hand-curated series have no live fetcher; warn-only (see the script header).
  { name: "curated-freshness", script: "check:curated-freshness" },
  // Gated at `critical`: the highs are dev-only transitives, and a permanently red check is worthless.
  { name: "audit", script: "audit" },
  { name: "hotspot-preflight", script: "review:hotspot-preflight" },
  // Boots a dev server and fetches every route: the skip-link target is assembled at request time.
  { name: "landmarks", script: "check:landmarks" },
];

/**
 * Tasks whose verdict depends on the working tree and nothing the gate would vary, so a
 * pass on a tree stands for that tree for an hour (scripts/check-reuse.ts). Left out:
 * `hotspot-preflight` judges a push range, `audit` asks the network, and `curated-freshness`
 * is a warning about today's date.
 */
export const REUSABLE_TASKS: string[] = [
  "lint",
  "lint:types",
  "typecheck",
  "test",
  "test:ahead",
  "assets",
  "suppressions",
  "dead-exports",
  "landmarks",
];

/**
 * A preset is one or more stages. Tasks in a stage run together; a stage runs only
 * after every task in the one before it passed, the way `a && b` would.
 */
const CHECK_PRESETS: Record<string, CheckPreset> = {
  // Everything but `audit` (network; a hook that fails offline teaches --no-verify),
  // `curated-freshness` (warn-only), `test:ahead` (the pre-merge `check` and CI run it),
  // and `landmarks` (the deploy gate and `check` run it; the hook stays quick).
  "pre-push": {
    deployGate: false,
    stages: [
      [
        "lint",
        "lint:types",
        "typecheck",
        "test",
        "assets",
        "suppressions",
        "dead-exports",
        "hotspot-preflight",
      ],
    ],
  },
  /*
   * `bun run check:vinext`, which Workers Builds runs on every push before anything is
   * built or deployed. Not `lint:types` (might flake where nobody is watching), `audit`
   * (network), `hotspot-preflight` (git history) or `test:ahead` (it judges a later day, and a
   * failure there must not hold up this week's brief). The landmark audit is its own stage: it
   * spawns a dev server, and on a small box one competing with lint, tsc and the suite turns
   * a slow route into one that "never answered".
   */
  deploy: {
    deployGate: true,
    stages: [["lint", "typecheck", "test", "assets", "suppressions", "dead-exports"], ["landmarks"]],
  },
  /*
   * What the `check` job of `.github/workflows/ci.yml` runs. Actions has network, so
   * `audit` runs there (it stays off pre-push, where a hook that fails offline teaches
   * `--no-verify`), and `lint:types` now runs in CI too so type-aware lint regressions
   * cannot land on PRs without local pre-push. Single-sourced here so the workflow
   * cannot drift from the local gate definitions.
   */
  ci: {
    deployGate: false,
    stages: [["lint", "lint:types", "typecheck", "test", "test:ahead", "assets", "audit", "landmarks"]],
  },
  /*
   * `bun run verify`, the edit loop in one command: lint, typecheck and the tests that
   * import the files changed since HEAD, together, in a few seconds. From August to
   * November 2026 agent sessions ran these as separate back-to-back commands about 200
   * times, and each one re-read the whole conversation. Not a gate: the full suite, the
   * censuses and the landmark audit are `bun run check`, before a push. A failure prints
   * once: the end-of-run repeat exists for a build log that keeps only its last lines.
   */
  verify: {
    deployGate: false,
    repeatFailures: false,
    stages: [["lint", "typecheck", "test:changed"]],
  },
};

const taskNames = (): string => CHECK_TASKS.map((task) => task.name).join(", ");

/** What a bare `bun run check` runs: every task except the on-demand ones. */
const defaultTasks = (): CheckTask[] => CHECK_TASKS.filter((task) => !task.onDemand);

/** The tasks named, in declaration order. Throws on a name that is not a task. */
const selectTasks = (names: string[]): CheckTask[] => {
  const unknown = names.filter((name) => !CHECK_TASKS.some((task) => task.name === name));
  if (unknown.length > 0) {
    throw new Error(`Unknown check(s): ${unknown.join(", ")}\nAvailable: ${taskNames()}`);
  }
  return CHECK_TASKS.filter((task) => names.includes(task.name));
};

const presetFor = (name: string): CheckPreset => {
  const preset = Object.hasOwn(CHECK_PRESETS, name) ? CHECK_PRESETS[name] : undefined;
  if (!preset) {
    throw new Error(`Unknown preset: ${name}\nAvailable: ${Object.keys(CHECK_PRESETS).join(", ")}`);
  }
  return preset;
};

/** Every task a preset runs, across its stages, in run order. */
export function presetTasks(name: string): string[] {
  return presetFor(name).stages.flatMap((stage) => selectTasks(stage).map((task) => task.name));
}

/**
 * What a `run-checks.mjs` invocation runs.
 *
 *   (no names)          every task but the on-demand ones, one stage
 *   <name>...           those tasks, one stage, in declaration order
 *   --preset <preset>   that preset's stages (also `--preset=<preset>`)
 *   --serial            fail-fast sequencing within a stage (or CHECK_SERIAL=1)
 *   --reuse             read by run-checks.mjs, not here: skip a task already passed on this tree
 *
 * `deployGate` is true for a preset that is the deploy gate, or when the caller already
 * runs under the signal. `repeatFailures` is whether a failing task's output is printed
 * again at the end of the run. Any other flag is ignored. Throws on an unknown task or preset.
 */
export function resolveCheckPlan(
  args: string[],
  env: Record<string, string | undefined> = process.env,
): { stages: CheckTask[][]; serial: boolean; deployGate: boolean; repeatFailures: boolean } {
  let serial = env.CHECK_SERIAL === "1";
  let presetName: string | null = null;
  const names: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg) continue;
    if (arg === "--serial") serial = true;
    else if (arg === "--preset") {
      presetName = args[index + 1] ?? "";
      index += 1;
    } else if (arg.startsWith("--preset=")) presetName = arg.slice("--preset=".length);
    else if (!arg.startsWith("-")) names.push(arg);
  }

  if (presetName === null) {
    return {
      stages: [names.length > 0 ? selectTasks(names) : defaultTasks()],
      serial,
      deployGate: isDeployGate(env),
      repeatFailures: true,
    };
  }

  if (names.length > 0) {
    throw new Error(`Pass a preset or check names, not both (got --preset ${presetName} and ${names.join(", ")}).`);
  }

  const preset = presetFor(presetName);
  return {
    stages: preset.stages.map((stage) => selectTasks(stage)),
    serial,
    deployGate: preset.deployGate || isDeployGate(env),
    repeatFailures: preset.repeatFailures ?? true,
  };
}
