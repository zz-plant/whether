import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import { GET as getAgentRoute } from "../../app/api/agent/route";
import { GET as getMcpRoute, POST as postMcpRoute } from "../../app/api/mcp/route";
import { stressTestDecisionPlan } from "../../lib/decisionShield";
import type { RegimeAssessment } from "../../lib/regimeEngine";
import { REGIME_LABELS } from "../../lib/regimePresentation";
import { DECISION_VERDICT_LABELS } from "../../lib/decisionShieldConfig";
import { buildAssessmentFixture } from "../fixtures/reportFixtures";
import { serveUnreachableUpstreams } from "../fixtures/unreachableUpstreams";

// The one case that serves the site's own routes reads them on a cold store, which ingests inline.
serveUnreachableUpstreams();

const CLI_PATH = path.join(process.cwd(), "scripts", "whether-cli.mjs");
const DEFAULT_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
const NODE_BIN = (() => {
  const probe = spawnSync("node", ["-p", "process.execPath"], { encoding: "utf8" });
  if (probe.status === 0) {
    const resolved = probe.stdout.trim();
    if (resolved) return resolved;
  }
  return process.execPath || "node";
})();

const resolveServerPort = (server: http.Server) => {
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected test server to bind to a numeric local port");
  }
  return address.port;
};

/*
 * How long one CLI process may run before it is killed. A hang guard, not a speed assertion:
 * the CLI exits in about 0.25s, but this file spawns ~60 Node processes while two other test
 * shards run, and on the deploy gate's builder one `doctor` call was killed at the old 10s cap
 * (2026-11-11, build a8ba70f1; the same seed passes locally). bun's own per-test timeout is 60s
 * locally and 120s in the deploy gate, so 30s still catches a real hang well before it.
 */
const CLI_TIMEOUT_MS = 30_000;

/** `input`, when given, is piped to the CLI's stdin; without it stdin is closed. */
const runCli = (args: string[], options: { env?: NodeJS.ProcessEnv; input?: string } = {}) =>
  new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(NODE_BIN, [CLI_PATH, ...args], {
      env: options.env ?? process.env,
      stdio: [options.input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    if (options.input !== undefined) child.stdin?.end(options.input);

    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGTERM");
      resolve({
        status: null,
        stdout,
        stderr: `${stderr}\n[runCli] killed after ${CLI_TIMEOUT_MS}ms: whether ${args.join(" ")}`,
      });
    }, CLI_TIMEOUT_MS);

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += String(chunk);
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (status: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status, stdout, stderr });
    });
  });

const runCliWithRetries = async (
  args: string[],
  options: { env?: NodeJS.ProcessEnv } = {},
  attempts = 3,
) => {
  let lastResult: { status: number | null; stdout: string; stderr: string } | null = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    lastResult = await runCli(args, options);
    if (lastResult?.status === 0) return lastResult;
    await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
  }
  return lastResult ?? { status: null, stdout: "", stderr: "no result" };
};

const buildIsolatedEnv = (overrides: Partial<NodeJS.ProcessEnv> = {}) => {
  const pathValue = process.env.PATH ?? process.env.Path ?? DEFAULT_PATH;
  const env = {
    PATH: pathValue,
    Path: pathValue,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    SystemRoot: process.env.SystemRoot,
    ...overrides,
  } as NodeJS.ProcessEnv;
  delete env.WHETHER_API_URL;
  delete env.WHETHER_API_KEY;
  delete env.WHETHER_TOKEN;
  delete env.HTTP_PROXY;
  delete env.HTTPS_PROXY;
  delete env.ALL_PROXY;
  delete env.NO_PROXY;
  return env;
};

const inHome = (homeDir: string) => ({ env: buildIsolatedEnv({ HOME: homeDir }) });

const sendJson = (res: http.ServerResponse, body: unknown, status = 200) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

/** Answers a URL prefix with a JSON body, 200 unless the third entry says otherwise. */
type JsonRoute = readonly [prefix: string, body: unknown, status?: number];

const jsonRoutes = (...routes: JsonRoute[]): http.RequestListener => (req, res) => {
  const route = routes.find(([prefix]) => (req.url ?? "").startsWith(prefix));
  if (route) {
    sendJson(res, route[1], route[2]);
    return;
  }
  res.writeHead(404);
  res.end();
};

const alwaysJson = (body: unknown): http.RequestListener => (_req, res) => sendJson(res, body);

const closeServer = (server: http.Server) => new Promise<void>((resolve) => server.close(() => resolve()));

