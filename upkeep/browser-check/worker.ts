/**
 * Runs the WebKit check in a container and leaves the report where the site reads it
 * (`lib/delivery/browserChecks.ts`). The site sends any email, so this Worker holds no address
 * and no key, and the container is given nothing at all.
 */
import { DurableObject } from "cloudflare:workers";
import { buildReport } from "./pages.mjs";

const REPORT_KEY = "browser-checks/webkit.json";
const MONDAY = 1;
/** A first start pulls the whole browser image, which can take minutes. */
const READY_WITHIN_MS = 6 * 60_000;
const CHECK_WITHIN_MS = 6 * 60_000;

type Port = { fetch(url: string, init?: { signal?: AbortSignal }): Promise<Response> };
type Container = {
  running: boolean;
  start(options: { enableInternet: boolean }): void;
  getTcpPort(port: number): Port;
  destroy(): Promise<void>;
};
type Bucket = {
  head(key: string): Promise<object | null>;
  put(key: string, value: string, options: { httpMetadata: { contentType: string } }): Promise<unknown>;
};
type Env = {
  WHETHER_BACKUPS: Bucket;
  WEBKIT: { getByName(name: string): { check(): Promise<string> } };
};

const isContainerState = (value: unknown): value is { container: Container } =>
  typeof value === "object" && value !== null && Boolean(Reflect.get(value, "container"));

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const waitUntilReady = async (port: Port) => {
  const deadline = Date.now() + READY_WITHIN_MS;
  for (;;) {
    try {
      const response = await port.fetch("http://container/ready", { signal: AbortSignal.timeout(5_000) });
      if (response.ok) return;
    } catch {
      /* Not listening yet. */
    }
    if (Date.now() > deadline) throw new Error("The browser did not start in time.");
    await pause(1_000);
  }
};

export class WebKitCheck extends DurableObject<Env> {
  /** The report as JSON text. Throws when the browser never answered. */
  async check(): Promise<string> {
    if (!isContainerState(this.ctx)) throw new Error("No browser container is attached.");
    const { container } = this.ctx;
    if (!container.running) container.start({ enableInternet: true });
    try {
      const port = container.getTcpPort(8080);
      await waitUntilReady(port);
      const response = await port.fetch("http://container/check", { signal: AbortSignal.timeout(CHECK_WITHIN_MS) });
      const text = await response.text();
      if (!response.ok) throw new Error(`The browser stopped: ${text.slice(0, 200)}`);
      return text;
    } finally {
      /* Billed while it runs, so it never waits for its idle timeout. */
      await container.destroy();
    }
  }
}

const save = (bucket: Bucket, text: string) =>
  bucket.put(REPORT_KEY, text, { httpMetadata: { contentType: "application/json" } });

export default {
  async scheduled(event: { scheduledTime: number }, env: Env) {
    const isWeekly = new Date(event.scheduledTime).getUTCDay() === MONDAY;
    if (!isWeekly && (await env.WHETHER_BACKUPS.head(REPORT_KEY))) return;

    const startedAt = new Date();
    try {
      await save(env.WHETHER_BACKUPS, await env.WEBKIT.getByName("weekly").check());
    } catch (error) {
      /* A check that could not run says so in its report, or the site would read last week's. */
      const message = error instanceof Error ? error.message : "The check failed.";
      await save(env.WHETHER_BACKUPS, JSON.stringify(buildReport({ browser: "WebKit", startedAt, checked: 0, problems: [], error: message })));
    }
  },
};
