import type { DownloadableResourcePageConfig } from "../app/resources/components/downloadableResourcePage";

export const downloadableResources = {
  "capital-posture-template": {
    metadata: {
      title: "Capital planning template",
      description:
        "Capital planning template with SAFE/RISKY/DANGEROUS classes and pause line fields, ready to put in front of a board.",
      path: "/resources/capital-posture-template",
      imageAlt: "Capital planning template",
      imageParams: { template: "guides", title: "Capital planning template" },
    },
    heroDescription:
      "One page for weekly leadership syncs and monthly board packets.",
    heroItems: [
      "Guidance, room before a change and effective date",
      "SAFE / RISKY / DANGEROUS decision map",
      "Pause lines with owners and escalation windows",
    ],
    downloadCta: {
      href: "/downloads/capital-posture-template.md",
      label: "Download the template",
      conversionEvent: "download",
    },
    secondaryCta: {
      href: "/operate",
      label: "Open the guided version in the plan",
      conversionEvent: "request",
    },
    internalLinks: [
      {
        href: "/resources/capital-discipline-venture-backed-companies",
        label: "Capital discipline for venture-backed companies",
      },
      {
        href: "/resources/board-level-capital-posture-framework",
        label: "Board-level capital discipline framework",
      },
    ],
    printModeClassNames: {
      heroPanel: "print:border print:border-slate-300 print:bg-white",
      title: "print:text-slate-900",
      description: "print:text-slate-700",
      list: "print:text-slate-700",
      ctaRow: "print:hidden",
    },
  },
  "reversal-trigger-checklist": {
    metadata: {
      title: "Pause line checklist",
      description:
        "Setting a pause line on a capital decision the board will see: what number it sits at, how long a breach must last, who acts and how to roll back.",
      path: "/resources/reversal-trigger-checklist",
      imageAlt: "Pause line checklist",
      imageParams: { template: "guides", title: "Pause line checklist" },
    },
    heroDescription: "Use before approving any Risky commitment.",
    heroItems: [
      "Set the pause line's value and how long a breach must last.",
      "Name the owner and the escalation recipient.",
      "Write down how to roll back and how long that may take.",
      "Check the data source and how often it updates.",
      "Write down when the board hears about a breach.",
    ],
    heroItemsOrdered: true,
    downloadCta: {
      href: "/downloads/reversal-trigger-checklist.md",
      label: "Download the checklist",
      conversionEvent: "download",
    },
    secondaryCta: {
      href: "/resources/decision-shield-overview",
      label: "See how we check a decision",
      conversionEvent: "request",
    },
    internalLinks: [
      {
        href: "/resources/capital-discipline-venture-backed-companies",
        label: "Capital discipline for venture-backed companies",
      },
      {
        href: "/resources/board-level-capital-posture-framework",
        label: "Board-level capital discipline framework",
      },
    ],
  },
  "quarterly-capital-posture-memo-example": {
    metadata: {
      title: "Quarterly capital planning memo example",
      description:
        "A worked example memo for board updates on capital conditions, risk classes and pause lines.",
      path: "/resources/quarterly-capital-posture-memo-example",
      imageAlt: "Quarterly capital planning memo example",
      imageParams: { template: "guides", title: "Quarterly capital planning memo example" },
    },
    /* Worked, not blank. This was 310 bytes of empty headings — the same
       skeleton as the template beside it — while the word "example" is the
       whole of what it promises a reader who already has the template. It is a
       filled quarter now, labelled illustrative at the top of the file and
       here, because a memo with real-looking figures and no such label is a
       live claim that goes stale the week after it ships. */
    heroDescription:
      "One quarter with the guidance, decisions, pause lines and board asks filled in, to read before you write your own.",
    heroItems: [
      "One-sentence guidance with the reading behind it",
      "SAFE / RISKY / DANGEROUS decisions, classified by how hard they are to undo",
      "Three pause lines, each with a number, a duration, an owner and what happens next",
      "Board approvals and guardrails requested",
      "The figures are illustrative and were never a published reading. The live guidance is on the home page.",
    ],
    downloadCta: {
      href: "/downloads/quarterly-capital-posture-memo-example.md",
      label: "Download the memo",
      conversionEvent: "download",
    },
    secondaryCta: {
      href: "/resources/capital-posture-template",
      label: "Open template",
      conversionEvent: "download",
    },
    internalLinks: [
      {
        href: "/resources/capital-discipline-venture-backed-companies",
        label: "Capital discipline for venture-backed companies",
      },
      {
        href: "/resources/board-level-capital-posture-framework",
        label: "Board-level capital discipline framework",
      },
    ],
    printModeClassNames: {
      heroPanel: "print:border print:border-slate-300 print:bg-white",
      title: "print:text-slate-900",
      description: "print:text-slate-700",
      list: "print:text-slate-700",
      ctaRow: "print:hidden",
    },
  },
} satisfies Record<string, DownloadableResourcePageConfig>;

type DownloadableResourceSlug = keyof typeof downloadableResources;

export const downloadableResourceSlugs = Object.keys(downloadableResources) as DownloadableResourceSlug[];

export const findDownloadableResourceBySlug = (slug: string): DownloadableResourcePageConfig | null =>
  downloadableResources[slug as DownloadableResourceSlug] ?? null;
