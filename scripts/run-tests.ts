#!/usr/bin/env node
/**
 * Runs the suite under ./tests with the environment the suite owns.
 *
 * Rules, each recorded in docs/agents/lessons/toolchain-and-gates.md:
 * - a test file outside ./tests fails the run, because the runner would never execute it;
 * - the deploy gate leaves out tests/tools/ (external interpreters), shuffles the order
 *   and takes a longer per-test ceiling; a local run is unchanged;
 * - NODE_ENV is pinned to test, and provider keys, webhook URLs, Cloudflare credentials
 *   and GitHub tokens are stripped, so a result never depends on what a shell or a build
 *   container exports.
 */
import path from 'node:path';
import { type ChildProcessByStdio, spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { statSync } from 'node:fs';
import type { Readable } from 'node:stream';

import { isDeployGate } from './deploy-gate.ts';
import { walkFiles } from './walk-files.ts';

type ShardChild = ChildProcessByStdio<null, Readable, Readable>;

export type ShardSummary = { pass: number; fail: number; skip: number; tests: number; files: number };

const TEST_ROOT_ARG = './tests';
const TEST_ROOT = path.resolve(TEST_ROOT_ARG);
const TEST_FILE_PATTERN = /\.(test|spec)\.(c|m)?(t|j)sx?$/;

const inDeployGate = isDeployGate();
// The build container is smaller than a dev machine; slower to give up is the right trade there.
const testTimeoutMs = process.env.BUN_TEST_TIMEOUT_MS ?? (inDeployGate ? "120000" : "60000");

const isTestFile = (file: string): boolean => TEST_FILE_PATTERN.test(path.basename(file));

/** Every test file under ./tests, in directory order. Symlinks are left out, as a `Dirent` walk does. */
const collectTestFiles = (): string[] => walkFiles(TEST_ROOT, { followSymlinks: false }).filter(isTestFile);

if (collectTestFiles().length === 0) {
  console.error('[test-guard] No test files found under ./tests matching Bun test patterns (*.test|*.spec.[jt]s[x]).');
  process.exit(1);
}

// Scanned from the repository root: an allowlist of source roots is how the next stray
// file lands in the directory nobody listed. Only build output and generated artifacts
// are skipped; a genuine second suite belongs here with a note.
const SKIP_DIRECTORIES = new Set([
  'node_modules',
  'tests', // the suite the runner already executes
  'artifacts', // generated capture output
  'coverage',
  'dist',
  'build',
  'out',
  'public',
]);

const strayTestFiles = walkFiles(process.cwd(), {
  followSymlinks: false,
  // Dot-directories are tooling and caches (.next, .wrangler, .git, .husky).
  skip: (name, isDirectory) => isDirectory && (name.startsWith('.') || SKIP_DIRECTORIES.has(name)),
})
  .filter(isTestFile)
  .map((file) => path.relative(process.cwd(), file));

if (strayTestFiles.length > 0) {
  console.error(
    `[test-guard] Test files found outside ./tests, which the runner never executes:\n` +
      strayTestFiles.map((file) => `  - ${file}`).join('\n') +
      `\nMove them under ./tests (fixing their relative imports), delete them if superseded,` +
      `\nor add their directory to SKIP_DIRECTORIES if they are a separate suite with its own runner.`,
  );
  process.exit(1);
}

// Flags that consume the following argv entry, so its value is not mistaken for a path filter.
const VALUE_FLAGS = new Set(['-t', '--test-name-pattern', '--timeout', '--reporter', '--reporter-outfile']);

// Bun treats bare args as path filters; appending ./tests to one would widen the run back out.
function hasPathFilter(args: string[]): boolean {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg || arg === '--') continue;
    if (arg.startsWith('-')) {
      if (VALUE_FLAGS.has(arg)) i += 1;
      continue;
    }
    return true;
  }
  return false;
}

/**
 * A name filter (`-t`) is a filter on tests, not on files, so every shard still receives
 * files where nothing matches. Bun exits non-zero for a file with no matching test, which
 * turned `bun run test -t "<name>"` into a red run under the default shard count. Keep it
 * one process, like a path filter: the caller already named what they want.
 */
function hasNameFilter(args: string[]): boolean {
  return args.some((arg) => arg === '-t' || arg === '--test-name-pattern' || arg.startsWith('--test-name-pattern='));
}

