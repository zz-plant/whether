import { NextResponse } from "next/server";
import { AGENT_VIEWS, DEFAULT_AGENT_VIEW } from "../../../lib/agent/discovery";
import {
  buildAgentInterfaceResponse,
  isAgentCadence,
  supportedAgentCadences,
} from "../../../lib/agentInterface";
import { agentApiCorsHeaders } from "../../../lib/agentApiCors";
import { buildAgentStateResponse } from "../../../lib/agentState";
import { buildPublishedChanges, InvalidSinceWeekError } from "../../../lib/agent/publishedChanges";
import { buildJevHandoff } from "../../../lib/jev/jevHandoff";
import { DECISION_MODELS, isDecisionModel } from "../../../lib/jev/jevClient";
import { buildUseConstraint } from "../../../lib/report/wording/useConstraint";
import {
  findPublishedBrief,
  getPublishedBriefs,
  publishedBriefDisplay,
  publishedBriefHeadline,
  buildPublishedBriefPath,
} from "../../../lib/report/brief/publishedBriefs";
import {
  findPostureArchivePeriod,
  getPostureArchivePeriods,
  buildPostureArchivePath,
} from "../../../lib/summary/postureArchive";
import { buildCanonicalUrl } from "../../../lib/seo";

export const revalidate = 0;
export const dynamic = "force-dynamic";

const fnv1aHex = (input: string): string => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

const weakEtag = (prefix: string, fingerprint: string) => `W/"${prefix}-${fnv1aHex(fingerprint)}"`;

