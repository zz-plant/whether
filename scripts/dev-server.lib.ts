/**
 * Dev-server lifecycle shared by the scripts that need a running app rather than
 * a static read of the source: `ui-iterate.mjs` screenshots routes, and
 * `check-main-content-landmarks.mjs` fetches them. Both have to find a free
 * port, start `bun run dev`, wait for readiness, and shut the child down even
 * when the work in between throws.
 *
 * Readiness is injected rather than fixed here. UI capture will not shoot a page
 * whose assets have not settled, so it passes its own asset-integrity probe;
 * the landmark audit only needs the server to answer, so it passes a plain one.
 *
 * Ownership: only a server this checkout can claim is audited by default. The
 * vinext lock file (`.vinext/dev/lock.json`) names the dev server of *this*
 * directory, and a server in this directory serves this tree. Anything else
 * already listening at the default base URL may be another worktree's server or
 * an old build — silently auditing it reported one tree's landmarks as another's
 * (2026-10-29: a worktree's `bun run check` reused the main checkout's server and
 * audited the wrong branch). A base URL given explicitly (`--base-url`) is the
 * caller naming the thing to audit, so it is reused as asked, with a warning.
 */
import { createWriteStream, readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import process from "node:process";

/** What a readiness probe reports about `baseUrl`. */
export type DevServerProbe = { ok: boolean; status?: number; error?: string };

/** The server `withDevServer` started, handed to the work as its second argument. */
export type StartedDevServer = { child: ChildProcess; logPath: string };

const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost", "::1"]);

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const normalizeHostname = (hostname: string): string =>
  hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;

export const isLocalHostname = (hostname: string): boolean => LOCAL_HOSTNAMES.has(normalizeHostname(hostname));

const canBindPort = async ({ host, port }: { host: string; port: number }): Promise<boolean> =>
  new Promise((resolve) => {
    const server = createServer();
    server.unref();
    server.once("error", () => resolve(false));
    server.listen({ host, port }, () => {
      server.close(() => resolve(true));
    });
  });

/**
 * Where to actually start the server, for a local base URL that did not answer
 * (`withDevServer` handles a serving or remote one first). One whose port is taken
 * walks up to five ports forward, so a dev server someone left running does not
 * fail the run.
 */
const resolveAutoStartBaseUrl = async ({
  baseUrl,
  initialProbe,
}: {
  baseUrl: string;
  initialProbe: DevServerProbe;
}): Promise<{ baseUrl: string; reusedRequestedPort: boolean; reason: string | null }> => {
  const parsedBaseUrl = new URL(baseUrl);
  const hostname = normalizeHostname(parsedBaseUrl.hostname);

  const defaultPort = parsedBaseUrl.protocol === "https:" ? 443 : 80;
  const requestedPort = Number.parseInt(parsedBaseUrl.port || String(defaultPort), 10);

  if (await canBindPort({ host: hostname, port: requestedPort })) {
    return { baseUrl, reusedRequestedPort: true, reason: initialProbe.error ?? null };
  }

  for (let offset = 1; offset <= 5; offset += 1) {
    const candidatePort = requestedPort + offset;
    if (!(await canBindPort({ host: hostname, port: candidatePort }))) {
      continue;
    }

    const candidateUrl = new URL(baseUrl);
    candidateUrl.port = String(candidatePort);
    return {
      baseUrl: candidateUrl.toString(),
      reusedRequestedPort: false,
      reason: initialProbe.error ?? `Port ${requestedPort} is already in use.`,
    };
  }

  throw new Error(
    `Could not auto-start a clean dev server near ${baseUrl}. The requested port is occupied and no nearby fallback port was available.`,
  );
};

/**
 * Polls until `probe` reports ready. Watching `child.exitCode` means a server
 * that dies on a build error fails in a second with a pointer to its log,
 * instead of burning the whole timeout.
 */
/*
 * Exited by code *or* by signal. A child killed by a signal keeps `exitCode` null and sets
 * `signalCode` instead — and a `bun run` wrapper answers the SIGTERM below that way — so
 * reading `exitCode` alone made every teardown wait out its full five seconds and then
 * SIGKILL a group that was already gone, and let a server killed during startup (OOM, a
 * stray signal) burn the whole readiness timeout. tests/scripts/devServerLib.test.ts pins both.
 */
const hasExited = (child: ChildProcess): boolean => child.exitCode != null || child.signalCode != null;

const waitForBaseUrl = async ({
  baseUrl,
  timeoutMs,
  child,
  logPath,
  probe,
}: {
  baseUrl: string;
  timeoutMs: number;
  child: ChildProcess | undefined;
  logPath: string;
  probe: (baseUrl: string) => Promise<DevServerProbe>;
}): Promise<DevServerProbe> => {
  const startedAt = Date.now();
  let lastProbe: DevServerProbe | null = null;

  while (Date.now() - startedAt < timeoutMs) {
    lastProbe = await probe(baseUrl);
    if (lastProbe.ok) {
      return lastProbe;
    }

    if (child && hasExited(child)) {
      const statusDetail = lastProbe.error
        ? lastProbe.error
        : `status ${lastProbe.status ?? "unknown"}`;
      throw new Error(
        `The dev server exited before ${baseUrl} became ready (${statusDetail}). Check ${logPath}.`,
      );
    }

    await wait(1000);
  }

  const statusDetail = lastProbe?.error
    ? lastProbe.error
    : `status ${lastProbe?.status ?? "unknown"}`;
  throw new Error(
    `Timed out after ${timeoutMs}ms waiting for ${baseUrl} (${statusDetail}). Check ${logPath}.`,
  );
};

/**
 * Signal the child's whole process group, falling back to the child alone.
 *
 * The negative pid is the group. Without it only the `bun run` wrapper is
 * signalled and the dev server it spawned survives.
 */
const signalGroup = (child: ChildProcess, signal: NodeJS.Signals): void => {
  try {
    if (child.pid !== undefined) process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      /* Already gone; nothing to signal. */
    }
  }
};