/**
 * The shard count a run should use. A caller who names files or tests gets one process;
 * sharding only makes sense when the run covers the suite.
 */
export function resolveShardCount(args: string[], requestedShards: number): number {
  return hasPathFilter(args) || hasNameFilter(args) ? 1 : requestedShards;
}

/**
 * Whether a run hides the app's own console output (the preload does the hiding; see
 * scripts/test-network-guard.ts). A run that covers the suite does: on 2026-11-09 it
 * printed 740 KB, 95.6% of it three fallback warnings repeated 8,259 times against the
 * network guard, with the one failing test at line 8,914 of 9,206. A run that names files
 * or tests keeps the output, since the caller is reading that file. So does the deploy
 * gate, where rerunning one file costs a push, and `WHETHER_TEST_LOGS=1` anywhere.
 */
export function shouldQuietAppLogs(
  args: string[],
  env: Record<string, string | undefined> = process.env,
  deployGate: boolean = isDeployGate(env),
): boolean {
  if (env.WHETHER_TEST_LOGS === '1' || deployGate) return false;
  return !hasPathFilter(args) && !hasNameFilter(args);
}

/**
 * The flag arguments a shard inherits, with each value flag's value attached. Keeping only
 * tokens that start with `-` dropped `-t`'s pattern, and bun then read the first test file
 * as the pattern.
 */
export function collectFlagArgs(args: string[]): string[] {
  const kept: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg || !arg.startsWith('-')) continue;
    kept.push(arg);
    const next = args[i + 1];
    if (VALUE_FLAGS.has(arg) && next !== undefined) {
      kept.push(next);
      i += 1;
    }
  }
  return kept;
}

/*
 * tests/tools/ holds suites that drive interpreters the build image does not guarantee.
 * They run on every `bun run test`, `bun run check` and pre-push; they do not gate a deploy.
 * The directory is empty today; the guard prints only when it excluded something.
 */
const TOOL_TEST_DIRECTORY = path.join(TEST_ROOT, 'tools');

const extraArgs = process.argv.slice(2);
const excludeToolTests = inDeployGate && !hasPathFilter(extraArgs);

let defaultTargets = [TEST_ROOT_ARG];

if (excludeToolTests) {
  const allTests = collectTestFiles();
  const kept = allTests.filter((file) => !file.startsWith(`${TOOL_TEST_DIRECTORY}${path.sep}`));
  const excluded = allTests.length - kept.length;

  if (excluded > 0) {
    console.log(
      `[test-runner] deploy gate: excluding ${excluded} test file(s) under tests/tools/ ` +
        `(they drive external interpreters the build image does not guarantee). ` +
        `They still run on bun run test, bun run check, and pre-push.`,
    );
  }

  defaultTargets = kept.map((file) => path.relative(process.cwd(), file));
}

