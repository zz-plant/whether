import type { Metadata } from "next";
import { ActionLink } from "../components/ui/actionLink";
import { createBreadcrumbTrail } from "../../lib/navigation/breadcrumbs";
import { JsonLdScript } from "../components/jsonLdScript";
import {
  buildBreadcrumbList,
  buildCanonicalUrl,
  buildPageMetadata,
  organizationName,
  websiteId,
} from "../../lib/seo";
import { graph } from "../../lib/seo/pageStructuredData";
import {
  buildPublisherSchema,
  publisherAuthor,
  publisherContactPath,
  publisherProfilePath,
} from "../../lib/publisher";
import { ContentPageShell } from "../components/ui/contentPageShell";

export const metadata: Metadata = buildPageMetadata({
  title: "Contact Whether",
  description: "How to reach the editor of Whether for corrections, questions, or coverage requests.",
  path: publisherContactPath,
  imageAlt: "Contact Whether",
});

export default function ContactPage() {
  const structuredData = graph([
    {
      "@type": "ContactPage",
      url: buildCanonicalUrl(publisherContactPath),
      name: "Contact Whether",
      isPartOf: { "@id": websiteId },
    },
    buildPublisherSchema(organizationName),
    buildBreadcrumbList(createBreadcrumbTrail([{ path: "/" }, { path: publisherContactPath, label: "Contact" }])),
  ]);

  return (
    <ContentPageShell measure="prose">
      <JsonLdScript data={structuredData} />

      <section className="weather-panel space-y-4 px-5 py-5 sm:px-6 sm:py-6">
        {/* No emblem beside the heading (2026-10-09): an editorial-desk drawing
            said nothing the heading and the address do not. */}
        <div className="space-y-2 max-w-xl">
          <h1 className="text-fluid-2xl font-semibold text-slate-100">Contact</h1>
          <p className="text-fluid-base text-slate-300">
            Whether is written and maintained by {publisherAuthor.name}, its editor.
          </p>
          <p className="text-fluid-base text-slate-300">
            Email:{" "}
            <a
              href={`mailto:${publisherAuthor.email}`}
              className="text-sky-300 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              {publisherAuthor.email}
            </a>
          </p>
        </div>
      </section>

      <section className="weather-panel space-y-3 px-5 py-5 sm:px-6 sm:py-6">
        <h2 className="type-section">What to send</h2>
        <ul className="space-y-2 text-fluid-base text-slate-300">
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-slate-500">
              •
            </span>
            <span>
              <span className="font-semibold text-slate-100">Corrections.</span> Give the date of the brief or
              archive period. If it is wrong, it gets a correction note and the original stays up.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-slate-500">
              •
            </span>
            <span>
              <span className="font-semibold text-slate-100">Method questions.</span> The formulas and sources are
              published on the sources page. Start there.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-slate-500">
              •
            </span>
            <span>
              <span className="font-semibold text-slate-100">Integration questions.</span> The machine-readable
              weekly brief is documented in the API reference.
            </span>
          </li>
        </ul>
        <div className="flex flex-wrap gap-2 pt-1">
          <ActionLink href={publisherProfilePath} variant="pill">
            About Whether
          </ActionLink>
          <ActionLink href="/signals#source-board" variant="pill">
            Sources and formulas
          </ActionLink>
          <ActionLink href="/api-docs" variant="pill">
            API reference
          </ActionLink>
        </div>
      </section>
    </ContentPageShell>
  );
}
