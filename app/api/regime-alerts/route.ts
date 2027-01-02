import { NextResponse } from "next/server";
import { getRegimePublicLabel } from "../../../lib/regimePresentation";
import {
  getPostureTransitionEventRepository,
  type PostureTransitionEvent,
} from "../../../lib/storage/postureTransitionEventRepository";

/** One page of the log's own store, which lists oldest first, so the newest changes are only on hand once it is read whole. */
const LOG_READ_LIMIT = 1000;

const toAlert = (event: PostureTransitionEvent) => ({
  id: event.id,
  createdAt: event.recordedAt,
  recordDate: event.effectiveRecordDate,
  from: event.fromState ? getRegimePublicLabel(event.fromState) : null,
  to: getRegimePublicLabel(event.toState),
  fromKey: event.fromState,
  toKey: event.toState,
  reason: event.reason,
  scores: event.triggerMetrics
    ? { tightness: event.triggerMetrics.tightness, riskAppetite: event.triggerMetrics.riskAppetite }
    : null,
});

/**
 * Each change of conditions, newest first, from the log the daily run writes
 * (`refreshOperatingState`). It read a second log until 2026-12-30, which only a `POST` to this
 * address wrote and no scheduled job called, so the changes in September and November were
 * never on it.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const cursor = url.searchParams.get("cursor");
  const limitRaw = url.searchParams.get("limit");
  const limit = limitRaw ? Math.max(1, Math.min(200, Number.parseInt(limitRaw, 10) || 64)) : 64;

  const repository = getPostureTransitionEventRepository();
  const { events } = await repository.list({ limit: LOG_READ_LIMIT });
  /* The cursor is the last alert a caller has. One that is not on the log starts from the newest. */
  const start = cursor ? events.findIndex((event) => event.id === cursor) + 1 : 0;
  const page = events.slice(start, start + limit);

  return NextResponse.json({
    alerts: page.map(toAlert),
    pagination: {
      cursor,
      nextCursor: start + limit < events.length ? (page.at(-1)?.id ?? null) : null,
      limit,
      returned: page.length,
    },
    backend: repository.backendStatus(),
  });
}
