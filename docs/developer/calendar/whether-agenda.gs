/**
 * Keeps this week's Whether agenda in the invite of a meeting you already have.
 *
 * Paste this whole file into a new project at script.google.com, set MEETING_TITLE, run
 * previewWhetherAgenda, then run installWhetherAgenda once. Setup and what it changes:
 * docs/developer/calendar/README.md. tests/app/api/meetingAgendaScript.test.ts runs this file, unchanged,
 * against the agenda the site serves.
 *
 * It runs in your own Google account. It reads GET https://whether.work/api/brief/agenda, which
 * is public, and sends nothing: Whether never sees your calendar.
 */

/* The meeting's title, exactly as it reads in your calendar. */
const MEETING_TITLE = "Staff meeting";

const WHETHER_AGENDA_URL = "https://whether.work/api/brief/agenda";
/* Only the text between these two lines is ever replaced. The rest of the description is yours. */
const WHETHER_AGENDA_START = "--- Whether agenda ---";
const WHETHER_AGENDA_END = "--- End of Whether agenda ---";
/* The hour, in the script's time zone, by which the invite is brought up to date. */
const WHETHER_UPDATE_HOUR = 6;

/** Turns it on: every morning, if the meeting is that day, its invite gets the week's agenda. */
function installWhetherAgenda() {
  removeWhetherAgenda();
  ScriptApp.newTrigger("updateWhetherAgenda").timeBased().everyDays(1).atHour(WHETHER_UPDATE_HOUR).create();
}

/** Turns it off. Agendas already written stay in their invites. */
function removeWhetherAgenda() {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === "updateWhetherAgenda")
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
}

/** Writes the agenda into today's meeting, on this one date and not the whole series. */
function updateWhetherAgenda() {
  const now = new Date();
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  whetherWriteAgenda_(now, endOfDay, false);
}

/** Logs what would be written to the next meeting in the coming week, and changes nothing. */
function previewWhetherAgenda() {
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
  whetherWriteAgenda_(now, nextWeek, true);
}

function whetherWriteAgenda_(from, to, previewOnly) {
  const events = CalendarApp.getDefaultCalendar()
    .getEvents(from, to)
    .filter((event) => event.getTitle().trim() === MEETING_TITLE.trim());
  if (events.length === 0) {
    console.log(`No meeting called "${MEETING_TITLE}" between ${from} and ${to}.`);
    return;
  }
  const agenda = whetherAgenda_();
  if (agenda === null) return;
  const event = events[0];
  const before = event.getDescription() || "";
  const after = whetherInsertAgenda_(before, agenda);
  if (previewOnly) {
    console.log(`"${event.getTitle()}" on ${event.getStartTime()} would read:\n\n${after}`);
    return;
  }
  /* Writing the same text again would mark the event as changed for everyone on it. */
  if (after !== before) event.setDescription(after);
}

/** This week's agenda, or null when the site has no current reading, which leaves the invite alone. */
function whetherAgenda_() {
  const response = UrlFetchApp.fetch(WHETHER_AGENDA_URL, { muteHttpExceptions: true, headers: { Accept: "application/json" } });
  const status = response.getResponseCode();
  if (status !== 200) {
    console.log(`Whether answered HTTP ${status}. The invite was left as it was.`);
    return null;
  }
  const body = JSON.parse(response.getContentText());
  if (!body.ready || !body.agenda) {
    console.log(`Whether has no current reading (${body.refusal}). The invite was left as it was.`);
    return null;
  }
  return body.agenda;
}

/** The description with its Whether block replaced, or added at the end when it has none. */
function whetherInsertAgenda_(description, agenda) {
  const block = `${WHETHER_AGENDA_START}\n${agenda}\n${WHETHER_AGENDA_END}`;
  /* Google Calendar stores a description edited in the browser as HTML, where a line break is <br>. */
  const isHtml = /<br\s*\/?>|<\/?(?:p|div|ul|ol|li|b|i|u|a|span)\b/i.test(description);
  const written = isHtml ? block.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>") : block;
  const start = description.indexOf(WHETHER_AGENDA_START);
  const end = description.indexOf(WHETHER_AGENDA_END);
  if (start !== -1 && end > start) {
    return description.slice(0, start) + written + description.slice(end + WHETHER_AGENDA_END.length);
  }
  if (description.trim() === "") return written;
  return description + (isHtml ? "<br><br>" : "\n\n") + written;
}