/** Whether any process in the child's group is alive: signal 0 asks without signalling. */
const groupAlive = (child: ChildProcess): boolean => {
  if (child.pid === undefined) return false;
  try {
    process.kill(-child.pid, 0);
    return true;
  } catch {
    return false;
  }
};

const stopDevServer = async (child: ChildProcess | undefined): Promise<void> => {
  if (!child) {
    return;
  }

  if (!hasExited(child)) {
    signalGroup(child, "SIGTERM");

    /*
     * Until the whole group is gone, not just the wrapper: the wrapper dies on the
     * SIGTERM at once, and the dev server it spawned may take longer. The old wait
     * on the wrapper never ended early, so the SIGKILL after it always reached a
     * straggler; waiting on the group keeps that guarantee without the five seconds.
     */
    const startedAt = Date.now();
    while ((!hasExited(child) || groupAlive(child)) && Date.now() - startedAt < 5000) {
      await wait(100);
    }

    if (!hasExited(child) || groupAlive(child)) {
      signalGroup(child, "SIGKILL");
    }
  }

  /*
   * Destroyed even when the child had already exited: these are what kept the
   * loop open, and an exited wrapper is no guarantee its grandchild released
   * them. Cheap, and it makes the teardown independent of who died when.
   */
  child.stdout?.destroy();
  child.stderr?.destroy();
};

/**
 * Spawns `bun run <devScript>` bound to `baseUrl`. Output goes to `logName`
 * under `outDir` rather than the console, so the caller's own report stays
 * readable and a failure still has the server's side of the story.
 */
const startDevServer = async ({
  baseUrl,
  outDir,
  devScript,
  logName,
}: {
  baseUrl: string;
  outDir: string;
  devScript: string;
  logName: string;
}): Promise<StartedDevServer> => {
  const parsedBaseUrl = new URL(baseUrl);
  const host = parsedBaseUrl.hostname;
  const port = parsedBaseUrl.port || (parsedBaseUrl.protocol === "https:" ? "443" : "80");

  await mkdir(outDir, { recursive: true });

  const logPath = path.resolve(process.cwd(), outDir, logName);
  const logStream = createWriteStream(logPath, { flags: "w" });
  /*
   * Detached so the child leads its own process group. `bun run dev` is a wrapper:
   * the real dev server is its child, and it inherits these stdout/stderr pipes.
   * Signalling only the wrapper leaves that grandchild alive holding the write
   * ends, so the read ends never see EOF, Node's loop never drains, and a caller
   * that sets `process.exitCode` instead of calling `process.exit()` hangs after
   * finishing its work. A group leader can be signalled as a group, which is what
   * stopDevServer does.
   */
  const child = spawn("bun", ["run", devScript, "--", "--host", host, "--port", port, "--bypass-lock"], {
    cwd: process.cwd(),
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });

  child.stdout.pipe(logStream);
  child.stderr.pipe(logStream);

  return { child, logPath };
};

/**
 * The dev server vinext says is already running in this checkout, from the lock file it
 * writes on start (`.vinext/dev/lock.json`). vinext refuses a second dev server in the same
 * directory, so before 2026-10-13 a preview server left up on another port made the
 * landmark audit, and so the pre-push hook, fail with "the dev server exited before it
 * became ready". A server in this directory serves this tree, so it is safe to reuse.
 * Exported because the landmark audit asks the same question before deciding whether it
 * must build the worker bundle the started server would serve.
 */
export const readCheckoutDevServer = (
  lockfilePath = path.join(process.cwd(), ".vinext", "dev", "lock.json"),
): string | null => {
  try {
    const lock: { pid?: unknown; appUrl?: unknown } = JSON.parse(readFileSync(lockfilePath, "utf8"));
    if (typeof lock.pid !== "number" || !Number.isInteger(lock.pid) || lock.pid <= 0 || typeof lock.appUrl !== "string") {
      return null;
    }
    process.kill(lock.pid, 0);
    return lock.appUrl;
  } catch {
    return null;
  }
};