/** A local API for one case, on a port of its own, keeping the URLs it was asked for (a POST's prefixed "POST "). */
const startApi = async (respond: http.RequestListener) => {
  const requests: string[] = [];
  const server = http.createServer((req, res) => {
    requests.push(req.method === "POST" ? `POST ${req.url ?? ""}` : (req.url ?? ""));
    respond(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { baseUrl: `http://127.0.0.1:${resolveServerPort(server)}`, requests, close: () => closeServer(server) };
};

/** What /api/cli/status answers where a case needs only a live answer, not particular words. */
const liveStatus = (overrides: Record<string, unknown> = {}) => ({
  version: "v1",
  regime: "Current",
  cyclePhase: "Now",
  confidence: { label: "HIGH", score: 93 },
  trend: "stable",
  decisionStability: "stable",
  updatedAt: "live",
  call: { summary: "live summary", do: ["go"], avoid: ["wait"], flipConditions: ["n/a"] },
  ...overrides,
});

const guardedStatus = (view: string, extra: Record<string, unknown> = {}) => ({
  version: "v1",
  view,
  regime: "Guarded",
  cyclePhase: "Late",
  confidence: { label: "MED", score: 66 },
  trend: "Deteriorating",
  decisionStability: "unstable",
  updatedAt: "2026-03-12T12:00:00.000Z",
  freshness: { line: "Updated 2026-03-12T12:00:00.000Z · live · mixed-reliability" },
  call: { summary: "Stage decisions", do: ["Do x"], avoid: ["Avoid y"], flipConditions: ["tightness < 60"] },
  ...extra,
  degraded: false,
});

const slackBrief = () => ({
  brief: "Weekly operator brief\n- Stage fixed-cost approvals.",
  recordDate: "2026-03-12",
  generatedAt: "2026-03-12T12:00:00.000Z",
});

const tempHome = () => fs.mkdtempSync(path.join(os.tmpdir(), "whether-cli-home-"));

const listenOnPreferredLocalPort = async (server: http.Server, preferredPorts = [3002, 3003, 3004, 3005]) => {
  for (const port of preferredPorts) {
    const opened = await new Promise<boolean>((resolve, reject) => {
      const onError = (error: NodeJS.ErrnoException) => {
        server.off("listening", onListening);
        if (error.code === "EADDRINUSE" || error.code === "EACCES") {
          resolve(false);
          return;
        }
        reject(error);
      };
      const onListening = () => {
        server.off("error", onError);
        resolve(true);
      };

      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(port, "127.0.0.1");
    });

    if (opened) return port;
  }

  throw new Error(`Unable to bind test server to local discovery ports: ${preferredPorts.join(", ")}`);
};

describe("whether cli", () => {
  it("prints expanded help", async () => {
    const result = await runCli(["--help"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Whether CLI/);
    assert.match(result.stdout, /status/);
    assert.match(result.stdout, /export/);
    assert.match(result.stdout, /share/);
  });




  it("install fails in non-interactive shells without --yes/--ci", async () => {
    const homeDir = tempHome();
    const result = await runCli(["install"], inHome(homeDir));
    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Non-interactive shell detected/);
    assert.match(result.stderr, /--yes/);
  });

  it("install supports --ci and writes config for automation", async () => {
    const homeDir = tempHome();
    const install = await runCli(["install", "--ci", "--api-base-url", "http://127.0.0.1:4321", "--token", "ci-token"], inHome(homeDir));

    assert.equal(install.status, 0);

    const readConfig = await runCli(["config", "--json"], inHome(homeDir));

    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(readConfig.status, 0);
    const parsed = JSON.parse(readConfig.stdout);
    assert.equal(parsed.api_base_url, "http://127.0.0.1:4321");
    assert.equal(parsed.token, "ci-token");
  });

  it("prints semantic version with --version", async () => {
    const result = await runCli(["--version"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout.trim(), /^\d+\.\d+\.\d+$/);
    assert.equal(result.stderr, "");
  });

  it("prints installable completion scripts for bash and zsh", async () => {
    const [bash, zsh] = await Promise.all([
      runCli(["completion", "--shell", "bash"]),
      runCli(["completion", "--shell", "zsh"]),
    ]);

    assert.equal(bash.status, 0);
    assert.match(bash.stdout, /complete -F _whether_completion whether/);
    assert.equal(zsh.status, 0);
    assert.match(zsh.stdout, /compdef _whether_completion whether/);
  });

  it("ping reports healthy API for smoke checks", async () => {
    const api = await startApi(jsonRoutes(["/api/health", { status: "ok" }]));
    const result = await runCli(["ping", "--api-base-url", api.baseUrl, "--json"]);
    await api.close();

    assert.equal(result.status, 0);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.status, "ok");
    assert.equal(result.stderr, "");
  });

  it("ping treats degraded API health as reachable", async () => {
    const api = await startApi(jsonRoutes(["/api/health", { status: "degraded" }, 503]));
    const result = await runCli(["ping", "--no-local-discovery", "--api-base-url", api.baseUrl, "--json"]);
    await api.close();

    assert.equal(result.status, 0);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.status, "degraded");
    assert.equal(parsed.degraded, true);
    assert.equal(result.stderr, "");
  });

  it("smoke brief --json stays machine-readable without stderr noise", async () => {
    const api = await startApi(jsonRoutes(["/api/brief", {
      brief: "Weekly operator brief\n- Stage fixed-cost approvals.",
      generatedAt: "2026-03-12T12:00:00.000Z",
    }]));
    const result = await runCli(["brief", "--no-local-discovery", "--api-base-url", api.baseUrl, "--json"]);
    await api.close();

    assert.equal(result.status, 0);
    const parsed = JSON.parse(result.stdout);
    assert.match(parsed.brief, /Weekly operator brief/);
    assert.match(parsed.brief, /Stage fixed-cost approvals/);
    assert.equal("variant" in parsed, false);
    assert.equal("rendered" in parsed, false);
    assert.equal(result.stderr, "");
    // eslint-disable-next-line no-control-regex -- the escape byte is the point of the check
    assert.doesNotMatch(result.stdout, /\u001b\[/);
  });

  it("agent --json forwards the canonical backend payload and cadence selection", async () => {
    const api = await startApi((req, res) => {
      if ((req.url ?? "").startsWith("/api/agent")) {
        const url = new URL(req.url ?? "/", "http://localhost");
        const cadence = url.searchParams.get("cadence") ?? "weekly";
        sendJson(res, {
          cadence,
          defaultCadence: "weekly",
          supportedCadences: ["weekly", "monthly", "quarterly", "yearly"],
          decision_delta: {
            summary: `${cadence} delta summary`,
          },
          flip_watch: {
            flip_trigger: `${cadence} flip trigger`,
          },
          copy: `${cadence} copy`,
          recordDateLabel: "Week of 2026-03-12",
          generatedAt: "2026-03-12T12:00:00.000Z",
          summaryHash: cadence === "monthly" ? "monthly-hash" : "weekly-hash",
          links: {
            self: `/api/agent?cadence=${cadence}`,
            llms: "/llms.txt",
            discovery: "/.well-known/whether-agent.json",
          },
          agentHandoff: {
            payload: {
              posture: "guarded",
              decision_delta: { summary: `${cadence} nested delta summary` },
              flip_watch: { flip_trigger: `${cadence} nested flip trigger` },
            },
            prompt: `Prompt for ${cadence}`,
          },
          version: "v1",
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    const weekly = await runCli(["agent", "--json", "--api-base-url", api.baseUrl]);
    const monthly = await runCli(["agent", "monthly", "--json", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(weekly.status, 0);
    assert.equal(monthly.status, 0);

    const weeklyParsed = JSON.parse(weekly.stdout);
    const monthlyParsed = JSON.parse(monthly.stdout);
    assert.equal(weeklyParsed.cadence, "weekly");
    assert.equal(weeklyParsed.agentHandoff.prompt, "Prompt for weekly");
    assert.equal(weeklyParsed.agentHandoff.payload.decision_delta.summary, "weekly nested delta summary");
    assert.equal(monthlyParsed.cadence, "monthly");
    assert.equal(monthlyParsed.agentHandoff.payload.flip_watch.flip_trigger, "monthly nested flip trigger");
    assert.equal(monthlyParsed.summaryHash, "monthly-hash");
    assert.ok(api.requests.includes("/api/agent?cadence=weekly"));
    assert.ok(api.requests.includes("/api/agent?cadence=monthly"));
  });

  it("agent renders a readable handoff summary in text mode", async () => {
    const api = await startApi(jsonRoutes(["/api/agent", {
      cadence: "weekly",
      defaultCadence: "weekly",
      supportedCadences: ["weekly", "monthly", "quarterly", "yearly"],
      decision_delta: {
        summary: "Top-level decision delta",
      },
      flip_watch: {
        flip_trigger: "Top-level flip trigger",
      },
      copy: "Weekly operator handoff",
      recordDateLabel: "Week of 2026-03-12",
      generatedAt: "2026-03-12T12:00:00.000Z",
      summaryHash: "weekly-hash",
      links: {
        self: "/api/agent?cadence=weekly",
        llms: "/llms.txt",
        discovery: "/.well-known/whether-agent.json",
      },
      agentHandoff: {
        payload: {
          posture: "guarded",
          decision_delta: { summary: "Nested decision delta" },
          flip_watch: { flip_trigger: "Nested flip trigger" },
        },
        prompt: "Give me the weekly operator summary.",
      },
      version: "v1",
    }]));
    const result = await runCli(["agent", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 0);
    assert.match(result.stdout, /Cadence: weekly/);
    assert.match(result.stdout, /Decision delta: Nested decision delta/);
    assert.match(result.stdout, /Conditions change if: Nested flip trigger/);
    assert.match(result.stdout, /Copy:/);
    assert.match(result.stdout, /Agent prompt:/);
    assert.match(result.stdout, /Give me the weekly operator summary\./);
  });

  it("agent rejects unsupported cadence values with a clear error", async () => {
    const result = await runCli(["agent", "daily"]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Invalid cadence "daily"/);
    assert.match(result.stderr, /weekly, monthly, quarterly, yearly/);
  });

  it("returns exit code 5 for invalid scenario input", async () => {
    const result = await runCli(["scenario", "--tightness", "oops"]);
    assert.equal(result.status, 5);
  });

  it("prints subcommand help", async () => {
    const result = await runCli(["call", "--help"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Usage: whether call/);
  });

  it("status forwards asOf and supported params materially change output", async () => {
    const api = await startApi((req, res) => {
      if ((req.url ?? "").startsWith("/api/cli/status")) {
        const url = new URL(req.url ?? "/", "http://localhost");
        const asOf = url.searchParams.get("asOf");
        const body = asOf
          ? {
              version: "v1",
              regime: "Historical",
              cyclePhase: "Late",
              confidence: { label: "LOW", score: 41 },
              trend: "deteriorating",
              decisionStability: "unstable",
              updatedAt: asOf,
              call: { summary: "historical summary", do: ["hold"], avoid: ["expand"], flipConditions: ["n/a"] },
            }
          : liveStatus();
        sendJson(res, body);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const live = await runCli(["status", "--api-base-url", api.baseUrl, "--json"]);
    const historical = await runCli(["status", "--api-base-url", api.baseUrl, "--json", "--as-of", "2024-07"]);

    await api.close();

    assert.equal(live.status, 0);
    assert.equal(historical.status, 0);
    assert.match(live.stdout, /"updatedAt": "live"/);
    assert.match(historical.stdout, /"updatedAt": "2024-07"/);
    assert.ok(api.requests.some((url) => url === "/api/cli/status"));
    assert.ok(api.requests.some((url) => url.includes("/api/cli/status?asOf=2024-07")));
  });

  it("status writes requested output files without treating the path like an output format", async () => {
    const homeDir = tempHome();
    const outputPath = path.join(homeDir, "status.json");
    const api = await startApi(jsonRoutes(["/api/cli/status", liveStatus({ degraded: false })]));
    const result = await runCli(["status", "--json", "--output", outputPath, "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 0);
    const stdout = JSON.parse(result.stdout);
    const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));
    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(stdout.updatedAt, "live");
    assert.equal(written.updatedAt, "live");
  });

  it("reads by default from the address `bun run dev` serves, the one the README gives", () => {
    /* Configuration: nothing renders it, and starting the real server here would take a port. */
    const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
    const launch = JSON.parse(read(".claude/launch.json"));
    assert.match(read("vite.config.ts"), /server: \{ host: "127\.0\.0\.1", port: 3000 \}/);
    assert.match(read("scripts/whether-cli.mjs"), /const DEFAULT_API_BASE_URL = "http:\/\/localhost:3000"/);
    assert.ok(read("README.md").includes("http://localhost:3000"));
    assert.equal(launch.configurations.find((entry: { name: string }) => entry.name === "whether-dev")?.port, 3000);
  });

  it("prints status in the site's words and keeps the API's fields for --json", async () => {
    const api = await startApi(alwaysJson({
      version: "v1",
      regime: "Cloudy",
      cyclePhase: "Mid (Fragile)",
      confidence: { label: "LOW", score: 60 },
      trend: "Deteriorating",
      decisionStability: "unstable",
      updatedAt: "2026-11-02T02:00:00.000Z",
      freshness: { line: "Updated 2026-11-02T02:00:00.000Z · live · room before a change: little" },
      call: { summary: "Protect revenue.", do: ["Keep customers"], avoid: ["New markets"], flipConditions: ["Funding pressure at or below 70"] },
      degraded: false,
    }));
    const text = await runCli(["status", "--api-base-url", api.baseUrl]);
    const compact = await runCli(["status", "--compact", "--api-base-url", api.baseUrl]);
    const json = await runCli(["status", "--json", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(text.status, 0);
    assert.match(text.stdout, /Conditions: Cloudy/);
    assert.match(text.stdout, /This Week's Guidance:\nProtect revenue\./);
    assert.match(text.stdout, /Conditions Change If:\n- Funding pressure at or below 70/);
    assert.match(compact.stdout, /Conditions change if: Funding pressure at or below 70/);
    for (const output of [text.stdout, compact.stdout]) {
      assert.doesNotMatch(output, /Regime|Cycle Phase|Margin|Decision Stability|Flip|Call:|LOW/);
    }

    const parsed = JSON.parse(json.stdout);
    assert.equal(parsed.regime, "Cloudy");
    assert.equal(parsed.cyclePhase, "Mid (Fragile)");
    assert.equal(parsed.decisionStability, "unstable");
    assert.deepEqual(parsed.confidence, { label: "LOW", score: 60 });
  });

  it("auto-discovers a healthy local API when the default localhost port is unavailable", async () => {
    const homeDir = tempHome();
    const server = http.createServer(jsonRoutes(
      ["/api/health", { status: "ok" }],
      ["/api/cli/status", liveStatus({
        freshness: { line: "Updated live" },
        call: { summary: "live summary", do: ["go now", "protect margin"], avoid: ["wait"], flipConditions: ["risk appetite > 55"] },
        degraded: false,
      })],
    ));

    const port = await listenOnPreferredLocalPort(server);
    const result = await runCli(["status", "--compact", "--json"], {
      env: buildIsolatedEnv({
        HOME: homeDir,
        WHETHER_LOCAL_API_PORT_CANDIDATES: String(port),
      }),
    });
    await closeServer(server);
    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(result.status, 0);
    const parsed = JSON.parse(result.stdout);
    assert.equal(port >= 3002, true);
    assert.equal(parsed.regime, "Current");
    assert.equal(parsed.decision, "live summary");
    assert.equal(parsed.flipTrigger, "risk appetite > 55");
    assert.equal(parsed.freshness, "Updated live");
  });


  it("maps auth category with remediation and preserves cause", async () => {
    const api = await startApi(jsonRoutes(["/api/cli/status", { error: "unauthorized" }, 401]));
    const result = await runCli(["status", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 2);
    assert.match(result.stderr, /auth: Authentication failed \(missing key\)\./);
    assert.match(result.stderr, /WHETHER_API_KEY/);
    assert.match(result.stderr, /whether auth login --token <token>/);
    assert.match(result.stderr, /Cause: HTTP 401 for \/api\/cli\/status/);
  });

  it("maps forbidden category with remediation and preserves cause", async () => {
    const api = await startApi(jsonRoutes(["/api/cli/status", { error: "forbidden" }, 403]));
    const result = await runCli(["status", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 2);
    assert.match(result.stderr, /forbidden: Access denied by API \(invalid scope\)\./);
    assert.match(result.stderr, /WHETHER_API_KEY/);
    assert.match(result.stderr, /--token/);
    assert.match(result.stderr, /Cause: HTTP 403 for \/api\/cli\/status/);
  });

  it("maps rate limit category with remediation and preserves cause", async () => {
    const api = await startApi(jsonRoutes(["/api/cli/status", { error: "too_many_requests" }, 429]));
    const result = await runCli(["status", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 7);
    assert.match(result.stderr, /rate limit: Request quota exceeded\./);
    assert.match(result.stderr, /--watch --interval 120/);
    assert.match(result.stderr, /Cause: HTTP 429 for \/api\/cli\/status/);
  });

  it("maps server fault category with remediation and preserves cause", async () => {
    const api = await startApi(jsonRoutes(["/api/cli/status", { error: "downstream_unavailable" }, 503]));
    const result = await runCli(["status", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 7);
    assert.match(result.stderr, /server fault: API returned 503\./);
    assert.match(result.stderr, /whether doctor/);
    assert.match(result.stderr, /\/api\/health/);
    assert.match(result.stderr, /Cause: HTTP 503 for \/api\/cli\/status/);
  });

  it("maps network category with remediation and preserves original fetch cause", async () => {
    const result = await runCli(["status", "--api-base-url", "http://127.0.0.1:1"]);

    assert.equal(result.status, 6);
    assert.match(result.stderr, /network: Unable to reach Whether API\./);
    assert.match(result.stderr, /WHETHER_API_URL/);
    assert.match(result.stderr, /--api-base-url/);
    assert.match(result.stderr, /Cause:/);
  });



  it("ping maps auth failures to auth exit semantics", async () => {
    const api = await startApi(jsonRoutes(["/api/health", { error: "unauthorized" }, 401]));
    const result = await runCli(["ping", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 2);
    assert.match(result.stderr, /auth: Authentication failed \(missing key\)\./);
  });

  /* /api/health answers a stale live feed with a 200 "degraded" (the site still serves), so
     doctor reads the body, not only a 503, or it reports "ok" beside health: "degraded". */
  for (const httpStatus of [503, 200]) {
    it(`doctor warns on degraded health sent with HTTP ${httpStatus}`, async () => {
      const api = await startApi(jsonRoutes(["/api/health", { status: "degraded" }, httpStatus]));
      const result = await runCli(["doctor", "--api-base-url", api.baseUrl, "--json"]);
      await api.close();

      assert.equal(result.status, 0);
      const parsed = JSON.parse(result.stdout);
      assert.equal(parsed[0]?.name, "api/health");
      assert.equal(parsed[0]?.status, "warning");
      assert.equal(parsed[0]?.health, "degraded");
      assert.match(parsed[0]?.message, /reachable but degraded/i);
    });
  }

  it("doctor keeps non-degraded health failures as error", async () => {
    const api = await startApi(jsonRoutes(["/api/health", { status: "down" }, 503]));
    const result = await runCli(["doctor", "--api-base-url", api.baseUrl, "--json"]);
    await api.close();

    assert.equal(result.status, 0);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed[0]?.name, "api/health");
    assert.equal(parsed[0]?.status, "error");
    assert.match(parsed[0]?.message, /API returned 503/);
  });

  it("share email renders a ready-to-send subject and body", async () => {
    const api = await startApi(jsonRoutes(["/api/brief/slack", slackBrief()]));
    const result = await runCli(["share", "email", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 0);
    assert.match(result.stdout, /Subject: Whether weekly brief/);
    assert.match(result.stdout, /Weekly operator brief/);
    assert.match(result.stdout, /Stage fixed-cost approvals/);
  });

  it("share slack --json returns blocks and metadata for automation", async () => {
    const api = await startApi(jsonRoutes(
      ["/api/brief/slack", slackBrief()],
      ["/api/integrations/weekly-mandate?target=slack", {
        target: "slack",
        payload: {
          blocks: [{ type: "header", text: { type: "plain_text", text: "Weekly mandate" } }],
          metadata: { title: "Weekly mandate", markdown: "## Weekly mandate" },
        },
      }],
    ));
    const result = await runCli(["share", "slack", "--json", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 0);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.channel, "slack");
    assert.equal(parsed.blocks[0]?.type, "header");
    assert.equal(parsed.metadata?.title, "Weekly mandate");
  });

  it("maps expired and invalid API key errors with actionable remediation", async () => {
    const api = await startApi((req, res) => {
      if ((req.url ?? "").startsWith("/api/cli/status")) {
        const auth = req.headers.authorization ?? "";
        if (auth.includes("expired-token")) {
          sendJson(res, { error: "token_expired" }, 401);
          return;
        }
        sendJson(res, { error: "invalid_token" }, 401);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const expired = await runCli(["status", "--api-base-url", api.baseUrl], {
      env: { ...process.env, WHETHER_API_KEY: "expired-token" },
    });
    const invalid = await runCli(["status", "--api-base-url", api.baseUrl], {
      env: { ...process.env, WHETHER_API_KEY: "invalid-token" },
    });
    await api.close();

    assert.equal(expired.status, 2);
    assert.match(expired.stderr, /auth: Authentication failed \(expired key\)\./);
    assert.match(expired.stderr, /Token expired\./);
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /auth: Authentication failed \(invalid key\)\./);
    assert.match(invalid.stderr, /Token is invalid\./);
  });

  it("auth login accepts WHETHER_API_KEY in env when --token is omitted", async () => {
    const homeDir = tempHome();
    const login = await runCli(["auth", "login"], {
      env: { ...buildIsolatedEnv({ HOME: homeDir }), WHETHER_API_KEY: "env-api-key" },
    });

    const status = await runCli(["auth", "status", "--json"], inHome(homeDir));

    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(login.status, 0);
    assert.equal(status.status, 0);
    const parsed = JSON.parse(status.stdout);
    assert.equal(parsed.authenticated, true);
    assert.equal(parsed.source, "config");
  });

  it("auth status returns machine-readable output and clear exit codes", async () => {
    const homeDir = tempHome();
    const [missing, withEnv] = await Promise.all([
      runCli(["auth", "status", "--json"], inHome(homeDir)),
      runCli(["auth", "status", "--json"], { env: { ...buildIsolatedEnv({ HOME: homeDir }), WHETHER_API_KEY: "present" } }),
    ]);

    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(missing.status, 2);
    const missingParsed = JSON.parse(missing.stdout);
    assert.equal(missingParsed.authenticated, false);
    assert.equal(missingParsed.source, "none");

    assert.equal(withEnv.status, 0);
    const envParsed = JSON.parse(withEnv.stdout);
    assert.equal(envParsed.authenticated, true);
    assert.equal(envParsed.source, "env");
  });

  it("company select persists stage and company status reuses that saved context", async () => {
    const homeDir = tempHome();
    const api = await startApi(jsonRoutes(["/api/cli/status", liveStatus({ freshness: { line: "Updated live" }, degraded: false })]));

    const select = await runCliWithRetries(["company", "select", "acme", "--stage", "seed", "--api-base-url", api.baseUrl], inHome(homeDir));
    const status = await runCliWithRetries(["company", "status", "--api-base-url", api.baseUrl], inHome(homeDir));

    await api.close();
    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(select.status, 0, select.stderr);
    assert.equal(status.status, 0, status.stderr);
    assert.match(status.stdout, /Company context: acme/);
    assert.match(status.stdout, /stage seed/);
    assert.match(status.stdout, /Whether — Current Status/);
  });

  it("company status --json preserves backend payload without local context wrappers", async () => {
    const homeDir = tempHome();
    const api = await startApi(jsonRoutes(["/api/cli/status", liveStatus({ freshness: { line: "Updated live" }, degraded: false })]));

    const select = await runCliWithRetries(["company", "select", "acme", "--stage", "seed", "--api-base-url", api.baseUrl], inHome(homeDir));
    const status = await runCliWithRetries(["company", "status", "--json", "--api-base-url", api.baseUrl], inHome(homeDir));

    await api.close();
    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(select.status, 0, select.stderr);
    assert.equal(status.status, 0, status.stderr);
    const parsed = JSON.parse(status.stdout);
    assert.equal(parsed.updatedAt, "live");
    assert.equal("context" in parsed, false);
  });

  it("agent extraction flags return compact, payload, skills, and prompt views", async () => {
    const api = await startApi(jsonRoutes(["/api/agent", {
      cadence: "weekly",
      recordDateLabel: "Week of 2026-03-12",
      generatedAt: "2026-03-12T12:00:00.000Z",
      summaryHash: "weekly-hash",
      summary: { summary: "Compact weekly summary." },
      links: { self: "/api/agent?cadence=weekly" },
      skills: [{ id: "top-level-skill", label: "Top level", purpose: "Fallback skill", outputs: ["note"] }],
      agentHandoff: {
        payload: {
          decision_delta: { summary: "Tighten approvals now." },
          flip_watch: { flip_trigger: "Risk appetite > 55" },
          skills: [{ id: "decision-delta", label: "Decision delta", purpose: "Summarize the change", outputs: ["delta_brief"] }],
        },
        prompt: "Draft the weekly operator handoff.",
      },
    }]));
    const compact = await runCli(["agent", "--compact", "--json", "--api-base-url", api.baseUrl]);
    const payload = await runCli(["agent", "--payload-only", "--json", "--api-base-url", api.baseUrl]);
    const skills = await runCli(["agent", "--skills-only", "--json", "--api-base-url", api.baseUrl]);
    const prompt = await runCli(["agent", "--prompt-only", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(compact.status, 0);
    assert.equal(payload.status, 0);
    assert.equal(skills.status, 0);
    assert.equal(prompt.status, 0);

    const compactParsed = JSON.parse(compact.stdout);
    const payloadParsed = JSON.parse(payload.stdout);
    const skillsParsed = JSON.parse(skills.stdout);

    assert.equal(compactParsed.summaryHash, "weekly-hash");
    assert.equal(compactParsed.decisionDelta, "Tighten approvals now.");
    assert.equal(compactParsed.flipWatch, "Risk appetite > 55");
    assert.equal(compactParsed.skills[0]?.id, "decision-delta");

    assert.equal(payloadParsed.decision_delta.summary, "Tighten approvals now.");
    assert.equal(payloadParsed.flip_watch.flip_trigger, "Risk appetite > 55");

    assert.equal(skillsParsed[0]?.id, "decision-delta");
    assert.match(prompt.stdout, /Draft the weekly operator handoff\./);
  });

  it("export pdf writes a real pdf artifact to the requested path", async () => {
    const homeDir = tempHome();
    const outputPath = path.join(homeDir, "briefing.pdf");
    const api = await startApi(jsonRoutes(
      ["/api/cli/status", {
        version: "v1",
        regime: "Guarded Expansion",
        cyclePhase: "Late",
        confidence: { label: "MED", score: 66 },
        trend: "Deteriorating",
        decisionStability: "unstable",
        updatedAt: "2026-03-12T12:00:00.000Z",
        freshness: { line: "Updated 2026-03-12T12:00:00.000Z · live · mixed-reliability" },
        call: {
          summary: "Stage decisions",
          do: ["Do x"],
          avoid: ["Avoid y"],
          flipConditions: ["tightness ≤ 60"],
        },
        degraded: false,
      }],
      ["/api/cli/changes", {
        version: "v1",
        generatedAt: "2026-03-12T12:10:00.000Z",
        freshness: { line: "Updated 2026-03-12T12:00:00.000Z · live · mixed-reliability" },
        changed: [{ metric: "tightness", from: 62, to: 60, direction: "down", impact: "negative" }],
        revisit: ["Recheck approvals"],
        flip: [{ condition: "tightness ≤ 60", distance: 0 }],
        degraded: false,
      }],
      ["/api/brief/slack", slackBrief()],
    ));
    const result = await runCli(["export", "pdf", "--output", outputPath, "--api-base-url", api.baseUrl]);
    await api.close();

    const written = fs.readFileSync(outputPath);
    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(result.status, 0);
    assert.match(result.stdout, /Wrote PDF briefing to/);
    assert.equal(written.subarray(0, 4).toString("utf8"), "%PDF");
  });

  it("auth status --check validates token against authenticated endpoint", async () => {
    const api = await startApi((req, res) => {
      if ((req.url ?? "") === "/api/auth/status") {
        const authHeader = req.headers.authorization ?? "";
        if (authHeader === "Bearer valid-token") {
          sendJson(res, { ok: true, authenticated: true });
          return;
        }
        sendJson(res, { error: "invalid_token" }, 401);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const valid = await runCli(["auth", "status", "--check", "--api-base-url", api.baseUrl], {
      env: { ...process.env, WHETHER_API_KEY: "valid-token" },
    });

    const invalid = await runCli(["auth", "status", "--check", "--api-base-url", api.baseUrl], {
      env: { ...process.env, WHETHER_API_KEY: "invalid-token" },
    });

    await api.close();

    assert.ok(api.requests.every((url) => url === "/api/auth/status"));
    assert.equal(valid.status, 0);
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /auth: Authentication failed \(invalid key\)\./);
  });

  it("ping maps network failures to network exit semantics", async () => {
    const result = await runCli(["ping", "--api-base-url", "http://127.0.0.1:1"]);

    assert.equal(result.status, 6);
    assert.match(result.stderr, /network: Unable to reach Whether API\./);
  });

  it("doctor reports resolved API base URL and token source when URL is explicitly provided", async () => {
    const homeDir = tempHome();
    const api = await startApi(jsonRoutes(["/api/health", { status: "ok" }]));
    const result = await runCliWithRetries(["doctor", "--json", "--api-base-url", api.baseUrl], inHome(homeDir));
    await api.close();
    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.equal(result.status, 0, result.stderr);
    const parsed = JSON.parse(result.stdout);
    assert.ok(Array.isArray(parsed), "doctor --json should return a checks array");
    const healthCheck = parsed.find((check) => Boolean(check) && typeof check === "object" && "name" in check && check.name === "api/health");
    const apiBaseUrlCheck = parsed.find((check) => Boolean(check) && typeof check === "object" && "name" in check && check.name === "apiBaseUrl");
    const authCheck = parsed.find((check) => Boolean(check) && typeof check === "object" && "name" in check && check.name === "auth");

    assert.ok(healthCheck);
    assert.equal(healthCheck?.autodiscovered, false);
    assert.equal(healthCheck?.apiBaseUrl, api.baseUrl);
    assert.ok(apiBaseUrlCheck);
    assert.equal(apiBaseUrlCheck?.source, "flag");
    assert.ok(authCheck);
    assert.equal(authCheck?.authenticated, false);
  });

  it("status does not pass unsupported flags to the status endpoint", async () => {
    const api = await startApi(jsonRoutes(["/api/cli/status", guardedStatus("default")]));
    const result = await runCli(["status", "--api-base-url", api.baseUrl, "--company", "acme", "--stage", "seed"]);
    await api.close();

    assert.equal(result.status, 0);
    assert.ok(api.requests.some((url) => url === "/api/cli/status"));
    assert.ok(api.requests.every((url) => !url.includes("company=") && !url.includes("stage=")));
  });


  it("history forwards weeks to API and prints server-bounded metadata", async () => {
    const api = await startApi(jsonRoutes(["/api/cli/history", {
      version: "v1",
      generatedAt: new Date().toISOString(),
      requestedWeeks: 99,
      windowWeeks: 52,
      maxWeeks: 52,
      truncatedToMax: true,
      history: [{ recordDate: "2026-03-10", regime: "Guarded", confidenceLabel: "MED", trend: "stable" }],
      degraded: false,
    }]));
    const result = await runCli(["history", "--weeks", "99", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 0);
    assert.ok(api.requests.some((url) => url.includes("/api/cli/history?weeks=99")));
    assert.match(result.stdout, /max 52/);
  });

  it("status --verbose requests expanded contract and renders bounded decision section", async () => {
    const api = await startApi(jsonRoutes(["/api/cli/status", guardedStatus("expanded", {
      boundedDecision: {
        guardrailThreshold: "Keep fixed-cost approvals staged.",
        reversalTrigger: "Re-open only after two confirming reads.",
        flipConditionsCompact: ["tightness < 60"],
        topDeltas: [{ metric: "tightness", direction: "down", delta: -1.5 }],
      },
    })]));
    const result = await runCli(["status", "--verbose", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 0);
    assert.ok(api.requests.some((url) => url.includes("/api/cli/status?view=expanded")));
    assert.match(result.stdout, /Decision detail:/);
  });

  it("forwards only route-supported params for each CLI command endpoint", async () => {
    const api = await startApi(jsonRoutes(
      ["/api/cli/status", {
        version: "v1", view: "expanded", regime: "Guarded", cyclePhase: "Late",
        confidence: { label: "MED", score: 66 }, trend: "Deteriorating", decisionStability: "unstable",
        updatedAt: "2026-03-12T12:00:00.000Z", freshness: { line: "Updated" },
        call: { summary: "Stage decisions", do: ["Do x"], avoid: ["Avoid y"], flipConditions: ["tightness < 60"] },
        boundedDecision: { guardrailThreshold: "Keep staged", reversalTrigger: "Re-open later", flipConditionsCompact: ["tightness < 60"], topDeltas: [{ metric: "tightness", direction: "down", delta: -1.5 }] },
        degraded: false,
      }],
      ["/api/cli/call", { call: "Stage", leadershipShould: ["Do x"], watch: ["Watch y"], freshness: { line: "Updated" } }],
      ["/api/cli/changes", { changed: [], revisit: [], flip: [], freshness: { line: "Updated" } }],
      ["/api/cli/diagnostics", { version: "v1", generatedAt: new Date().toISOString(), topDrivers: [], degraded: false }],
      ["/api/cli/regime", { regime: "Guarded", phase: "Late", confidence: "MED", trend: "stable", interpretation: "Interpret cautiously" }],
      ["/api/cli/history", { version: "v1", generatedAt: new Date().toISOString(), requestedWeeks: 8, windowWeeks: 8, maxWeeks: 52, truncatedToMax: false, history: [], degraded: false }],
      ["/api/cli/scenario", { version: "v1", postureBefore: "Guarded", postureAfter: "Stable", inputs: { tightness: 70, riskAppetite: 65 } }],
    ));
    const base = ["--api-base-url", api.baseUrl, "--company", "acme", "--stage", "seed"];

    const commands = [
      ["status", "--as-of", "2024-07", "--verbose", ...base],
      ["call", "--as-of", "2024-07", ...base],
      ["changes", "--as-of", "2024-07", ...base],
      ["diagnostics", "--as-of", "2024-07", ...base],
      ["regime", "--as-of", "2024-07", ...base],
      ["history", "--as-of", "2024-07", "--weeks", "8", ...base],
      ["scenario", "--tightness", "70", "--risk-appetite", "65", ...base],
    ];

    for (const args of commands) {
      const result = await runCli(args);
      assert.equal(result.status, 0, `command failed: ${args.join(" ")}\n${result.stderr}`);
    }
    await api.close();

    assert.ok(api.requests.some((url) => url.includes("/api/cli/status?asOf=2024-07&view=expanded")));
    assert.ok(api.requests.some((url) => url.includes("/api/cli/call?asOf=2024-07")));
    assert.ok(api.requests.some((url) => url.includes("/api/cli/changes?asOf=2024-07")));
    assert.ok(api.requests.some((url) => url.includes("/api/cli/diagnostics?asOf=2024-07")));
    assert.ok(api.requests.some((url) => url.includes("/api/cli/regime?asOf=2024-07")));
    assert.ok(api.requests.some((url) => url.includes("/api/cli/history?asOf=2024-07&weeks=8")));
    assert.ok(api.requests.some((url) => url.includes("/api/cli/scenario?tightness=70&risk-appetite=65")));
    assert.ok(api.requests.every((url) => !url.includes("company=") && !url.includes("stage=")));
  });

  // Guard test: kebab-case CLI flags are not silently dropped by Commander's camelCase conversion.
  it("--help mentions all critical flags to prevent Commander camelCase regressions", async () => {
    const result = await runCli(["--help"]);
    assert.equal(result.status, 0);
    for (const flag of ["--no-local-discovery", "--api-base-url", "--as-of", "--payload-only", "--prompt-only", "--skills-only", "--verbose"]) {
      assert.match(result.stdout, new RegExp(flag.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")));
    }
  });

  it("--no-local-discovery flag prevents auto-discovery when URL source is default (verifies Commander kebab-case routing)", async () => {
    // Verify the flag is parseable by Commander and reachable in help output
    const help = await runCli(["--help"]);
    assert.match(help.stdout, /no-local-discovery/);
    // Verify --api-base-url flag routes correctly (the previously broken path)
    const api = await startApi(alwaysJson({ status: "ok" }));
    const result = await runCli(["ping", "--no-local-discovery", "--api-base-url", api.baseUrl, "--json"]);
    await api.close();
    assert.equal(result.status, 0);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.ok, true);
  });

  /*
   * An agent that mistypes a command was told "too many arguments for 'status'": `status` was
   * Commander's default command, and the default swallowed the unknown word. Now a word that
   * is no command is said to be none, with the nearest command and the list.
   */
  it("says an unknown command is unknown, and names the command it may have meant", async () => {
    const typo = await runCli(["stat", "--no-local-discovery"]);
    assert.equal(typo.status, 1);
    assert.match(typo.stderr, /error: unknown command 'stat' \(did you mean 'status'\?\)/);
    assert.match(typo.stderr, /Commands: ping, status, state, agent,/);
    assert.equal(typo.stdout, "");

    const nonsense = await runCli(["frobnicate", "--no-local-discovery"]);
    assert.equal(nonsense.status, 1);
    assert.match(nonsense.stderr, /error: unknown command 'frobnicate'\n/);
    assert.doesNotMatch(nonsense.stderr, /did you mean/);
  });

  it("still shows the status when no command is given, with options before it or none at all", async () => {
    const api = await startApi(alwaysJson({
      version: "v1",
      regime: "Stormy",
      cyclePhase: "Mid",
      confidence: { label: "HIGH", score: 92 },
      trend: "Stable",
      decisionStability: "stable",
      call: { summary: "Hold.", do: ["Hold spend"], avoid: ["Rebrands"], flipConditions: ["Funding pressure <= 66"] },
    }));
    const bare = await runCli(["--no-local-discovery", "--api-base-url", api.baseUrl, "--json"]);
    await api.close();

    assert.equal(bare.status, 0);
    assert.equal(JSON.parse(bare.stdout).regime, "Stormy");
    assert.ok(api.requests.every((url) => url.startsWith("/api/cli/status")), "the status route, and nothing else");
  });

  it("lists every command in its completion scripts, from the commands it has", async () => {
    const help = await runCli(["--help"]);
    const listed = [...help.stdout.matchAll(/^ {2}([a-z]+)(?:\s|\|)/gm)].map((match) => match[1]).filter((name) => name !== "help");
    const [bash, zsh] = await Promise.all([
      runCli(["completion", "--shell", "bash"]),
      runCli(["completion", "--shell", "zsh"]),
    ]);

    assert.ok(listed.includes("state") && listed.includes("agent"), "the commands an agent reaches for are commands");
    for (const name of listed) {
      assert.match(bash.stdout, new RegExp(`local commands="[^"]*\\b${name}\\b`), `bash completes ${name}`);
      assert.match(zsh.stdout, new RegExp(`commands=\\([^)]*\\b${name}\\b`), `zsh completes ${name}`);
    }
  });

  it("state reads the compact state and prints it for a person, or as it is with --json", async () => {
    const state = {
      version: "v1",
      recordDate: "2026-09-25",
      headline: "Freezing (money is expensive and hard to raise), high confidence, reading of 2026-09-25. The data is live and current.",
      automation: { ready: true, refusal: null },
      scores: {
        tightness: {
          label: "Funding pressure", value: 90, delta: 27, perWeek: 7.6,
          pause: { line: 76, distance: 14, side: "above", met: true },
          resume: { line: 66, distance: 24, side: "above", met: false },
          change: { line: 70, distance: 20, side: "above" },
          moved: [{ source: "rates", label: "interest rates", points: 27 }],
        },
        riskAppetite: {
          label: "Risk appetite", value: 43, delta: -13, perWeek: -3.6,
          pause: { line: 44, distance: 1, side: "below", met: true },
          resume: { line: 54, distance: 11, side: "below", met: false },
          change: { line: 50, distance: 7, side: "below" },
          moved: [{ source: "curve", label: "the yield curve", points: -2 }, { source: "startupMarket", label: "startup-market inputs", points: -11 }],
        },
      },
      change: { comparedWith: { recordDate: "2026-08-31", label: "Aug 31" }, note: "The Aug 31 scores were built from interest rates alone." },
      guidance: { call: "Conditions are tightening.", doNow: ["Hold spend"], avoidNow: ["Rebrands"], flipConditions: ["Funding pressure <= 66"] },
      use: { summary: "Informational only." },
    };
    const api = await startApi(alwaysJson(state));
    const text = await runCli(["state", "--no-local-discovery", "--api-base-url", api.baseUrl]);
    const json = await runCli(["state", "--no-local-discovery", "--api-base-url", api.baseUrl, "--json"]);
    await api.close();

    assert.deepEqual([...new Set(api.requests)], ["/api/agent?view=state"]);
    assert.equal(text.status, 0);
    assert.match(text.stdout, /Whether — State, reading of 2026-09-25/);
    assert.match(text.stdout, /The data is live and current\./);
    assert.match(text.stdout, /Funding pressure\s+90\s+pause 76 \(14 above, applies\) · resume 66 \(24 above\) · change 70 \(20 above\)/);
    assert.match(text.stdout, /since Aug 31: \+27 \(\+7\.6\/week\), made of \+27 from interest rates/);
    assert.match(text.stdout, /since Aug 31: -13 \(-3\.6\/week\), made of -2 from the yield curve, -11 from startup-market inputs/);
    assert.match(text.stdout, /The Aug 31 scores were built from interest rates alone\./);
    assert.equal(json.status, 0);
    assert.deepEqual(JSON.parse(json.stdout), state);
  });

  /*
   * A script that acts on the reading should not have to parse the payload to learn the data was a
   * saved copy: `--require-ready` makes that the exit code, and still prints the state.
   */
  it("state --require-ready exits 8 when the data is not live and current, and 0 when it is", async () => {
    const run = async (automation: { ready: boolean; refusal: string | null }, extra: string[]) => {
      const api = await startApi(alwaysJson({ version: "v1", automation, headline: "A state.", recordDate: "2026-06-17" }));
      const result = await runCli(["state", "--json", "--no-local-discovery", "--api-base-url", api.baseUrl, ...extra]);
      await api.close();
      return result;
    };

    const stale = await run({ ready: false, refusal: "Data is a fallback snapshot, not a live reading." }, ["--require-ready"]);
    assert.equal(stale.status, 8);
    assert.equal(JSON.parse(stale.stdout).automation.ready, false, "the state is printed either way");
    assert.match(stale.stderr, /not ready: Data is a fallback snapshot/);

    const staleWithoutTheFlag = await run({ ready: false, refusal: "Data is a fallback snapshot, not a live reading." }, []);
    assert.equal(staleWithoutTheFlag.status, 0, "without the flag the exit code is about the request, not the reading");

    const fresh = await run({ ready: true, refusal: null }, ["--require-ready"]);
    assert.equal(fresh.status, 0);
    assert.equal(fresh.stderr, "");
  });

  it("changes names the reading it is measured against, the signals by their names, and what a score's move is made of", async () => {
    const api = await startApi(alwaysJson({
      version: "v1",
      freshness: { line: "Updated 2026-09-29 · live" },
      basis: "since Aug 31",
      comparedWith: { recordDate: "2026-08-31", label: "Aug 31" },
      changed: [
        { metric: "tightness", label: "Funding pressure", from: 63, to: 90, direction: "up", impact: "negative", moved: [{ source: "rates", label: "interest rates", points: 27 }] },
        { metric: "base_rate", label: "Base rate", from: 3.85, to: 4.04, direction: "up", impact: "negative", moved: [] },
      ],
      revisit: ["Hiring ahead of revenue"],
      flip: [
        { condition: "Funding pressure <= 66 for two readings in a row", distance: 24 },
        { condition: "Funding pressure > 76: tighten again", distance: -1 },
        { condition: "Risk appetite < 44", distance: 0 },
        { condition: "No numeric line", distance: null },
      ],
    }));
    const result = await runCli(["changes", "--no-local-discovery", "--api-base-url", api.baseUrl]);
    await api.close();

    assert.equal(result.status, 0);
    assert.match(result.stdout, /^What changed since Aug 31\n/);
    assert.doesNotMatch(result.stdout, /Last Refresh/);
    assert.match(result.stdout, /- Funding pressure 63 → 90 \(up, negative\)\n {4}made of: \+27 from interest rates\n- Base rate 3\.85 → 4\.04/);
    assert.doesNotMatch(result.stdout, /tightness|base_rate/, "no engine keys in what a person reads");
    assert.match(result.stdout, /\(24 away\)/);
    assert.match(result.stdout, /tighten again \(1 past the line\)/, "a crossed line is not a negative distance");
    assert.doesNotMatch(result.stdout, /-1 away/);
    assert.match(result.stdout, /Risk appetite < 44 \(at the line\)/);
    assert.match(result.stdout, /- No numeric line\n?$/);
  });

  it("standup prints the get_standup_line answer and the reading's date, or the shim's answer as served with --json", async () => {
    const body = {
      ok: true,
      tool: "get_standup_line",
      result: { standupLine: "Guidance unchanged; no pace change. Conditions change if funding pressure rises above 70.", regime: "DEFENSIVE", guidanceChange: "held", recordDate: "2026-11-23" },
      use: { summary: "Informational only." },
    };
    const api = await startApi(alwaysJson(body));
    const text = await runCli(["standup", "--no-local-discovery", "--api-base-url", api.baseUrl]);
    const json = await runCli(["standup", "--no-local-discovery", "--api-base-url", api.baseUrl, "--json"]);
    await api.close();

    assert.deepEqual([...new Set(api.requests)], ["/api/mcp?tool=get_standup_line"]);
    assert.equal(text.status, 0);
    assert.equal(text.stdout, "Guidance unchanged; no pace change. Conditions change if funding pressure rises above 70.\nReading of 2026-11-23.\n");
    assert.equal(json.status, 0);
    assert.deepEqual(JSON.parse(json.stdout), body);
  });

  it("check reads the proposal from an argument, a file or stdin, and lints it once against the state", async () => {
    const api = await checkApi("DEFENSIVE");
    const homeDir = tempHome();
    const prBody = path.join(homeDir, "pr-body.md");
    fs.writeFileSync(prBody, "## Summary\n\nadd 3 AWS GPU nodes\n");
    const target = ["--no-local-discovery", "--api-base-url", api.baseUrl];
    const fromArgs = await runCli(["check", "add", "3", "AWS", "GPU", "nodes", ...target]);
    const fromFile = await runCli(["check", "--file", prBody, "--json", ...target]);
    const fromStdin = await runCli(["check", "--json", ...target], { input: "add 3 AWS GPU nodes\n" });
    const both = await runCli(["check", "add 3 AWS GPU nodes", "--file", prBody, ...target]);
    await api.close();
    fs.rmSync(homeDir, { recursive: true, force: true });

    assert.deepEqual(api.specTexts, ["add 3 AWS GPU nodes", "## Summary\n\nadd 3 AWS GPU nodes", "add 3 AWS GPU nodes"]);
    assert.deepEqual(api.requests, ["/api/agent?view=state", "POST /api/mcp", "/api/agent?view=state", "POST /api/mcp", "/api/agent?view=state", "POST /api/mcp"]);

    assert.equal(fromArgs.status, 0, fromArgs.stderr);
    assert.match(fromArgs.stdout, /^Whether check, reading of 2026-11-23 \(Cloudy\)\n\nDecision verdict: RISKY\nInfra spend: go ahead with limits in Cloudy conditions\.\n/);
    assert.match(fromArgs.stdout, /\nPause line: .+\n/);
    assert.match(fromArgs.stdout, /\nRestart line: .+\n/);
    assert.match(fromArgs.stdout, /Informational only\.\n$/);
    assert.doesNotMatch(fromArgs.stdout, /DEFENSIVE|INFRA_SPEND/, "no engine keys in what a person reads");

    for (const run of [fromFile, fromStdin]) {
      assert.equal(run.status, 0, run.stderr);
      const parsed = JSON.parse(run.stdout);
      assert.equal(parsed.tool, "lint_commitment");
      assert.deepEqual(parsed.reading, { recordDate: "2026-11-23", conditions: { key: "DEFENSIVE", label: "Cloudy", meaning: "" }, automation: { ready: true, refusal: null } });
      assert.equal(parsed.result.verdict, "RISKY");
      assert.equal(parsed.result.detectedCategory, "INFRASTRUCTURE");
      assert.equal(parsed.failOn, null);
      assert.equal(parsed.blocked, false);
    }

    assert.equal(both.status, 1);
    assert.match(both.stderr, /Give the proposal one way/);
  });

  /*
   * The same proposal under each of the four conditions: the verdict follows the reading, `check`
   * stays advisory without `--fail-on`, and each `--fail-on` value blocks on its own verdicts.
   */
  it("check gives the same proposal the verdict each of the four conditions calls for, and blocks only where --fail-on says", async () => {
    const proposal = "Reserve 3 years of GPU capacity on AWS, paid upfront";
    const cases: Array<[RegimeAssessment["regime"], string]> = [
      ["SCARCITY", "DANGEROUS"],
      ["DEFENSIVE", "RISKY"],
      ["VOLATILE", "RISKY"],
      ["EXPANSION", "SAFE"],
    ];

    await Promise.all(cases.map(async ([regime, verdict]) => {
      const api = await checkApi(regime);
      const target = ["--no-local-discovery", "--api-base-url", api.baseUrl];
      const [advisory, failOnRisky, failOnDangerous] = await Promise.all([
        runCli(["check", proposal, "--json", ...target]),
        runCli(["check", proposal, "--fail-on", "risky", ...target]),
        runCli(["check", proposal, "--fail-on", "DANGEROUS", "--json", ...target]),
      ]);
      await api.close();

      const label = REGIME_LABELS[regime];
      const verdictWords: Record<string, string> = DECISION_VERDICT_LABELS;
      assert.equal(advisory.status, 0, `${regime}: advisory by default (${advisory.stderr})`);
      const parsed = JSON.parse(advisory.stdout);
      assert.equal(parsed.result.verdict, verdict, regime);
      const headline = regime === "SCARCITY"
        ? "Infra spend: hold this week in Freezing conditions."
        : `Infra spend: ${verdictWords[verdict]?.toLowerCase()} in ${label} conditions.`;
      assert.equal(parsed.result.headline, headline);
      assert.equal(parsed.reading.conditions.label, label);

      const blocksOnRisky = verdict !== "SAFE";
      assert.equal(failOnRisky.status, blocksOnRisky ? 9 : 0, `${regime}: --fail-on risky (${failOnRisky.stderr})`);
      assert.match(failOnRisky.stdout, new RegExp(`Decision verdict: ${verdict}\\n`), "the result prints either way");
      assert.equal(failOnRisky.stderr, blocksOnRisky ? `blocked: decision verdict ${verdict} meets --fail-on risky\n` : "");

      assert.equal(failOnDangerous.status, verdict === "DANGEROUS" ? 9 : 0, `${regime}: --fail-on dangerous`);
      assert.equal(JSON.parse(failOnDangerous.stdout).blocked, verdict === "DANGEROUS");
    }));
  });

  it("check never blocks on a proposal it cannot grade, says what it grades instead, and grades it given --category", async () => {
    const api = await checkApi("SCARCITY");
    const target = ["--no-local-discovery", "--api-base-url", api.baseUrl];
    const ungraded = await runCli(["check", "Migrate the data warehouse to Snowflake", "--fail-on", "risky", ...target]);
    const categorized = await runCli(["check", "Migrate the data warehouse to Snowflake", "--category", "roadmap", "--json", ...target]);
    await api.close();

    assert.equal(ungraded.status, 0, ungraded.stderr);
    assert.match(ungraded.stdout, /Decision verdict: Not graded\n/);
    assert.match(ungraded.stdout, /It grades hiring, infrastructure/);
    assert.equal(ungraded.stderr, "");

    assert.equal(categorized.status, 0, categorized.stderr);
    assert.equal(JSON.parse(categorized.stdout).result.detectedCategory, "ROADMAP");
  });

  it("check exits 8 with --require-ready on a reading that is not live and current, 1 on a refusal, and 1 with nothing to check", async () => {
    const stale = await checkApi("SCARCITY", { ready: false });
    const notReady = await runCli(["check", "Hire two engineers", "--require-ready", "--fail-on", "risky", "--no-local-discovery", "--api-base-url", stale.baseUrl]);
    const notReadyWithoutTheFlag = await runCli(["check", "Hire two engineers", "--no-local-discovery", "--api-base-url", stale.baseUrl]);
    await stale.close();

    assert.equal(notReady.status, 8, "readiness is checked before the verdict");
    assert.match(notReady.stderr, /not ready: Data is a fallback snapshot/);
    assert.match(notReady.stdout, /Not live and current: Data is a fallback snapshot/);
    assert.equal(notReadyWithoutTheFlag.status, 0);
    assert.match(notReadyWithoutTheFlag.stdout, /Not live and current: /);

    const refusing = await checkApi("SCARCITY", { refusal: "specText: Required" });
    const refused = await runCli(["check", "Hire two engineers", "--no-local-discovery", "--api-base-url", refusing.baseUrl]);
    await refusing.close();
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /lint_commitment answered no result: specText: Required/);

    const idle = await checkApi("SCARCITY");
    const nothing = await runCli(["check", "--no-local-discovery", "--api-base-url", idle.baseUrl]);
    const badFailOn = await runCli(["check", "Hire two engineers", "--fail-on", "maybe", "--no-local-discovery", "--api-base-url", idle.baseUrl]);
    await idle.close();
    assert.equal(nothing.status, 1);
    assert.match(nothing.stderr, /No proposal to check/);
    assert.equal(badFailOn.status, 1);
    assert.match(badFailOn.stderr, /Invalid --fail-on "maybe"\. Expected one of: risky, dangerous\./);
    assert.deepEqual(idle.requests, [], "nothing is requested when there is nothing to check or the flag is wrong");
  });

  /*
   * The cases above stand in for the site. This one serves the site's own route handlers, so the
   * request the CLI sends is the one the MCP transport and the GET shim accept.
   */
  it("check and standup read the site's own routes", async () => {
    const api = await startApi(async (req, res) => {
      const url = `http://127.0.0.1${req.url ?? "/"}`;
      const body = req.method === "POST" ? await readBody(req) : undefined;
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) if (typeof value === "string") headers.set(name, value);
      const request = new Request(url, { method: req.method, headers, body });
      const route = (req.url ?? "").startsWith("/api/agent") ? getAgentRoute : req.method === "POST" ? postMcpRoute : getMcpRoute;
      const response = await route(request);
      res.writeHead(response.status, { "content-type": response.headers.get("content-type") ?? "application/json" });
      res.end(await response.text());
    });
    const target = ["--no-local-discovery", "--api-base-url", api.baseUrl, "--json"];
    const check = await runCli(["check", "Reserve 3 years of GPU capacity on AWS, paid upfront", ...target]);
    const categorized = await runCli(["check", "Migrate the data warehouse to Snowflake", "--category", "roadmap", ...target]);
    const standup = await runCli(["standup", ...target]);
    await api.close();

    assert.equal(categorized.status, 0, categorized.stderr);
    assert.equal(JSON.parse(categorized.stdout).result.detectedCategory, "ROADMAP", "the site reads the category in any case");
    assert.equal(check.status, 0, check.stderr);
    const parsed = JSON.parse(check.stdout);
    assert.equal(parsed.result.detectedCategory, "INFRASTRUCTURE");
    assert.ok(["SAFE", "RISKY", "DANGEROUS"].includes(parsed.result.verdict));
    assert.match(parsed.reading.recordDate, /^\d{4}-\d{2}-\d{2}/);
    assert.equal(typeof parsed.reading.automation.ready, "boolean");
    assert.equal(standup.status, 0, standup.stderr);
    assert.equal(typeof JSON.parse(standup.stdout).result.standupLine, "string");
  });

});

const readBody = (req: http.IncomingMessage) =>
  new Promise<string>((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += String(chunk);
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });

/** Scores inside each regime, with no transition on record (the shape tests/lib/decisionShield.test.ts grades). */
const SCORES_IN: Record<RegimeAssessment["regime"], Partial<RegimeAssessment["scores"]>> = {
  SCARCITY: { tightness: 90, riskAppetite: 30, baseRate: 5.5, curveSlope: -0.4 },
  /* Cloudy with no area on hold: a held area answers for its plan whatever the conditions. */
  DEFENSIVE: { tightness: 72, riskAppetite: 60, baseRate: 5.4, curveSlope: 0.3 },
  VOLATILE: { tightness: 40, riskAppetite: 35, baseRate: 4.5, curveSlope: 0.1 },
  EXPANSION: { tightness: 20, riskAppetite: 80, baseRate: 3.1, curveSlope: 1.1 },
};

const readingIn = (regime: RegimeAssessment["regime"]) =>
  buildAssessmentFixture({
    regime,
    regimeTransition: null,
    scores: SCORES_IN[regime],
    diagnostics: { tightnessVsThreshold: 0, riskAppetiteVsThreshold: 0, nearestThresholdDelta: 0, transitionWatch: false },
    constraints: [],
  });

/**
 * A local API answering what `check` reads, in the regime given: the state, and `lint_commitment`
 * over MCP `tools/call`, graded by the function the tool runs (`stressTestDecisionPlan`) on that
 * regime's reading instead of today's. `refusal` answers the tool call as a refused one.
 */
const checkApi = async (regime: RegimeAssessment["regime"], options: { ready?: boolean; refusal?: string } = {}) => {
  const specTexts: string[] = [];
  const ready = options.ready ?? true;
  const api = await startApi(async (req, res) => {
    if (req.method === "POST" && req.url === "/api/mcp") {
      const message = JSON.parse(await readBody(req));
      specTexts.push(message.params.arguments.specText);
      if (options.refusal) {
        sendJson(res, { jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: options.refusal }], isError: true } });
        return;
      }
      const { specText, category } = message.params.arguments;
      const result = stressTestDecisionPlan(readingIn(regime), { planText: specText, category: category?.toUpperCase() });
      sendJson(res, { jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result } });
      return;
    }
    if (req.url === "/api/agent?view=state") {
      sendJson(res, {
        version: "v1",
        recordDate: "2026-11-23",
        conditions: { key: regime, label: REGIME_LABELS[regime], meaning: "" },
        automation: { ready, refusal: ready ? null : "Data is a fallback snapshot, not a live reading." },
        use: { summary: "Informational only." },
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });
  return { ...api, specTexts, requests: api.requests };
};
