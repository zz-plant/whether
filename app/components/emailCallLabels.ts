import type { DecisionArea } from "../../lib/report/decisions/boundedDecisionRules";

/*
 * What the email buttons say, in a module of its own: a server component cannot read a
 * string out of the client form that prints it.
 */

/** The one name of the Monday email's button, wherever a page asks for it (2026-12-23). */
export const MONDAY_EMAIL_LABEL = "Email me every Monday";

const AREA_RESTARTS: Record<DecisionArea, string> = {
  hiring: "hiring restarts",
  "product-tempo": "roadmap work restarts",
  "capital-raising": "fundraising restarts",
  "burn-discipline": "spending restarts",
  "expansion-bets": "new bets restart",
};

const AREA_PAUSES: Record<DecisionArea, string> = {
  hiring: "hiring pauses",
  "product-tempo": "roadmap work pauses",
  "capital-raising": "fundraising pauses",
  "burn-discipline": "spending pauses",
  "expansion-bets": "new bets pause",
};

/** The change an area's reader is waiting for: a restart while it is on hold, a pause while it is open. */
export const areaEmailLabel = (area: DecisionArea, onHold: boolean) =>
  onHold ? `Email me when ${AREA_RESTARTS[area]}` : `Email me if ${AREA_PAUSES[area]}`;
