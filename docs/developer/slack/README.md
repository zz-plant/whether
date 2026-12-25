# Whether in Slack

Canonical. Check a plan against this week's guidance in the channel where someone proposed it.

| In Slack | Answer |
| --- | --- |
| `/whether hire 2 SDRs at $90k each` | The call, why, how the figures were read, the line it waits on, and a version you can undo |
| `/whether standup` | The week in three lines: what changed, what is on hold, what would change it |
| **More actions → Check with Whether**, on any message | The same answer for the plan in that message |
| `/whether help` | These three |

Only the person who asked sees the reply. It is the answer "Check a decision" gives on the site, from
the same rules. No model reads the text, and nothing is stored.

This is separate from the Monday post, which needs no app: a channel's incoming webhook does it.

## Set it up

The app does not exist until someone creates it. One app serves one workspace unless it is listed
publicly.

1. At <https://api.slack.com/apps>, choose **Create New App → From a manifest**, pick the workspace,
   and paste [manifest.json](manifest.json).
2. **Install to Workspace**. It asks to add the command and the shortcut, and for no access to
   messages: Slack sends only the text after `/whether`, or the one message someone picks.
3. Under **Basic Information**, copy the **Signing Secret** and set it on the Worker as
   `SLACK_SIGNING_SECRET`. Until it is there, both addresses answer 503 and Slack says the app failed.

If the Worker already has that secret for another Slack app, use that app: add the command, the
shortcut and the two addresses from the manifest to it. A Worker holds one signing secret.

## How it answers

- `POST /api/slack/command` takes the command, and `POST /api/webhooks/slack/actions` the shortcut.
  Both check Slack's signature over the raw body and refuse a request more than five minutes old.
- Slack gives a command three seconds. A reading that takes longer is answered at the `response_url`
  Slack sent, and the person sees "Checking against this week's guidance…" first.
- A reply from a saved or old reading says so.

## Links to Whether

A pasted `whether.work` link already shows the page's title, description and card, in every
workspace. A custom unfurl would need a bot token and permission to see links in every channel, so
this app does not ask for one.
