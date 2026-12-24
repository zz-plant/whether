# Hot files

Where most work lands, so a first read of the repo starts there. For today's counts:

```bash
git log --since='30 days ago' --pretty=format: --name-only | rg -v '^$' \
  | rg -v '^(tests|docs|data)/' | sort | uniq -c | sort -rn | head -20
```

| File | What it owns | Read first |
| --- | --- | --- |
| `app/page.tsx` | The home page route: its data boundary and the sections in order. Each section has its own file in `app/components/home/`. It renders offline: test it with `renderHome()` from `tests/fixtures/renderHome.ts`. | `app/components/home/AGENTS.md`, which maps section to file |
| `app/homePageModel.ts` | The week those sections share, built from `app/homePageReading.ts`, `app/homePageSignals.ts`, `app/homePageAreas.ts` and `app/homePageTrust.ts`. | `app/components/home/AGENTS.md` |
| `app/components/DecisionHero.tsx` | The first screen: the sky, the call and the two scores. | `app/components/home/AGENTS.md`, `lib/report/AGENTS.md` |
| `app/history/page.tsx` | The record and month-end views. Last *completed month*, never "now". | lessons: `tests-and-copy-rules` |
| `app/operate/planningPageModel.ts` | The plan page model. | `app/operate/components/AGENTS.md` |
| `app/signals/page.tsx` | "Why this guidance?": the signals, their sources and the checks (it took over `/trust`). | `app/signals/AGENTS.md` |
| `lib/navigation/informationArchitecture.ts` | The rails, labels and links every page draws from. | `tests/lib/navigation/navigationInformationArchitecture.test.ts` |
| `app/share/page.tsx` | Every copy, file and image format; builders in `lib/export/`. | lessons: `dead-features-and-honesty` |
| `app/answers/decisionAnswerPageContent.tsx` | The answer pages. | `tests/app/answers/answerPageReaderCopy.test.tsx` |
| `app/brief/[week]/page.tsx` | A published week from the frozen archive. | lessons: `automation-and-deploy-gate` |
| `lib/report/wording/reportCopy.ts` | Shared reader-facing labels. Copy on more than one page belongs here. | `lib/report/AGENTS.md` |
| `lib/agent/tools.ts` | Every tool an agent can call, for all transports. | `docs/agents/agent-interface.md` |
| `worker/index.ts` | The Worker's entry and every scheduled run. | `worker/AGENTS.md` |

Before editing any of these, run `bun run agent:route -- "<task>"` and open the nested
`AGENTS.md` that applies. A change to one usually has a sibling test that renders it
(`tests/repoRules/readerVocabulary.test.tsx`, `tests/app/pageReaderContradictions.test.tsx`), so run those too.
