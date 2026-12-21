import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Per-invocation runtime context backed by AsyncLocalStorage.
 *
 * The AsyncLocalStorage instance itself is anchored on globalThis under a well-known Symbol
 * so separate Vite/vinext module graphs (worker entry, RSC, SSR) share one store, while each
 * concurrent fetch, scheduled run, Durable Object call, or Workflow run keeps its own
 * isolated env bindings, `ctx.waitUntil`, and `ASSETS` fetcher.
 *
 * Readers fall back to globalThis when no AsyncLocalStorage context is active, keeping
 * existing test fixtures and local scripts working without Workers runtime scaffolding.
 */
type WaitUntil = (promise: Promise<unknown>) => void;
export type AssetFetcher = (request: Request) => Promise<Response>;

interface RequestContext {
  env?: Readonly<Record<string, unknown>>;
  waitUntil?: WaitUntil;
  assetFetcher?: AssetFetcher;
  abortSignal?: AbortSignal;
}

const CONTEXT_STORAGE_SYMBOL = Symbol.for("whether.runtime.requestContextStorage");
const EXCLUDED_ENV_BINDINGS = new Set(["ASSETS", "IMAGES"]);

let localStorage: AsyncLocalStorage<RequestContext> | null = null;

const getStorage = (): AsyncLocalStorage<RequestContext> => {
  if (localStorage) return localStorage;
  const existing = Reflect.get(globalThis, CONTEXT_STORAGE_SYMBOL);
  if (existing instanceof AsyncLocalStorage) {
    // The symbol is owned by this module; the instance always carries RequestContext.
    const storage: AsyncLocalStorage<RequestContext> = existing;
    localStorage = storage;
    return storage;
  }
  const storage = new AsyncLocalStorage<RequestContext>();
  Reflect.set(globalThis, CONTEXT_STORAGE_SYMBOL, storage);
  localStorage = storage;
  return storage;
};

const extractBindings = (env: object | null | undefined): Record<string, unknown> => {
  if (!env) return {};
  const record: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined && !EXCLUDED_ENV_BINDINGS.has(key)) {
      record[key] = value;
    }
  }
  return record;
};

/** Run an invocation with isolated per-request bindings, `waitUntil`, and `assetFetcher`. */
export const runWithRequestContext = <T>(
  context: {
    env?: object | null;
    waitUntil?: WaitUntil;
    assetFetcher?: AssetFetcher;
  },
  fn: () => T,
): T => {
  const parent = getStorage().getStore();
  const next: RequestContext = {
    env: context.env !== undefined ? extractBindings(context.env) : parent?.env,
    waitUntil: context.waitUntil ?? parent?.waitUntil,
    assetFetcher: context.assetFetcher ?? parent?.assetFetcher,
    abortSignal: parent?.abortSignal,
  };
  return getStorage().run(next, fn);
};

/**
 * Run work under an abort signal owned by a deadline (the report read path), so fetches
 * started inside can be cancelled when the deadline fires instead of holding the isolate.
 * Preserves any active request bindings from the parent context.
 */
export const runWithRequestDeadline = <T>(signal: AbortSignal, fn: () => T): T => {
  const parent = getStorage().getStore();
  return getStorage().run({ ...parent, abortSignal: signal }, fn);
};

/** The active deadline's abort signal, or null outside a deadline-scoped call. */
export const getRequestDeadlineSignal = (): AbortSignal | null =>
  getStorage().getStore()?.abortSignal ?? null;

/** Read a Worker binding from the active request context, falling back to globalThis. */
export const getRequestBinding = (name: string): unknown => {
  const store = getStorage().getStore();
  if (store?.env && Object.hasOwn(store.env, name)) {
    return store.env[name];
  }
  return Reflect.get(globalThis, name);
};

/** Active invocation's `waitUntil`, if inside a Worker request context. */
export const getRequestWaitUntil = (): WaitUntil | null => {
  const store = getStorage().getStore();
  return store?.waitUntil ?? null;
};

/** Active invocation's static-asset fetcher, if inside a Worker request context. */
export const getRequestAssetFetcher = (): AssetFetcher | null => {
  const store = getStorage().getStore();
  return store?.assetFetcher ?? null;
};