/**
 * Runs `body(baseUrl)` against a ready server. Reuse order, and what counts as
 * "safe to reuse":
 *
 *   1. a non-local base URL — the remote thing under test, taken as it answers;
 *   2. the dev server this checkout's lock file names — it serves this tree;
 *   3. a server already listening at the base URL — only when the caller named
 *      it explicitly (`explicitBaseUrl`, i.e. `--base-url`), since anything
 *      else there may belong to another checkout or an older build;
 *   4. otherwise a fresh start, walking to a nearby free port when the
 *      requested one is held.
 *
 * Only a server this call started is stopped afterwards — a dev server the user
 * is running survives the check.
 */
export const withDevServer = async <T>({
  baseUrl,
  outDir,
  devScript = "dev",
  logName = "dev-server.log",
  timeoutMs = 90000,
  probe,
  onStatus = () => {},
  body,
  /** Fresh starts to try before readiness counts as failed. */
  startAttempts = 1,
  lockfilePath = path.join(process.cwd(), ".vinext", "dev", "lock.json"),
  /** The caller named this base URL on the command line, so it is audited as given. */
  explicitBaseUrl = false,
}: {
  baseUrl: string;
  outDir: string;
  devScript?: string;
  logName?: string;
  timeoutMs?: number;
  probe: (baseUrl: string) => Promise<DevServerProbe>;
  onStatus?: (message: string) => void;
  body: (baseUrl: string, started?: StartedDevServer) => Promise<T> | T;
  startAttempts?: number;
  lockfilePath?: string;
  explicitBaseUrl?: boolean;
}): Promise<T> => {
  const initialProbe = await probe(baseUrl);

  /* A remote target (a preview or staging deployment) is the thing under test. Swapping in
     this checkout's dev server, or starting one, would report local code as that deployment. */
  if (!isLocalHostname(new URL(baseUrl).hostname)) {
    if (initialProbe.ok) {
      onStatus(`Reusing the remote server already listening at ${baseUrl}`);
      return body(baseUrl);
    }
    throw new Error(
      `${baseUrl} did not answer (${initialProbe.error ?? "not ready"}). It is not a local address, so no local server stands in for it.`,
    );
  }

  const checkoutServer = readCheckoutDevServer(lockfilePath);
  if (checkoutServer && (await probe(checkoutServer)).ok) {
    onStatus(`Reusing this checkout's dev server at ${checkoutServer}`);
    return body(checkoutServer);
  }

  if (initialProbe.ok) {
    if (explicitBaseUrl) {
      onStatus(
        `Reusing the server already listening at ${baseUrl} — named explicitly, so audited as given. ` +
          `No dev server in this checkout claims it, so it may not be this tree.`,
      );
      return body(baseUrl);
    }
    onStatus(
      `${baseUrl} is already serving, but no dev server in this checkout claims it — it may belong to ` +
        `another checkout or an older build. Auditing a fresh server for this tree instead.`,
    );
    /* Falls through: `resolveAutoStartBaseUrl` walks off the held port. */
  }

  const target = await resolveAutoStartBaseUrl({ baseUrl, initialProbe });

  if (!target.reusedRequestedPort && target.reason) {
    onStatus(
      `${baseUrl} is not usable (${target.reason}). Starting a clean dev server at ${target.baseUrl} instead.`,
    );
  } else {
    onStatus(`Starting dev server with \`bun run ${devScript}\` for ${target.baseUrl}`);
  }

  /* Only readiness is retried, never the work. The deploy gate's landmark audit failed
     production builds on 2026-10-14 (550d400, e267ede) when the dev server did not answer
     in 180s on a cold Workers Builds container, with builds either side passing; its log
     sat in the container where nobody could read it. Each failed start now prints the
     log's tail, and a caller can ask for a second, fresh start before giving up. */
  for (let attempt = 1; ; attempt += 1) {
    const started = await startDevServer({
      baseUrl: target.baseUrl,
      outDir,
      devScript,
      logName,
    });

    try {
      await waitForBaseUrl({
        baseUrl: target.baseUrl,
        timeoutMs,
        child: started.child,
        logPath: started.logPath,
        probe,
      });
    } catch (error) {
      await stopDevServer(started.child);
      const message = `${error instanceof Error ? error.message : String(error)}${formatLogTail(started.logPath)}`;
      if (attempt < startAttempts) {
        onStatus(`${message}\nStarting a fresh dev server (attempt ${attempt + 1} of ${startAttempts}).`);
        continue;
      }
      throw new Error(message, { cause: error });
    }

    try {
      return await body(target.baseUrl, started);
    } finally {
      await stopDevServer(started.child);
    }
  }
};

/** The last lines of a dev-server log, for an error that would otherwise only name the file. */
const formatLogTail = (logPath: string, lines = 30): string => {
  try {
    const tail = readFileSync(logPath, "utf8").trimEnd().split("\n").slice(-lines).join("\n");
    return tail ? `\n--- last ${lines} lines of ${logPath} ---\n${tail}` : `\n(${logPath} is empty)`;
  } catch {
    return "";
  }
};
