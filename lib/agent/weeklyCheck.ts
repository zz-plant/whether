import { siteUrl } from "../siteUrl";
import { buildAgentEndpoints } from "./discovery";

/**
 * The weekly check as one paste, for any assistant that can run on a schedule and open a web
 * address. `/api-docs` offers it to copy and `/llms.txt` prints it. The plugin's `weekly-check`
 * skill is the longer form, with what to do for a plan and for a board update.
 */
export const WEEKLY_CHECK_SKILL_PATH = "/skills/weekly-check/SKILL.md";

const endpoints = buildAgentEndpoints(siteUrl);

export const WEEKLY_CHECK_PROMPT = [
  "Every Monday after 15:00 UTC, check whether guidance on startup hiring, spending and fundraising has changed.",
  "",
  `1. Open ${endpoints.changes}&since=<week>, where <week> is the nextSince value from the last run. On the first run, leave out &since=<week>. If you don't have the value, use last week's ISO week, written like 2026-w41.`,
  '2. If changed is false, reply "No change since <week>" and stop.',
  `3. Otherwise, open ${endpoints.state}. If automation.ready is false, tell me why and stop.`,
  "4. Tell me which area paused or restarted (hiring, roadmap, fundraising, spending or new bets), the line that would reverse it, and which items in my plan it touches. Give the date and a link.",
  "5. End with the nextSince value, for the next run.",
  "",
  "Suggest changes to my plan, and leave making them to me. This describes conditions now. It isn't a forecast.",
].join("\n");
