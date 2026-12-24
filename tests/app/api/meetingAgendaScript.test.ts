/**
 * #1787: the week's agenda in a meeting the reader already has.
 *
 * `docs/developer/calendar/whether-agenda.gs` runs in Google Apps Script, which this repo never
 * builds or type-checks. These tests run that file as written, with Google's services stubbed, so
 * a change to the route or the script that would break someone's invite fails here.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, it } from "bun:test";
import { GET as getAgenda } from "../../../app/api/brief/agenda/route";
import { buildMeetingDescription } from "../../../lib/export/calendarFeed";
import { findPublishedBrief } from "../../../lib/report/brief/publishedBriefs";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

const SCRIPT_PATH = "docs/developer/calendar/whether-agenda.gs";
const START = "--- Whether agenda ---";
const END = "--- End of Whether agenda ---";

type Meeting = { title: string; description: string; writes: string[] };
type Answer = { ready: boolean; refusal: string | null; agenda: string | null };

const run = (functionName: string, { meetings = [], answer, status = 200 }: { meetings?: Meeting[]; answer?: Answer; status?: number }) => {
  const logs: string[] = [];
  const fetched: string[] = [];
  const windows: [Date, Date][] = [];
  const triggers: { handler: string; hour: number | null }[] = [{ handler: "someoneElses", hour: null }, { handler: "updateWhetherAgenda", hour: 9 }];
  const event = (meeting: Meeting) => ({
    getTitle: () => meeting.title,
    getStartTime: () => "Monday 9:00",
    getDescription: () => meeting.description,
    setDescription: (text: string) => {
      meeting.writes.push(text);
      meeting.description = text;
    },
  });
  const sandbox = createContext({
    console: { log: (line: string) => void logs.push(line) },
    CalendarApp: {
      getDefaultCalendar: () => ({
        getEvents: (from: Date, to: Date) => {
          windows.push([from, to]);
          return meetings.map(event);
        },
      }),
    },
    UrlFetchApp: {
      fetch: (url: string) => {
        fetched.push(url);
        return { getResponseCode: () => status, getContentText: () => JSON.stringify(answer) };
      },
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.map((trigger) => ({ getHandlerFunction: () => trigger.handler, trigger })),
      deleteTrigger: ({ trigger }: { trigger: (typeof triggers)[number] }) => void triggers.splice(triggers.indexOf(trigger), 1),
      newTrigger: (handler: string) => ({
        timeBased: () => ({ everyDays: () => ({ atHour: (hour: number) => ({ create: () => void triggers.push({ handler, hour }) }) }) }),
      }),
    },
  });
  runInContext(`${readFileSync(SCRIPT_PATH, "utf8")}\n;${functionName}();`, sandbox, { filename: SCRIPT_PATH });
  return { logs, fetched, windows, triggers };
};

const meeting = (description = "", title = "Staff meeting"): Meeting => ({ title, description, writes: [] });
const ready = (agenda: string): Answer => ({ ready: true, refusal: null, agenda });

describe("the agenda script for a reader's own meeting", () => {
  it("adds the week's agenda under what the invite already says", () => {
    const staff = meeting("Bring the hiring sheet.");
    const { fetched } = run("updateWhetherAgenda", { meetings: [meeting("Lunch", "Lunch"), staff], answer: ready("Conditions: Cloudy") });
    assert.deepEqual(staff.writes, [`Bring the hiring sheet.\n\n${START}\nConditions: Cloudy\n${END}`]);
    assert.deepEqual(fetched, ["https://whether.work/api/brief/agenda"], "nothing about the meeting is in the request");
  });

  it("replaces last week's agenda and nothing around it", () => {
    const staff = meeting(`Top\n${START}\nConditions: Sunny\n${END}\nBottom`);
    run("updateWhetherAgenda", { meetings: [staff], answer: ready("Conditions: Cloudy") });
    assert.equal(staff.description, `Top\n${START}\nConditions: Cloudy\n${END}\nBottom`);
  });

  it("writes nothing when the invite already says it", () => {
    const staff = meeting(`${START}\nConditions: Cloudy\n${END}`);
    run("updateWhetherAgenda", { meetings: [staff], answer: ready("Conditions: Cloudy") });
    assert.deepEqual(staff.writes, []);
  });

  it("writes line breaks and symbols as HTML into a description stored as HTML", () => {
    const staff = meeting("<b>Notes</b><br>Bring the sheet");
    run("updateWhetherAgenda", { meetings: [staff], answer: ready("Pause if: pressure > 76\nNext") });
    assert.equal(staff.description, `<b>Notes</b><br>Bring the sheet<br><br>${START}<br>Pause if: pressure &gt; 76<br>Next<br>${END}`);
  });

  it("leaves the invite alone when the site has no current reading or does not answer", () => {
    for (const options of [{ answer: { ready: false, refusal: "stale", agenda: null } }, { status: 503 }]) {
      const staff = meeting("Mine");
      const { logs } = run("updateWhetherAgenda", { meetings: [staff], ...options });
      assert.deepEqual(staff.writes, []);
      assert.match(logs.join("\n"), /left as it was/);
    }
  });

  it("looks at today alone, and asks the site nothing on a day without the meeting", () => {
    const { fetched, windows } = run("updateWhetherAgenda", { meetings: [meeting("", "Other")] });
    assert.deepEqual(fetched, []);
    const [window] = windows;
    assert.ok(window && window[1].getTime() - window[0].getTime() <= 24 * 60 * 60 * 1000);
  });

  it("previews without writing", () => {
    const staff = meeting("Mine");
    const { logs } = run("previewWhetherAgenda", { meetings: [staff], answer: ready("Conditions: Cloudy") });
    assert.deepEqual(staff.writes, []);
    assert.match(logs.join("\n"), /would read:\n\nMine\n\n--- Whether agenda ---\nConditions: Cloudy/);
  });

  it("installs one daily trigger however often it is run, and leaves other triggers alone", () => {
    assert.deepEqual(run("installWhetherAgenda", {}).triggers, [{ handler: "someoneElses", hour: null }, { handler: "updateWhetherAgenda", hour: 6 }]);
    assert.deepEqual(run("removeWhetherAgenda", {}).triggers, [{ handler: "someoneElses", hour: null }]);
  });
});

describe("GET /api/brief/agenda", () => {
  it("refuses, with a reason and no agenda, when the reading is not live", async () => {
    const response = await getAgenda();
    assert.equal(response.status, 200);
    const body: Record<string, unknown> = await response.json();
    assert.equal(body.ready, false);
    assert.equal(body.agenda, null);
    assert.equal(typeof body.refusal, "string");
  });

  it("says what the feed's event says for the same week, with the link it is given", () => {
    const brief = findPublishedBrief("2026-w46");
    assert.ok(brief);
    const text = buildMeetingDescription(brief, "https://whether.work/");
    assert.match(text, /^Conditions: /);
    assert.match(text, /\nMonday guidance review\nWhat changed\n• /);
    assert.ok(text.endsWith("\nFull brief: https://whether.work/"));
  });
});
