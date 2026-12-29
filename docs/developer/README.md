# Developer docs

Public docs for connecting Whether to your own tools.

## Start here

### I need my first machine-readable weekly brief

Read `quickstart.md`.

It covers:
- pulling the weekly brief
- checking that it's fresh and that the weekly and monthly readings agree
- a minimal integration that is safe to publish from

### I need endpoint contracts and payload expectations

Read `api-reference.md`.

It covers:
- which endpoint to use for what
- request and response conventions
- the fields to keep when you pass the data on

### I need production delivery or alert workflows

Read `integrations.md`.

It covers:
- the order to pull data in
- health and cadence checks
- how to send alerts and deliveries

### I need each week's agenda in our own meeting invite

Read `calendar/README.md`: a Google Calendar script, a file for Outlook and Apple Calendar, and the agenda as an API.

### I need this week's lines in a spreadsheet

Read `spreadsheets/README.md`: the `=WHETHER` function for Google Sheets and a Power Query table for Excel.

### I need to check plans from inside Slack

Read `slack/README.md`: the `/whether` command and "Check with Whether" on a message, from an app you create with one file.

### I need a fallback path when CLI install or auth is blocked

Read `cli-fallback.md`.

## Intended audience

- platform engineers integrating Whether into internal systems
- developers whose AI tools or agents read the brief as data
- operations teams sending the brief to Slack, email, or webhooks

## What a good integration preserves

- **Decision transmission**: keep the posture and what changed along with the macro data
- **Traceability**: keep `generatedAt`, `recordDateLabel`, `version`, `summaryHash`, and provenance fields
- **Operational safety**: block sends when `/api/health` is degraded or cadence alignment is broken
- **Artifact quality**: keep the output easy to share and cite

## Quick check

Run this before you connect anything new:

```bash
curl -fsS "http://localhost:3000/api/agent?cadence=weekly" \
  | jq '{generatedAt, recordDateLabel, version, summaryHash, posture: .posture.label}'
```

## Source-of-truth boundaries

These docs cover external integration behavior.

For contributor workflow and repo policy, use:
- `../development-playbook.md`
- `../agents/README.md`

For in-product machine-route discovery, use:
- `/operate` (developer references are linked from the page)

Keep new discovery copy aligned with that surface so endpoint guidance does not fragment across the repo.
