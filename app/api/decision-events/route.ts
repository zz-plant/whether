import type { NextRequest } from "next/server";
import { requireCronAuth } from "../../../lib/api/cronAuth";
import { getDecisionEventStore, type RegimeDecisionEvent } from "../../../lib/events/decisionEventStore";
import type { RegimeKey } from "../../../lib/regimeEngine";
import { parseCursor } from "../../../lib/storage/eventLog";

export const runtime = "edge";
export const revalidate = 0;

const parseLimit = (value: string | null) => {
  if (!value) {
    return 50;
  }
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    return 50;
  }
  return Math.max(1, Math.min(parsed, 200));
};

const toRegimeKey = (value: string | null): RegimeKey | null => {
  if (value === "SCARCITY" || value === "DEFENSIVE" || value === "VOLATILE" || value === "EXPANSION") {
    return value;
  }
  return null;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

export async function GET(request: NextRequest) {
  /* The shared scheduler check, as the docs have always said this route takes. The local
     copy read `process.env` only, where a Workers binding is not, and let every request
     through whenever it found no secret there. */
  const authError = requireCronAuth(request);
  if (authError) return authError;

  const nextUrl = request.nextUrl;
  const params = nextUrl.searchParams;
  const cursor = params.get("cursor");
  const limit = parseLimit(params.get("limit"));
  const replay = params.get("replay") === "1";
  const initialState = toRegimeKey(params.get("initialState"));

  const store = getDecisionEventStore();
  const listed = await store.listSince(cursor, limit);
  const events = listed.events.slice(0, limit);
  // The store reads a cursor that does not parse as the start; so does the page's own count.
  const baseIndex = parseCursor(cursor) + 1;
  const nextCursor = events.length > 0 ? `${baseIndex + events.length - 1}` : cursor;
  const hasMore = listed.events.length > limit;

  const response: {
    events: RegimeDecisionEvent[];
    pagination: {
      cursor: string | null;
      nextCursor: string | null;
      limit: number;
      returned: number;
      hasMore: boolean;
    };
    replay?: {
      initialState: RegimeKey;
      finalState: RegimeKey;
      eventCount: number;
    };
  } = {
    events,
    pagination: {
      cursor,
      nextCursor,
      limit,
      returned: events.length,
      hasMore,
    },
  };

  if (replay) {
    if (!initialState) {
      return json({ error: "initialState is required when replay=1" }, 400);
    }

    /* A window whose first event does not start from the given state is the caller's
       mismatch to fix, not a server fault. */
    let finalState: RegimeKey;
    try {
      finalState = store.replay(initialState, events);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Replay failed" }, 400);
    }
    response.replay = { initialState, finalState, eventCount: events.length };
  }

  return json(response);
}
