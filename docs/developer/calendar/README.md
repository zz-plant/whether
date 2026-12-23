# Whether in your Monday meeting

Canonical. Put this week's guidance in the invite of a meeting you already have, so the room opens
the invite and starts, with nothing prepared.

| Calendar | Route | What it does |
| --- | --- | --- |
| Google Calendar, your own meeting | [whether-agenda.gs](whether-agenda.gs) | Each morning, if your meeting is that day, writes the week's agenda into that day's invite. |
| Outlook or Apple Calendar, a new repeating review | `https://whether.work/monday-review.ics` | A file to open once: a repeating Monday review at 9:00 with the standing agenda. |
| Any calendar app | Subscribe to `https://whether.work/calendar.ics` | A second calendar, with each week's agenda on its Monday once the week is published. |

A calendar file cannot edit a meeting someone else created, in any of the three apps, so there is no
download that merges into an existing series. The script edits it from inside your account instead.

## Google Calendar

1. Open <https://script.google.com> and start a new project.
2. Replace the editor's contents with all of [whether-agenda.gs](whether-agenda.gs).
3. Set `MEETING_TITLE` to your meeting's title, exactly as your calendar shows it, and save.
4. Run `previewWhetherAgenda`. Google asks you to let the script see and change your calendar and
   run when you are away. The log shows what the next invite would say. Nothing has changed yet.
5. Run `installWhetherAgenda`. To stop, run `removeWhetherAgenda`.

What it changes:

- Only the text between `--- Whether agenda ---` and `--- End of Whether agenda ---`. Anything else
  in the description stays, and next week's agenda replaces last week's.
- Only that day's meeting, not the series.
- Nothing when Whether has no current reading. The invite keeps what it had.

It needs to be able to edit the meeting: your own, or one whose organizer lets guests change it. We
have not run it on a real account, and Google's reference does not say whether guests are emailed
when a description changes, so try it on a test meeting first.

The request to Whether carries nothing from your calendar.

## The agenda itself

`GET https://whether.work/api/brief/agenda` answers JSON: `ready`, `refusal` (why not, when `ready`
is false), `recordDate`, `agenda` (plain text, null when not ready) and `link`. Any automation that
can fetch a URL and edit a calendar can use it, such as a Power Automate flow for Outlook. The text
is the one each published week carries in the feed (`buildMeetingDescription` in
`lib/export/calendarFeed.ts`).