const targetArgs = hasPathFilter(extraArgs) ? extraArgs : [...extraArgs, ...defaultTargets];
// Passed only when asked for: `--max-concurrency` bounds `test.concurrent`, which this suite has none of.
const concurrency = process.env.BUN_TEST_CONCURRENCY;
const concurrencyArgs = concurrency ? [`--max-concurrency=${concurrency}`] : [];
// `bun test` defaults NODE_ENV only when it is unset; a build container often sets production.
const testNodeEnv = process.env.WHETHER_TEST_NODE_ENV;
const nodeEnv = testNodeEnv === 'production' || testNodeEnv === 'development' ? testNodeEnv : 'test';
const childEnv: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: nodeEnv };
// Proxied sandboxes set HTTP_PROXY without NO_PROXY, which intercepts 127.0.0.1 fixture servers
// (testNetworkGuard, devServerLib, nearDuplicates) and returns HTTP 400. Always bypass loopback.
const loopbackBypass = ['127.0.0.1', 'localhost', '::1'];
const existingNoProxy = (childEnv.NO_PROXY ?? childEnv.no_proxy ?? '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean);
const mergedNoProxy = [...new Set([...existingNoProxy, ...loopbackBypass])].join(',');
childEnv.NO_PROXY = mergedNoProxy;
childEnv.no_proxy = mergedNoProxy;
// The suite serves its own upstreams. A webhook URL is a credential in its entirety; the
// Cloudflare four are always present in the build container and nowhere else. An agent's
// sandbox often exports a GitHub token, which made a "no token" test read a real one.
for (const key of [
  'FRED_API_KEY',
  'ALPHA_VANTAGE_API_KEY',
  'SLACK_WEBHOOK_URL',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_ANALYTICS_READ_TOKEN',
  'WHETHER_TELEMETRY_DATASET',
  'GITHUB_TOKEN',
  'GH_TOKEN',
]) {
  delete childEnv[key];
}
// Decided here, never inherited: a test that starts this runner must not pass its own verdict on.
const quietAppLogs = shouldQuietAppLogs(extraArgs, process.env, inDeployGate);
if (quietAppLogs) childEnv.WHETHER_TEST_QUIET = '1';
else delete childEnv.WHETHER_TEST_QUIET;

// One process runs every file of a shard, so module state still leaks within it; the gate
// shuffles and bun prints the seed, which BUN_TEST_SEED replays (shard i gets base seed + i).
const randomize = inDeployGate || process.env.BUN_TEST_RANDOMIZE === '1';
const seed = process.env.BUN_TEST_SEED;
const buildOrderArgs = (seed: string | undefined): string[] =>
  seed ? ['--randomize', `--seed=${seed}`] : randomize ? ['--randomize'] : [];

// The gate prints failures only: a line per passing test is ~3,000 lines a build log
// window drops the failure behind. BUN_TEST_ONLY_FAILURES=1 asks for the same anywhere.
const quietArgs = inDeployGate || process.env.BUN_TEST_ONLY_FAILURES === '1' ? ['--only-failures'] : [];

const children: ShardChild[] = [];

/** A shard's counted summary: the `N pass / M fail / K skip` lines and bun's own total line. */
export const parseShardSummary = (output: string): ShardSummary => {
  const counts: ShardSummary = { pass: 0, fail: 0, skip: 0, tests: 0, files: 0 };
  for (const line of output.split('\n')) {
    const count = /^(\d+) (pass|fail|skip)\s*$/.exec(line.trim());
    if (count) {
      const value = Number(count[1]);
      if (count[2] === 'pass') counts.pass = value;
      else if (count[2] === 'fail') counts.fail = value;
      else if (count[2] === 'skip') counts.skip = value;
    }
    const ran = /^Ran (\d+) tests? across (\d+) files?/.exec(line.trim());
    if (ran) {
      counts.tests = Number(ran[1]);
      counts.files = Number(ran[2]);
    }
  }
  return counts;
};

/** Streams a child's stdout/stderr through a `[shard i]` prefix, line-buffered. */
const prefixShardOutput = (child: ShardChild, label: string): void => {
  for (const stream of ['stdout', 'stderr'] as const) {
    let buffered = '';
    child[stream].on('data', (chunk: Buffer | string) => {
      buffered += chunk.toString();
      const lines = buffered.split('\n');
      buffered = lines.pop() ?? '';
      for (const line of lines) process.stdout.write(`[${label}] ${line}\n`);
    });
    child[stream].on('end', () => {
      if (buffered) process.stdout.write(`[${label}] ${buffered}\n`);
    });
  }
};

/** Resolves with the shard's parsed summary once the child closes. */
const collectShardSummary = (child: ShardChild): Promise<ShardSummary> =>
  new Promise((resolve) => {
    let output = '';
    child.stdout.on('data', (chunk: Buffer | string) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer | string) => {
      output += chunk.toString();
    });
    child.on('close', () => resolve(parseShardSummary(output)));
  });

const spawnShard = (shardSeed: string | undefined, files: string[], shardIndex = 0): ShardChild => {
  const orderArgs = buildOrderArgs(shardSeed);
  const child = spawn('bun', ['test', `--timeout=${testTimeoutMs}`, ...concurrencyArgs, ...orderArgs, ...quietArgs, ...files], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: childEnv,
  });
  children.push(child);
  prefixShardOutput(child, `shard ${shardIndex + 1}`);
  return child;
};

const runSingleProcess = (shardSeed: string | undefined, args: string[]): void => {
  const child = spawnShard(shardSeed, args);
  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }

    process.exit(code ?? 1);
  });
};

