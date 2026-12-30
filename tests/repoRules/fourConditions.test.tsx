import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";
import type { ReactNode } from "react";
import { NextRequest } from "next/server";
import { GET as getAgent } from "../../app/api/agent/route";
import { GET as getAgenda } from "../../app/api/brief/agenda/route";
import { GET as getDecision } from "../../app/api/decision/route";
import { GET as getBoardMemo } from "../../app/api/export/board-memo/route";
import { GET as getBriefMarkdown } from "../../app/brief.md/route";
import { DecisionAnswerPageContent } from "../../app/answers/decisionAnswerPageContent";
import { answerPages } from "../../app/answers/decisionPages";
import CompanyPage from "../../app/companies/[company]/page";
import { GET as getEmbed } from "../../app/embed/call-strip/route";
import OperatePage from "../../app/operate/page";
import HomePage from "../../app/page";
import RolePage from "../../app/roles/[role]/page";
import SharePage from "../../app/share/page";
import SignalsPage from "../../app/signals/page";
import { callAgentTool } from "../../lib/agent/tools";
import { runScheduledAlertDelivery } from "../../lib/alert/alertDelivery";
import { checkRegimeChange } from "../../lib/alert/checkRegimeChange";
import { getRegimePublicLabel, getRegimeWeatherRationale, REGIME_SEVERITY_RANK } from "../../lib/regimePresentation";
import { weeklyHeadline } from "../../lib/report/data/reportEvidence";
import { getSlackWebhookStore, resetSlackWebhookStore } from "../../lib/slack/slackWebhookStore";
import { resetSubscriberStore } from "../../lib/email/subscriberStore";
import type { RegimeKey } from "../../lib/types";
import { FakeKv } from "../fixtures/fakeKv";
import { inMadeUpWeek, type MadeUpWeek, type Rates } from "../fixtures/madeUpWeek";
import { mailedBriefText, postedBriefText } from "../fixtures/mondaySends";
import { renderToHtml } from "../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../fixtures/unreachableUpstreams";

/*
 * What a reader gets in weeks that haven't happened yet.
 *
 * The site has only been live in a Freezing week, so a sentence that is wrong in the other three
 * conditions, or only in the week they change, had never been on a page anyone read. This builds
 * the pages, the brief, the Monday sends, the alerts and what an agent is served for each of the
 * four, in a week that holds and a week that changes, and looks for the contradictions found by
 * reading them on 2026-12-30.
 *
 * `weeklyClaimParity.test.tsx` holds each claim to its builder on two weeks. This asks whether
 * the sentences are true, from the scores, in all four.
 */

serveUnreachableUpstreams();

const FREEZING: Rates = { oneMonth: 4.36, slope: 0.05 };
const CLOUDY: Rates = { oneMonth: 4.36, slope: 0.42 };
const STORMY: Rates = { oneMonth: 3.82, slope: 0.12 };
const SUNNY: Rates = { oneMonth: 3.82, slope: 0.45 };

/** `from` marks a week the conditions change; `pauses` one where areas go on hold under the same conditions. */
const weeks: Array<MadeUpWeek & { name: string; conditions: RegimeKey; from?: RegimeKey; pauses?: true }> = [
  { name: "a Freezing week", conditions: "SCARCITY", before: FREEZING, now: FREEZING },
  { name: "the week Cloudy turns Freezing", conditions: "SCARCITY", from: "DEFENSIVE", before: CLOUDY, now: FREEZING },
  { name: "a Cloudy week", conditions: "DEFENSIVE", before: CLOUDY, now: CLOUDY },
  { name: "the week Freezing turns Cloudy", conditions: "DEFENSIVE", from: "SCARCITY", before: FREEZING, now: CLOUDY },
  { name: "a Stormy week", conditions: "VOLATILE", before: STORMY, now: STORMY },
  { name: "the week Freezing turns Stormy", conditions: "VOLATILE", from: "SCARCITY", before: FREEZING, now: STORMY },
  { name: "the week Sunny turns Stormy", conditions: "VOLATILE", from: "EXPANSION", before: SUNNY, now: { oneMonth: 3.82, slope: 0.08 } },
  { name: "a Stormy week that puts areas on hold", conditions: "VOLATILE", before: STORMY, now: { oneMonth: 3.6, slope: -0.02 }, pauses: true },
  { name: "a Sunny week", conditions: "EXPANSION", before: SUNNY, now: SUNNY },
  { name: "the week Freezing turns Sunny", conditions: "EXPANSION", from: "SCARCITY", before: FREEZING, now: SUNNY },
];

/** Risk appetite a little past its line for a second reading: too close to it to change anything. */
const stuck: (typeof weeks)[number] = { name: "stuck", conditions: "SCARCITY", before: FREEZING, now: { oneMonth: 4.36, slope: 0.3 } };

