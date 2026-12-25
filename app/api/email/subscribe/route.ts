import { NextResponse } from "next/server";
import { subscribeAndSendVerification } from "../../../../lib/email/subscriptionFlow";
import { RateLimitedError, rateLimitedResponse } from "../../../../lib/runtime/rateLimit";
import { readJsonObject } from "../../../../lib/api/jsonBody";
import { InvalidEmailError } from "../../../../lib/email/subscriberStore";
import { parsePlanLines } from "../../../../lib/alert/planLines";
import { parseRolePresets } from "../../../../lib/alert/alertEvaluator";
import { isRunwayBand } from "../../../../lib/report/company/operatorRunway";
import { isOperatorStage } from "../../../../lib/report/company/operatorStage";

export async function POST(request: Request) {
  try {
    const body = await readJsonObject(request);
    const email = typeof body.email === "string" ? body.email.trim() : "";

    if (!email || !email.includes("@")) {
      return NextResponse.json({ ok: false, error: "Valid email required." }, { status: 400 });
    }

    // Only an explicit boolean counts. Anything else — absent, "true", 1 — leaves an
    // existing subscriber's choice alone rather than enrolling them in a second mail
    // stream on a value the caller did not mean as consent.
    const alerts = typeof body.alerts === "boolean" ? body.alerts : undefined;
    // Same rule for the Monday brief: only `false` makes an alerts-only subscription.
    const weekly = typeof body.weekly === "boolean" ? body.weekly : undefined;

    // A plan's own lines, from /operate. Refused whole rather than trimmed: a line
    // dropped in silence is one the reader believes is watched and is not.
    const planLines = body.planLines === undefined ? undefined : parsePlanLines(body.planLines);
    if (planLines === null) {
      return NextResponse.json(
        { ok: false, error: "Each area needs one or two conditions to pause and one or two to resume, all between 0 and 100." },
        { status: 400 },
      );
    }
    // An answer page asks about one area, so its line joins the ones already watched.
    const addPlanLines = body.addPlanLines === true;

    // The reader's runway band. It scales the brief (the under-six-months reader
    // gets the cash-first note) and, with plan lines, says what a crossing means
    // at it. One of four bands or nothing: never a figure.
    const runwayBand = isRunwayBand(body.runwayBand) ? body.runwayBand : undefined;
    const runwayBandFixed = runwayBand !== undefined && body.runwayBandFixed === true;
    // The company stage the reader set on the site, so the Monday brief prints the
    // rules scaled to it. A band, never a figure.
    const stage = isOperatorStage(body.stage) ? body.stage : undefined;
    const alertRoles = parseRolePresets(body.alertRoles);

    await subscribeAndSendVerification({ email, alerts, alertRoles, weekly, planLines, addPlanLines, runwayBand, runwayBandFixed, stage, request });

    return NextResponse.json({ ok: true, message: "Check your email to confirm." });
  } catch (error) {
    if (error instanceof RateLimitedError) {
      return rateLimitedResponse(error.retryAfterSeconds);
    }
    if (error instanceof InvalidEmailError) {
      return NextResponse.json({ ok: false, error: "Valid email required." }, { status: 400 });
    }
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500 });
  }
}