const etagMatches = (ifNoneMatch: string | null, etag: string): boolean => {
  if (!ifNoneMatch) return false;
  const normalize = (value: string) => value.trim().replace(/^W\//, "");
  const target = normalize(etag);
  return ifNoneMatch.split(",").some((candidate) => candidate.trim() === "*" || normalize(candidate) === target);
};

const jsonWithEtag = (request: Request, payload: unknown, etag: string) => {
  const headers = { ...agentApiCorsHeaders, ETag: etag };
  if (etagMatches(request.headers.get("if-none-match"), etag)) {
    return new NextResponse(null, { status: 304, headers });
  }
  return NextResponse.json(payload, { headers });
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedCadence = searchParams.get("cadence") ?? "weekly";
  const weekParam = searchParams.get("week");
  const periodParam = searchParams.get("period");
  const format = searchParams.get("format");
  const model = searchParams.get("model") ?? "jev";
  const input = searchParams.get("input") ?? "text";
  // The views are the manifest's (`lib/agent/discovery.ts`), so it cannot list one this refuses.
  const view = searchParams.get("view") ?? DEFAULT_AGENT_VIEW;

  /* `week` and `period` answer one frozen record and are read before the view, so with another
     view they would answer something other than what was asked, silently. */
  if (view !== DEFAULT_AGENT_VIEW && (weekParam || periodParam)) {
    return NextResponse.json(
      { error: `view=${view} cannot be combined with week or period, which each answer one frozen record.`, allowedViews: AGENT_VIEWS },
      { status: 400, headers: agentApiCorsHeaders },
    );
  }

  if (weekParam) {
    const brief = findPublishedBrief(weekParam.toLowerCase());
    if (!brief) {
      return NextResponse.json(
        {
          error: "Published brief not found for the requested week.",
          requestedWeek: weekParam,
          availableWeeks: getPublishedBriefs().map((b) => b.slug),
        },
        { status: 404, headers: agentApiCorsHeaders },
      );
    }
    const display = publishedBriefDisplay(brief);
    return NextResponse.json(
      {
        type: "published_brief",
        slug: brief.slug,
        year: brief.year,
        week: brief.week,
        publishedAt: brief.publishedAt,
        recordDate: brief.recordDate,
        recordDateLabel: brief.recordDateLabel,
        headline: publishedBriefHeadline(brief).composed,
        /* The headline's action. The record's own field is the action the headline stopped
           leading with on 2026-10-09, kept as the source of the week's direction. */
        actionNow: publishedBriefHeadline(brief).action,
        regime: brief.regime,
        conditions: display.conditions,
        confidence: { label: brief.confidenceLabel },
        scores: brief.scores ?? null,
        whatChanged: display.whatChanged,
        pauseIf: display.pauseIf,
        conditionsChangeIf: display.conditionsChangeIf,
        decisions: brief.decisions,
        evidence: brief.evidence,
        sourceLabel: brief.sourceLabel,
        permalink: buildCanonicalUrl(buildPublishedBriefPath(brief.slug)),
        use: buildUseConstraint(),
      },
      { headers: agentApiCorsHeaders },
    );
  }

  if (periodParam) {
    const archivePeriod = findPostureArchivePeriod(periodParam.toLowerCase());
    if (!archivePeriod) {
      return NextResponse.json(
        {
          error: "Archive period not found for the requested period.",
          requestedPeriod: periodParam,
          availablePeriods: getPostureArchivePeriods().map((p) => p.slug),
        },
        { status: 404, headers: agentApiCorsHeaders },
      );
    }
    return NextResponse.json(
      {
        type: "posture_archive_period",
        ...archivePeriod,
        permalink: buildCanonicalUrl(buildPostureArchivePath(archivePeriod.slug)),
        use: buildUseConstraint(),
      },
      { headers: agentApiCorsHeaders },
    );
  }

  if (format !== null && format !== "jev") {
    return NextResponse.json(
      { error: "Invalid format.", allowedFormats: ["jev"] },
      { status: 400, headers: agentApiCorsHeaders },
    );
  }

  if (format === "jev" && (!isDecisionModel(model) || !["text", "audio", "video"].includes(input) || (input !== "text" && model !== "clef-omni"))) {
    return NextResponse.json({ error: "Invalid decision model or input. Audio/video require clef-omni.", allowedModels: Object.keys(DECISION_MODELS), allowedInputs: ["text", "audio", "video"] }, { status: 400, headers: agentApiCorsHeaders });
  }

  if (!AGENT_VIEWS.some((allowed) => allowed === view)) {
    return NextResponse.json(
      { error: "Invalid view.", allowedViews: AGENT_VIEWS },
      { status: 400, headers: agentApiCorsHeaders },
    );
  }

  if (view !== "full" && format === "jev") {
    return NextResponse.json(
      { error: `view=${view} cannot be combined with format=jev. The Jev request carries its own state.`, allowedViews: AGENT_VIEWS },
      { status: 400, headers: agentApiCorsHeaders },
    );
  }

  if (!isAgentCadence(requestedCadence)) {
    return NextResponse.json(
      {
        error: "Invalid cadence.",
        allowedCadences: supportedAgentCadences,
      },
      {
        status: 400,
        headers: agentApiCorsHeaders,
      }
    );
  }

  if (view === "changes") {
    /* The published weeks, which are weekly by definition. */
    if (requestedCadence !== "weekly") {
      return NextResponse.json(
        { error: "view=changes reads the published weekly briefs and takes no other cadence.", allowedCadences: ["weekly"] },
        { status: 400, headers: agentApiCorsHeaders },
      );
    }
    try {
      const changes = buildPublishedChanges({ since: searchParams.get("since") });
      const etag = weakEtag(
        "changes",
        JSON.stringify({
          since: changes.since,
          latest: changes.latest?.slug ?? null,
          changed: changes.changed,
          weeks: changes.weeks.map((week) => [week.slug, week.correction ?? null]),
        }),
      );
      return jsonWithEtag(request, changes, etag);
    } catch (error) {
      if (!(error instanceof InvalidSinceWeekError)) throw error;
      return NextResponse.json({ error: error.message }, { status: 400, headers: agentApiCorsHeaders });
    }
  }

  if (view === "state") {
    /* The state is the current reading; a monthly or yearly answer to the same request would be
       the weekly one under another name. */
    if (requestedCadence !== "weekly") {
      return NextResponse.json(
        { error: "view=state is the current reading and takes no other cadence.", allowedCadences: ["weekly"] },
        { status: 400, headers: agentApiCorsHeaders },
      );
    }
    const state = await buildAgentStateResponse("/api/agent");
    const etag = weakEtag(
      "state",
      JSON.stringify({
        recordDate: state.recordDate,
        conditions: state.conditions.key,
        tightness: state.scores.tightness.value,
        riskAppetite: state.scores.riskAppetite.value,
        live: state.freshness.live,
        fallback: state.freshness.fallback,
        areas: state.areas.map((area) => [area.area, area.state]),
      }),
    );
    return jsonWithEtag(request, state, etag);
  }

  const payload = await buildAgentInterfaceResponse(requestedCadence, {
    route: "/api/agent",
  });

  if (format === "jev" && isDecisionModel(model) && (input === "text" || input === "audio" || input === "video")) {
    const handoff = buildJevHandoff({
      payload: payload.agentHandoff.payload,
      publishReadiness: payload.publishReadiness,
      recordDateLabel: payload.recordDateLabel,
      model,
      input,
    });
    return NextResponse.json({ ...handoff, cadence: payload.cadence, use: buildUseConstraint() }, {
      headers: agentApiCorsHeaders,
    });
  }

  return NextResponse.json({ ...payload, use: buildUseConstraint() }, {
    headers: agentApiCorsHeaders,
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: agentApiCorsHeaders,
  });
}