const originalFetch = globalThis.fetch;
const originalEmail: unknown = Reflect.get(globalThis, "EMAIL");
const originalKv: unknown = Reflect.get(globalThis, "WHETHER_DURABLE_KV");
const putBack = () => {
  globalThis.fetch = originalFetch;
  if (originalKv === undefined) Reflect.deleteProperty(globalThis, "WHETHER_DURABLE_KV");
  else Reflect.set(globalThis, "WHETHER_DURABLE_KV", originalKv);
  if (originalEmail === undefined) Reflect.deleteProperty(globalThis, "EMAIL");
  else Reflect.set(globalThis, "EMAIL", originalEmail);
  resetSlackWebhookStore();
  resetSubscriberStore();
};
afterEach(putBack);

/** What a page says, one block to a line, without its scripts and drawings. */
const readable = (html: string) =>
  html
    .replace(/<(script|style|template|svg)\b[\s\S]*?<\/\1>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?(?:p|div|section|li|ul|ol|h\d|tr|td|th|dt|dd|table|nav|header|footer|details|summary|article|aside|a|button|label)\b[^>]*>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n");

const page = async (node: ReactNode | Promise<ReactNode>) => readable(await renderToHtml(await node));
const served = async (response: Response | Promise<Response>) => {
  const { status, body } = await Promise.resolve(response).then(async (answer) => ({ status: answer.status, body: await answer.text() }));
  assert.equal(status, 200, body.slice(0, 200));
  return body.replaceAll("\\n", "\n").replaceAll('\\"', '"');
};
const request = (path: string) => new NextRequest(`https://whether.work${path}`);
const answered = (slug: string) => {
  const answer = answerPages.find((candidate) => candidate.slug === slug);
  assert.ok(answer, `an answer page for ${slug}`);
  return page(DecisionAnswerPageContent({ slug: answer.slug, route: `/answers/${answer.slug}` }));
};
const toolText = async (tool: string) => JSON.stringify((await callAgentTool(tool, {}, "http")).structuredContent);

const readWeek = (week: (typeof weeks)[number]) =>
  inMadeUpWeek(week, async ({ snapshot, previous, now }) => {
    const pages: Record<string, string> = {
      "the home page": await page(HomePage({ searchParams: Promise.resolve({}) })),
      "/share": await page(SharePage()),
      "/signals": await page(SignalsPage({ searchParams: Promise.resolve({}) })),
      "/operate": await page(OperatePage({ searchParams: Promise.resolve({}) })),
      "the hiring answer": await answered("should-startups-hire-engineers-right-now"),
      "the raise answer": await answered("should-startups-raise-capital-now"),
      "the new product answer": await answered("should-we-delay-new-product-lines"),
      "a role's page": await page(RolePage({ params: Promise.resolve({ role: "software-engineers" }) })),
      "a company's page": await page(CompanyPage({ params: Promise.resolve({ company: "microsoft" }) })),
    };
    const brief: Record<string, string> = {
      "/brief.md": await served(getBriefMarkdown()),
      "the embed": readable(await served(getEmbed(request("/embed/call-strip")))),
      "the agenda": await served(getAgenda()),
      "the board memo": await served(getBoardMemo(request("/api/export/board-memo"))),
      "the agent state": await served(getAgent(request("/api/agent?view=state"))),
      "/api/decision": await served(getDecision()),
      "get_counterevidence": await toolText("get_counterevidence"),
      "get_standup_line": await toolText("get_standup_line"),
      "the Monday post": await postedBriefText(snapshot, { webhookUrls: ["https://hooks.slack.com/services/T0/B0/four"], now, force: true }),
      "the Monday email": await mailedBriefText(snapshot, { now, force: true }),
    };

    /* The alerts, as the daily run sends them after last week's: mail to a subscriber who asked, and the team's channel. */
    const { regime, scores } = previous.assessment;
    const kv = new FakeKv();
    Reflect.set(globalThis, "WHETHER_DURABLE_KV", kv);
    await kv.put("regime:last-known", regime);
    await kv.put("alert:state", JSON.stringify({ regime, tightness: scores.tightness, riskAppetite: scores.riskAppetite, lastSentAt: "2026-12-28T15:00:00.000Z" }));
    const subscribers = resetSubscriberStore();
    const subscriber = await subscribers.subscribe("operator@example.com", { alerts: true });
    await subscribers.verifyEmail(subscriber.confirmToken ?? "");
    resetSlackWebhookStore();
    await getSlackWebhookStore().subscribe("https://hooks.slack.com/services/T0/B0/four");
    const mailed: string[] = [];
    const posted: string[] = [];
    Reflect.set(globalThis, "EMAIL", {
      send: async ({ text }: { text: string }) => {
        mailed.push(text);
      },
    });
    const capture = async (_url: RequestInfo | URL, init?: RequestInit) => {
      posted.push(typeof init?.body === "string" ? init.body.replaceAll("\\n", "\n") : "");
      return new Response("ok");
    };
    globalThis.fetch = capture;
    try {
      const run = { snapshot, weeklyCall: snapshot.weeklyCall, previousSnapshot: previous };
      const delivery = await runScheduledAlertDelivery(run);
      assert.equal(delivery.errors, 0);
      const check = await checkRegimeChange(run);
      assert.ok(check.ok, check.error);
      assert.equal(check.changed, week.from !== undefined);
    } finally {
      putBack();
    }

    const all: Record<string, string> = { ...pages, ...brief, "the alert emails": mailed.join("\n"), "the alert posts": posted.join("\n") };
    return { snapshot, previous, pages, brief, mailed, all };
  });

const read = new Map<string, ReturnType<typeof readWeek>>();
const weekOf = (week: (typeof weeks)[number]) => {
  const reading = read.get(week.name) ?? readWeek(week);
  read.set(week.name, reading);
  return reading;
};

/** Every match of `pattern`, with the surface and the words it came from. */
const found = (surfaces: Record<string, string>, pattern: RegExp) =>
  Object.entries(surfaces).flatMap(([surface, text]) => [...text.matchAll(pattern)].map((match) => ({ surface, match, said: `${surface} says "${match[0]}"` })));

const ALL: readonly RegimeKey[] = ["EXPANSION", "VOLATILE", "DEFENSIVE", "SCARCITY"];

for (const week of weeks) {
  describe(week.name, () => {
    const label = getRegimePublicLabel(week.conditions);

    it("is the week it says it is, and no page names other conditions as this week's", async () => {
      const { snapshot, previous, all } = await weekOf(week);
      assert.equal(snapshot.assessment.regime, week.conditions);
      assert.equal(previous.assessment.regime, week.from ?? week.conditions);
      const named = found(all, /\b[Cc]onditions(?:\*\*)?(?::(?:\*\*)?| are(?: now)?) (Sunny|Cloudy|Stormy|Freezing)\b/g);
      assert.ok(named.length >= 5, "the week's conditions are named");
      for (const { match, said } of named) assert.equal(match[1], label, said);
      for (const other of ALL.filter((regime) => regime !== week.conditions)) {
        for (const [surface, text] of Object.entries(all)) {
          assert.ok(!text.includes(getRegimeWeatherRationale(other)), `${surface} describes ${getRegimePublicLabel(other)}`);
        }
      }
    });

    it("says which way the week went, and never that a week of change held", async () => {
      const { all } = await weekOf(week);
      const held = found(all, /Conditions are steady|Conditions unchanged|No change this week|[Cc]onditions have stayed the same|[Gg]uidance hasn't changed/g);
      const moved = found(all, /[Cc]onditions (?:have )?changed from \w+ to \w+|CONDITIONS TURNED \w+|Conditions are (?:easing|tightening)|(?:Easing|Tightening) this week/g);
      if (!week.from) {
        assert.ok(held.length >= 3, "a week that holds says so");
        assert.deepEqual(moved.map(({ said }) => said), []);
        if (week.pauses) {
          assert.deepEqual(found(all, /No change this week|[Gg]uidance hasn't changed|no area paused/g).map(({ said }) => said), []);
          assert.match(all["the Monday email"] ?? "", /^What changed this week: Since Dec 28, 2026, .+ paused/m);
        }
        return;
      }
      assert.deepEqual(held.map(({ said }) => said), []);
      const eased = REGIME_SEVERITY_RANK[week.conditions] < REGIME_SEVERITY_RANK[week.from];
      const from = getRegimePublicLabel(week.from);
      for (const surface of ["the home page", "the Monday email", "the Monday post", "/brief.md", "the agent state", "the alert emails"]) {
        assert.ok(moved.some((entry) => entry.surface === surface), `${surface} says the conditions changed`);
      }
      for (const { match, said } of moved) {
        const [words] = match;
        if (/easing/i.test(words)) assert.ok(eased, said);
        else if (/tightening/i.test(words)) assert.ok(!eased, said);
        else if (words.startsWith("CONDITIONS")) assert.equal(words, `CONDITIONS TURNED ${label.toUpperCase()}`, said);
        else assert.match(words, new RegExp(`from ${from} to ${label}$`), said);
      }
    });

    it("says what would change the conditions in the right direction, from this week's scores", async () => {
      const { snapshot, all } = await weekOf(week);
      for (const surface of ["/signals", "get_counterevidence", "the Monday email", "/brief.md"]) {
        assert.ok((all[surface] ?? "").includes(snapshot.weeklyCall.callChangesIf), `${surface} says "${snapshot.weeklyCall.callChangesIf}"`);
      }
      const scores = { "funding pressure": snapshot.assessment.scores.tightness, "risk appetite": snapshot.assessment.scores.riskAppetite };
      const lines = found(all, /(funding pressure|risk appetite) (rises|falls) (\d+) pts? from (\d+) to (\d+)/gi);
      assert.ok(new Set(lines.map(({ surface }) => surface)).size >= 6, "most surfaces say what would change the conditions");
      for (const { match, said } of lines) {
        const [, name = "", verb, points, from, to] = match;
        const isPressure = name.toLowerCase() === "funding pressure";
        const now = isPressure ? scores["funding pressure"] : scores["risk appetite"];
        const line = isPressure ? 70 : 50;
        assert.equal(Number(from), now, said);
        assert.equal(verb, now > line ? "falls" : "rises", said);
        /* Six points past the line, where conditions change, not on it. */
        assert.equal(Number(to), now > line ? line - 6 : line + 6, said);
        assert.equal(Number(points), Math.abs(now - Number(to)), said);
      }
    });

    it("puts on hold the areas the scores put on hold, on the pages and for an agent", async () => {
      const { snapshot, pages, brief } = await weekOf(week);
      const { tightness, riskAppetite } = snapshot.assessment.scores;
      const pressure = tightness > 76;
      const risk = riskAppetite < 44;
      const onHold = { Hiring: pressure || risk, Roadmap: risk, Fundraising: pressure || risk, Spending: pressure, "New bets": pressure || risk };
      const areas = [...(brief["the agent state"] ?? "").matchAll(/"label":\s*"([^"]+)",\s*"state":\s*"(\w+)"/g)];
      assert.deepEqual(Object.fromEntries(areas.map(([, area, state]) => [area, state === "pause"])), onHold);
      assert.equal((pages["the hiring answer"] ?? "").includes("hiring is on hold"), onHold.Hiring);
      assert.equal((pages["the new product answer"] ?? "").includes("new bets are on hold"), onHold["New bets"]);
    });

    it("mails the brief's own headline when the conditions change", async () => {
      const { snapshot, mailed } = await weekOf(week);
      const alerts = mailed.filter((text) => text.includes("CONDITIONS TURNED"));
      assert.equal(alerts.length, week.from ? 1 : 0);
      for (const text of alerts) assert.ok(text.includes(`Action now: ${weeklyHeadline(snapshot.weeklyCall).action}\n`), text);
    });

    it("dates this week and last week the same everywhere it names them", async () => {
      const { all } = await weekOf(week);
      /* In a sentence: a chart's own window ("Month-ends since Dec 31") starts a line. */
      const dated = found(all, /(?<=\S )(?:[Ss]ince|[Ww]as \w+ on|vs) ((?:Dec|Jan) \d{1,2}(?:, 20\d\d)?)/g);
      assert.ok(dated.length >= 3, "the week it is compared with is named");
      for (const { match, said } of dated) {
        assert.ok(["Dec 28", "Dec 28, 2026"].includes(match[1] ?? ""), said);
      }
      assert.match(all["the Monday email"] ?? "", /^This week \(Jan 4, 2027\): /);
    });
  });
}

/*
 * A second reading 2 points past the line changes nothing: the score has to be 6 points past it.
 * The site told this reader to expect Cloudy after one more reading above 50 (2026-12-30).
 */
describe("a week with a score a little past its line for a second reading", () => {
  it("keeps the conditions, and says how much further the score has to go", async () => {
    const { snapshot, all } = await weekOf(stuck);
    const { assessment, weeklyCall } = snapshot;
    assert.deepEqual([assessment.regime, assessment.scores.riskAppetite], ["SCARCITY", 52]);
    assert.deepEqual([assessment.regimeTransition?.pending, assessment.regimeTransition?.transitionPendingCount], [true, 2]);
    assert.equal(weeklyCall.callChangesIf, "Risk appetite rises 4 pts from 52 to 56.");
    for (const surface of ["the home page", "/signals", "/brief.md", "the Monday email", "the Monday post", "/api/decision", "get_counterevidence"]) {
      assert.ok((all[surface] ?? "").includes("isk appetite rises 4 pts from 52 to 56"), surface);
    }
    assert.match(all["the home page"] ?? "", /Could change next week: Cloudy if risk appetite is 56 or above/);
  });

  it("promises no change for waiting alone", async () => {
    const { all } = await weekOf(stuck);
    const waiting = /one more reading|(?:until|once|after) (?:the next|a second|another) reading confirms|confirmed at the next reading|Conditions change if it's still there|rises to clear|above 50 for two|until the change is confirmed/gi;
    assert.deepEqual(found(all, waiting).map(({ said }) => said), []);
  });
});
