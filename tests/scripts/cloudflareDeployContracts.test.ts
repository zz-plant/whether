import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { resolveCheckPlan } from "../../scripts/check-tasks.ts";
import { findPreviewUrls, findPublishedVersionId } from "../../scripts/cloudflare-run.ts";

describe("Cloudflare deploy contracts", () => {
  const source = readFileSync(new URL("../../scripts/cloudflare-run.ts", import.meta.url), "utf8");
  const workflow = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  const prePush = readFileSync(new URL("../../.husky/pre-push", import.meta.url), "utf8");
  const preCommit = readFileSync(new URL("../../.husky/pre-commit", import.meta.url), "utf8");
  const packageJson = readFileSync(new URL("../../package.json", import.meta.url), "utf8");

  it("uses the dedicated Cloudflare adapter instead of the deprecated vinext deploy shim", () => {
    assert.match(source, /node_modules[\s\S]*@vinext[\s\S]*cloudflare[\s\S]*dist[\s\S]*cli\.js/);
    assert.match(source, /runCloudflareDeploy\(adapterContractArgs, childEnv\)/);
    assert.doesNotMatch(source, /runVinext\(deployArgs, childEnv\)/);
  });

  it("builds and asks cf to validate the Build Output on dry runs, in the mode the build recorded", () => {
    assert.match(source, /if \(!parsed\.skipBuild\)/);
    assert.match(source, /"deploy", "--prebuilt", "--dry-run", "--mode", "production"/);
    assert.match(source, /runCfDryRun\(childEnv\)/);
  });

  // The adapter validator and cf check different things: the adapter knows the router
  // mode, ISR wiring, and which data/image adapters the routes require; cf knows the Build
  // Output and every binding. Running only the second let an adapter-contract break reach a
  // real deploy after the dry run went green.
  it("validates the adapter contract before cf validates the Build Output", () => {
    const dryRunBranch = source.slice(source.indexOf("if (parsed.dryRun || preview)"));
    const adapterIndex = dryRunBranch.indexOf("runCloudflareDeploy(adapterContractArgs, childEnv)");
    const cfIndex = dryRunBranch.indexOf("runCfDryRun(childEnv)");

    assert.ok(adapterIndex >= 0, "dry run invokes the adapter validator");
    assert.ok(cfIndex > adapterIndex, "cf validates only after the adapter does");
    assert.match(source, /if \(adapterStatus !== 0\)/, "a failed adapter validation stops the dry run");
  });

  it("builds a Worker Preview with the flag that hands isPreview to cloudflare.config.ts, and never inherits it", () => {
    assert.match(source, /childEnv\.CLOUDFLARE_PREVIEW_BUILD = "true";/);
    assert.match(source, /delete childEnv\.CLOUDFLARE_PREVIEW_BUILD;/);
    assert.doesNotMatch(source, /CLOUDFLARE_ENV/, "the Wrangler-era environment variable selects nothing under cf");
  });

  // Every pushed branch deploys one (`deploy:cloudflare:branch-check`, the deploy command Workers
  // Builds runs for a branch), after the same adapter contract check a dry run makes.
  it("uploads a preview with cf previews deploy, after the adapter contract check", () => {
    assert.match(packageJson, /"deploy:cloudflare:branch-check": "node scripts\/cloudflare-run\.ts deploy --env preview"/);
    const previewBranch = source.slice(source.indexOf("if (parsed.dryRun || preview)"));
    assert.ok(previewBranch.indexOf("runCloudflareDeploy(adapterContractArgs, childEnv)") >= 0);
    assert.ok(previewBranch.indexOf("runCfPreviewDeploy(childEnv)") > previewBranch.indexOf("runCloudflareDeploy(adapterContractArgs"));
    assert.match(source, /"previews", "deploy", "--prebuilt", "--mode", "production"/);
  });

  // scripts/release-check.ts judges the release; this is that it is asked, and only there.
  it("reads the pages before and after a release on Workers Builds, and undoes one only where that is switched on", () => {
    const beforeRead = source.indexOf("readBeforeRelease(releaseCheck)");
    const upload = source.indexOf("await runCloudflareDeployCaptured(deployArgs, childEnv)");
    const check = source.indexOf("await checkRelease(releaseCheck");
    assert.ok(beforeRead > source.indexOf("if (parsed.dryRun || preview)"), "never on a preview or a dry run");
    assert.ok(upload > beforeRead && check > upload);
    assert.match(source, /process\.env\.WORKERS_CI === "1" \? releaseCheckDeps/);
    assert.match(source, /undo: process\.env\.WHETHER_RELEASE_UNDO === "1"/);
    assert.match(source, /verdict === "broken" \|\| verdict === "undone"\) process\.exit\(1\)/);
  });

  it("calls a preview deployed only when cf names its https URL", () => {
    const result = JSON.stringify({
      type: "preview",
      preview_name: "claude-cf-cli-migration",
      preview_urls: ["https://claude-cf-cli-migration-whether.kanavj.workers.dev"],
      deployment_urls: ["https://abc123-whether.kanavj.workers.dev"],
    });
    assert.deepEqual(findPreviewUrls(`${result}\n`), [
      "https://claude-cf-cli-migration-whether.kanavj.workers.dev",
      "https://abc123-whether.kanavj.workers.dev",
    ]);
    assert.deepEqual(findPreviewUrls(JSON.stringify({ preview_urls: [] })), []);
    assert.deepEqual(findPreviewUrls("not json"), []);
    assert.deepEqual(findPreviewUrls(undefined), []);
  });

  // CI no longer runs on push or pull request — the workflows went manual-only when the
  // account stopped paying for Actions minutes — so "CI packages the dry run" stopped being
  // a gate the moment that changed. What still holds: the command exists, the workflow can
  // still run it by hand, and Cloudflare Workers Builds packages every push whether or not
  // anyone remembers to.
  it("keeps the packaging dry run runnable by hand and by a restored workflow", () => {
    assert.match(packageJson, /"deploy:cloudflare:dry-run":/);
    assert.match(workflow, /bun run deploy:cloudflare:dry-run/);
  });

  // The local hook is the only thing running the check list now, so it has to cover at
  // least what the workflow would have. A task dropped here is a task nobody runs.
  it("runs at least the workflow's check tasks in the local gate", () => {
    /* The workflow names its tasks; the hook names a preset from scripts/check-tasks.ts. */
    const taskList = (source: string) => {
      const match = /bun scripts\/run-checks\.mjs ([^\n]+)/.exec(source);
      const rawArgs = match?.[1];
      const args = rawArgs ? rawArgs.trim().split(/\s+/) : [];
      return args.length > 0 ? resolveCheckPlan(args, {}).stages.flat().map((task) => task.name) : [];
    };

    const workflowTasks = taskList(workflow);
    const hookTasks = taskList(prePush);

    assert.ok(workflowTasks.length > 0, "the workflow names its check tasks");
    assert.ok(hookTasks.length > 0, "the pre-push hook names its check tasks");

    // `audit` needs the network, and a hook that fails offline would just teach people to
    // pass --no-verify. `test:ahead` and `landmarks` are deferred to `bun run check`, CI and
    // the deploy gate so a small push does not pay for a second suite and a server boot.
    const deferred = new Set(["audit", "test:ahead", "landmarks"]);
    const missing = workflowTasks.filter((task) => !deferred.has(task) && !hookTasks.includes(task));
    assert.deepEqual(missing, [], "every workflow check task except audit, test:ahead and landmarks also runs before a push");
    assert.ok(
      hookTasks.includes("hotspot-preflight"),
      "the preflight lost its own workflow, so the hook has to carry it",
    );
  });

  /**
   * On 2026-09-01 `bun run deploy:cloudflare` exited 0 without deploying: Wrangler printed
   * the module table, uploaded nothing, and exited 0. The adapter scans the deploy's output
   * for a workers.dev URL and, finding none, returns "(URL not detected in … output)" and
   * resolves normally. Production stayed on the previous version and the command reported
   * success. The captured output of both Wrangler runs is the fixture here; `cf` prints the
   * same `Current Version ID:` line, behind its own box-drawn prefix (the last fixture).
   */
  const PUBLISHED_RUN = [
    "  Total Upload: 6715.93 KiB / gzip: 2093.33 KiB",
    "  Uploaded whether (7.01 sec)",
    "  Current Version ID: de266f59-b3d4-4507-97e0-24150149713c",
    "  Deployed to: https://whether.kanavj.workers.dev",
  ].join("\n");

  const SILENT_NO_OP_RUN = [
    "  │ Total (465 modules)                    │               │ 6413.89 KiB │",
    "  └────────────────────────────────────────┴───────────────┴─────────────┘",
    "  Deployed to: (URL not detected in wrangler output)",
  ].join("\n");

  it("recognizes a deploy that actually published", () => {
    assert.equal(findPublishedVersionId(PUBLISHED_RUN), "de266f59-b3d4-4507-97e0-24150149713c");
    assert.equal(
      findPublishedVersionId("├  Deploy\n│  Uploaded whether (6.20 sec)\n│  Current Version ID: de266f59-b3d4-4507-97e0-24150149713c\n"),
      "de266f59-b3d4-4507-97e0-24150149713c",
    );
  });

  it("refuses to call the 2026-09-01 silent no-op a deploy", () => {
    assert.equal(findPublishedVersionId(SILENT_NO_OP_RUN), null);
    // The footer alone must never count as evidence: it is printed either way.
    assert.match(SILENT_NO_OP_RUN, /Deployed to:/);
  });

  it("treats empty or absent output as not deployed", () => {
    assert.equal(findPublishedVersionId(""), null);
    assert.equal(findPublishedVersionId(undefined), null);
  });

  it("fails the deploy when no published version is reported", () => {
    const deployBranch = source.slice(source.indexOf("runCloudflareDeployCaptured(deployArgs, childEnv)"));
    assert.match(deployBranch, /findPublishedVersionId\(output\)/);
    assert.match(deployBranch, /if \(!versionId\)[\s\S]*process\.exit\(1\)/);
  });

  it("streams the deploy rather than buffering it, so the slowest step stays visible", () => {
    assert.match(source, /stdio: \["inherit", "pipe", "pipe"\]/);
    // Each chunk is printed as it arrives and kept for the published-version check.
    assert.match(source, /output \+= String\(chunk\);\s*sink\.write\(chunk\);/);
  });

  it("does not run a deploy when imported", () => {
    assert.match(source, /import\.meta\.url === pathToFileURL\(process\.argv\[1\]\)\.href/);
  });

  /**
   * The gate silently did not run from a linked git worktree. core.hooksPath pointed at
   * husky's generated `.husky/_`, which is gitignored and therefore exists only where
   * `bun install` has run — never in a fresh worktree. Git skips a missing hooks
   * directory without a word, so a push from a worktree was unverified and looked
   * identical to a verified one. That happened on 2026-09-01 while pushing from a
   * worktree specifically to avoid moving HEAD under a concurrent session, which puts
   * "isolate work in worktrees" and "the pre-push hook is the only gate left" in direct
   * conflict unless the hooks are tracked.
   */
  it("runs hooks from a tracked directory, so linked worktrees get them too", () => {
    const pkg: { scripts?: Record<string, string> } = JSON.parse(packageJson);
    const prepare = pkg.scripts?.prepare ?? "";
    // husky rewrites core.hooksPath to .husky/_ on every install, so prepare has to put
    // it back or the fix silently reverts the next time anyone installs.
    assert.match(prepare, /^husky\b/, "prepare should still run husky");
    assert.match(
      prepare,
      /git config core\.hooksPath \.husky(?!\/_)/,
      "prepare must re-point core.hooksPath at the tracked .husky, not husky's gitignored .husky/_",
    );
  });

  it("keeps the hooks directly executable, since git invokes them without husky's shim", () => {
    // With hooksPath at .husky there is no `_/pre-push` wrapper to exec these under sh.
    assert.match(prePush, /^#!\/usr\/bin\/env sh\n/, "pre-push needs a shebang");
    assert.match(preCommit, /^#!\/usr\/bin\/env sh\n/, "pre-commit needs a shebang");
  });
});