const shardEnv = Number.parseInt(process.env.BUN_TEST_SHARDS ?? '', 10);
const defaultShards = Math.min(3, Math.max(1, availableParallelism()));
const requestedShards = Number.isFinite(shardEnv) && shardEnv > 0 ? shardEnv : defaultShards;
const shardCount = resolveShardCount(extraArgs, requestedShards);

const runSharded = async (): Promise<void> => {
  const baseSeed = seed !== undefined ? Number.parseInt(seed, 10) : undefined;
  if (seed !== undefined && !Number.isFinite(baseSeed)) {
    console.error(`[test-runner] sharding requires a numeric BUN_TEST_SEED for replay (got "${seed}"); running one process.`);
  }

  const effectiveShards = seed === undefined || Number.isFinite(baseSeed) ? shardCount : 1;
  if (effectiveShards <= 1) {
    runSingleProcess(seed, targetArgs);
    return;
  }

  // Sharding needs individual file paths: bun runs a directory argument wholesale, so
  // every shard would run the whole suite. The gate's defaultTargets are already files;
  // a local run expands them here, exactly as collectTestFiles found them.
  const files = inDeployGate
    ? defaultTargets
    : collectTestFiles().map((file) => path.relative(process.cwd(), file));
  const seedBase = baseSeed ?? Math.floor(Math.random() * 2147483647);
  const flagArgs = collectFlagArgs(targetArgs);
  console.log(`[test-runner] sharding ${files.length} file(s) across ${effectiveShards} processes (seed base ${seedBase}; override with BUN_TEST_SHARDS).`);

  const filesWithSize = files.map((file) => {
    let size = 0;
    try { size = statSync(path.resolve(file)).size; } catch { size = 0; }
    return { file, size };
  });
  filesWithSize.sort((a, b) => b.size - a.size);
  const shardFiles: string[][] = [];
  for (let i = 0; i < effectiveShards; i++) shardFiles.push([]);
  const shardLoad: number[] = [];
  for (let i = 0; i < effectiveShards; i++) shardLoad.push(0);
  for (const { file, size } of filesWithSize) {
    const lightest = shardLoad.indexOf(Math.min(...shardLoad));
    shardFiles[lightest]?.push(file);
    shardLoad[lightest] = (shardLoad[lightest] ?? 0) + size;
  }

  const shards: ShardChild[] = [];
  const shardOutputs: Array<Promise<ShardSummary>> = [];
  for (let index = 0; index < effectiveShards; index += 1) {
    const child = spawnShard(String(seedBase + index), [...flagArgs, ...(shardFiles[index] ?? [])], index);
    shardOutputs.push(collectShardSummary(child));
    shards.push(child);
  }

  const results = await Promise.all(
    shards.map(
      (child) =>
        new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) =>
          child.on('exit', (code, signal) => resolve({ code, signal })),
        ),
    ),
  );
  const summaries = await Promise.all(shardOutputs);

  /* One total for the whole suite: a shard's own summary is that shard's, and whichever
     shard finishes last used to read as the suite's. */
  const totals = summaries.reduce(
    (sum, counts) => ({
      pass: sum.pass + counts.pass,
      fail: sum.fail + counts.fail,
      skip: sum.skip + counts.skip,
      tests: sum.tests + counts.tests,
      files: sum.files + counts.files,
    }),
    { pass: 0, fail: 0, skip: 0, tests: 0, files: 0 },
  );
  console.log(
    `[test-runner] suite total: ${totals.pass} pass, ${totals.fail} fail, ${totals.skip} skip, ` +
      `${totals.tests} test(s) across ${totals.files} file(s) in ${effectiveShards} shard(s).`,
  );

  const signaled = results.find((result) => result.signal);
  if (signaled?.signal) {
    for (const child of children) child.kill(signaled.signal);
    process.kill(process.pid, signaled.signal);
    return;
  }

  const failed = results.filter((result) => (result.code ?? 1) !== 0).length;
  console.log(`[test-runner] ${effectiveShards} shard(s) finished, ${failed} failed.`);
  if (failed > 0 && quietAppLogs) {
    console.log(
      '[test-runner] app console output was hidden for this full run. Rerun a failing file ' +
        '(`bun run test <path>`) to see it, or set WHETHER_TEST_LOGS=1.',
    );
  }
  process.exit(failed > 0 ? 1 : 0);
};

if (import.meta.main) {
  await runSharded();
}
