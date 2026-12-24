# Exports (`lib/export/`)

Everything a reader takes away: pasted text, slides, memos, images, calendar files and embeds. People who have never seen the site read these.

- **Render one document.** A format is a function of the `BriefDocument` (`lib/report/brief/briefDocument.ts`). Never build one from the assessment: that is how four formats once printed four calls for one week.
- **Shared words are in `exportTerms.ts`** (conditions, margin, source) and `EXPORT_SECTION_HEADINGS` in `briefBuilders.ts`. Change a term there and it changes everywhere.
- **Every export carries** the date, the call, what pauses and restarts it, the source, and a link back from `briefPermalink.ts`. No tracking codes on links.
- **The reader's own figures stay in the browser.** `privateArtifacts.ts` runs there on public data from `privateArtifactWeek.ts`. Don't send a typed figure to the server.
- **Pinned.** `tests/lib/export/briefFormatsPinned.test.ts` holds every format byte for byte on four weeks. After a change you meant, run `bun run pins` and read what it prints: an unexpected line is the bug.
- **Shown at** `/share` (`app/share/`). A new format is one entry in `app/share/sharePageFormats.tsx`.
