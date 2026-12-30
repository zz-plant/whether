/**
 * A Workflow's steps, each run with the Worker's bindings in reach.
 *
 * Cloudflare calls a step's callback from outside the call that created it, so the request context
 * `run` was wrapped in is gone inside every step: `getRequestBinding`, `readSetting` and
 * `getWhetherKv` all answer as if nothing were bound. From 2026-12-20, when the bindings moved into
 * that context, to 2026-12-30 the weekly freeze read no stored model, no committed conditions and
 * no FRED key, and on Dec 30 it published 2026-w53 without its source file: "WHETHER_SOURCE_DATA is
 * not bound". Hand every helper these steps, never the ones Cloudflare passes to `run`.
 */
import type { WorkflowStep, WorkflowStepConfig } from "cloudflare:workers";
import { runWithRequestContext } from "../../lib/runtime/requestContext";

export const stepsWithBindings = (step: WorkflowStep, env: object): WorkflowStep => {
  const bound = <T>(run: () => Promise<T>) => () => runWithRequestContext({ env }, run);
  function runStep<T>(name: string, callback: () => Promise<T>): Promise<T>;
  function runStep<T>(name: string, config: WorkflowStepConfig, callback: () => Promise<T>): Promise<T>;
  function runStep<T>(name: string, configOrCallback: WorkflowStepConfig | (() => Promise<T>), callback?: () => Promise<T>) {
    if (typeof configOrCallback === "function") return step.do(name, bound(configOrCallback));
    if (!callback) throw new Error(`the step "${name}" has no callback`);
    return step.do(name, configOrCallback, bound(callback));
  }
  return { do: runStep, sleep: (name, duration) => step.sleep(name, duration) };
};
