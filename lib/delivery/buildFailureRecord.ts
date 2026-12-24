/**
 * What a failed Cloudflare build leaves in production KV, and where. Written by the build
 * (`scripts/build-failure.ts`), read by the Worker (`lib/delivery/buildFailureNotes.ts`), so
 * both sides import this and nothing else of each other's.
 */
import { z } from "zod";

export const BUILD_FAILURE_PREFIX = "ops:build-failure:";

/** Long enough for a person to open the pull request after the push; the Worker looks every ten minutes. */
export const BUILD_FAILURE_TTL_SECONDS = 24 * 60 * 60;

export const buildFailureSchema = z.object({
  commit: z.string().regex(/^[0-9a-f]{40}$/),
  /** The command that failed, as a person would type it. */
  command: z.string(),
  /** The end of its output, secrets already taken out. */
  log: z.string(),
});
export type BuildFailure = z.infer<typeof buildFailureSchema>;
