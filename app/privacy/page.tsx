import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "../../lib/seo";
import { LegalPageShell } from "../components/legalPageShell";
import { MeasurementChoice } from "./MeasurementChoice";
import { LocalDataControls } from "../components/localDataControls";
import { publisherAuthor, publisherContactPath } from "../../lib/publisher";

/**
 * What this site holds about a reader, written from what the code does.
 *
 * It did not exist. The footer carried Terms and an Acceptable Use Policy, and
 * every use of the word "data" in both means *market* data — while the product
 * stores subscriber addresses, a per-browser identifier the server reads back,
 * and the telemetry streams.
 *
 * The gap mattered more here than it would elsewhere, because the product
 * promises no signup, no key and no trackers (section 1 states each), and the
 * code is genuinely built to honour that (lib/searchTelemetry.ts and
 * lib/activationFunnel.ts each cite it as a constraint on their own payloads). A claim a reader cannot
 * check is worth less than the work that went into making it true.
 *
 * So this page is an inventory, not boilerplate: every item names the thing
 * that stores it. Anything added to lib/storage/keys.ts, TELEMETRY_STREAMS, or
 * a new KV keyspace belongs here the same day — tests/app/privacyPolicy.test.tsx
 * fails when a storage key or a stream is not accounted for.
 */
export const metadata: Metadata = buildPageMetadata({
  title: "Privacy",
  description:
    "What Whether stores about a reader, where it is stored and what it is used for, itemised against the code.",
  path: "/privacy",
  imageAlt: "Whether privacy policy",
});

const paragraph = "text-base leading-7 text-slate-200";
const heading = "text-xl font-semibold text-slate-50";
const subheading = "text-lg font-semibold text-slate-100";

export default function PrivacyPage() {
  return (
    <LegalPageShell title="Privacy" effectiveDate="12/30/2026">
      <section className="space-y-4">
        <p className={paragraph}>
          The guidance is built on public macroeconomic data, and you can read it without an account. The API,
          the MCP endpoint and embeds don&apos;t need one either. Most readers are never asked for anything.
        </p>
        <p className={paragraph}>
          This policy was written from the code. Where it names a place something is stored, the code stores it there.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className={heading}>1. What this site does not do</h2>
        <ul className={`list-disc space-y-2 pl-5 ${paragraph}`}>
          <li>
            No third-party analytics, tag manager, advertising network, or social pixel. There is no
            such script on any page.
          </li>
          <li>
            No web fonts fetched from anyone else. Fonts are served from this site. Loading a page
            tells no third party that you did.
          </li>
          <li>
            One button is an exception you choose. &ldquo;Compare the two&rdquo; on a published brief has your
            browser fetch a dated copy from GitHub, which then sees the request as it would for any page you open there.
          </li>
          <li>
            No account, key, or email is required to read the weekly guidance, call the API, use the MCP
            endpoint, or embed the brief.
          </li>
          <li>
            The search measurement doesn&apos;t record the words you search for. It records which kind of result the
            query led to, how many things matched and whether nothing did. The search page does send your words to
            this site as you type, in page addresses, so they can appear in the request logs described in 2.6. What
            you type in the header&apos;s search stays in your browser until you open the full search results.
          </li>
          <li>Nothing here is sold, rented, or shared for advertising, and no profile is built across sites.</li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className={heading}>2. What is stored and where it is kept</h2>

        <div className="space-y-6">
          <div className="space-y-2">
            <h3 className={subheading}>2.1 Your email address, if you subscribe</h3>
            <p className={paragraph}>
              Subscribing stores your address, the time you subscribed and whether you have confirmed it. It also
              stores whether you want the Monday brief and whether you opted in to alerts between Mondays:
              conditions changing, a score crossing its line, an outsized move in a market input, or, once a month,
              scores that moved. If you had picked a stage or runway band on this site, signing up for
              the Monday brief or its alerts stores those as well, so your emails can print the rules that fit. The
              band is a range, never a figure. This record is
              held in Cloudflare KV and used to send you those emails and nothing else.
            </p>
            <p className={paragraph}>
              If you set pause and restart lines for your own plan on the planning page, they are stored as numbers
              on the two scores for each area you chose, and stay unconfirmed until you click the link. If you left
              the box for your runway band ticked, the band you had chosen when you set those lines is stored with
              them, and the date. The band is one of four, such as 12–24 months, and never a cash or runway figure.
              It is replaced or cleared with the lines. Asking on an answer page for an email about one area, such
              as hiring, stores that area&rsquo;s published lines the same way.
            </p>
            <p className={paragraph}>
              The record also holds a random token for the unsubscribe link and, while a request is waiting for you,
              a separate one-time code for its confirmation link. It keeps the times of any confirmation emails sent
              to your address in the last day, to stop anyone sending it more than three in an hour or six in a day.
              If Cloudflare, which sends the emails, refuses to send to your address because mail to it bounced or
              was marked as spam, it stores when that first happened. A second refusal a day or more later stops all
              mail to the address until you confirm a request from it again.
            </p>
            <p className={paragraph}>
              Nothing is sent until you confirm. Any later request for your address changes nothing until you open
              the link it sends and press Confirm on the page it opens. That goes for turning alerts or the Monday
              brief on or off, setting plan lines, and subscribing again after leaving. The email and confirmation
              page state what the request would change. A confirmation link works once, for 7 days, and stops working
              when a newer request is made for your address.
            </p>
            <p className={paragraph}>
              Every email has an unsubscribe link. It opens a page with one button, so a mail filter that opens
              links to scan them cannot unsubscribe you. Pressing the button deactivates the record immediately and
              drops any request still waiting.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className={subheading}>2.2 A random identifier your browser may still hold</h3>
            <p className={paragraph}>
              Until December 23, 2026, saving a decision or a Decision Shield preset made your browser generate a
              random identifier and keep it in local storage. Nothing on this site makes, reads or sends one now.
            </p>
            <p className={paragraph}>
              It was not derived from anything about you and was never joined to your email address. If your
              browser still holds one, clearing site data removes it.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className={subheading}>2.3 Things you deliberately save</h3>
            <p className={paragraph}>
              Everything you set stays in your browser and is never sent: your operator profile, the decisions
              you watch, drafts of your own pause and restart lines, the last guidance this browser saw, the
              theme, the one-time explainers you have dismissed, your recent questions and device-local answer
              feedback. A decision you type into &ldquo;Check a
              decision&rdquo; is answered in your browser too. A link you copy to that answer is the exception. The
              decision you typed is written into the link, so whoever opens it sends that text to this site.
              There it can appear in the request logs described in 2.6. When a page reloads itself because part of it
              didn&apos;t arrive, the tab counts that until it closes.
            </p>
            <p className={paragraph}>
              &ldquo;Ask the brief&rdquo; on the guides page works differently. Your question is sent to this site to
              be answered, in an address, and is written into the address of the page you are on, so it can appear
              in the same logs. The company rows you run through &ldquo;Portfolio triage&rdquo; on the share page are
              scored in your browser and are not sent here. A firm name you add to the slide and memo downloads
              beside it is sent, in the download&rsquo;s address, so it can appear in those logs too.
            </p>
            <p className={paragraph}>
              A runway plan link you copy holds its figures after a # sign, a part of the address that browsers
              do not send. Whoever opens it sees the plan, and this site does not. Runway links copied before
              December 22, 2026 hold the figures in the part that is sent, so opening one sends them here once.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className={subheading}>2.4 Three cookies, set only by a choice you make</h3>
            <p className={paragraph}>
              Picking a company stage writes a cookie so the panels on a page agree with each other
              and the guidance is calibrated the same way everywhere. Picking a cash runway band, or typing
              figures that put you in one, writes a second for the same reason, with the day you did it, so the
              guidance can allow for the months since. It holds the band, such as 12–24 months, never a figure
              you typed.
              Picking a decision under &ldquo;What are you deciding?&rdquo; writes a third, holding only
              that area&rsquo;s name, so your next visit opens on the same answer. Each is read only by
              this site and set by no other action.
            </p>
            <p className={paragraph}>
              Looking up a ticker on the runway planner sends that ticker to this site, which reads the SEC&apos;s
              public data for it. The figures it returns stay in your browser with the rest of your figures.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className={subheading}>2.5 Usage measurement</h3>
            <p className={paragraph}>
              Pages report how fast they loaded, which route was moved to from which, whether a
              subscription was made, and whether the brief was copied and in which format. They also report the
              shape of a search, described above.
            </p>
            <p className={paragraph}>
              A visit to the brief also reports where it arrived from, as a coarse bucket: a search engine, a link
              or typed directly, never the referring URL. It reports whether this browser had opened the brief
              before, whether the visit used any control on the page, and the section the first one was in. It does
              not report which control. A visit that arrives from outside the site reports the kind of page it
              arrived on (an answer page, say, not which one) and the same coarse bucket, and then whether that tab
              went on to a second page. It does not report which page that was or how long it stayed. The tab
              remembers its first page in session storage until it closes.
            </p>
            <p className={paragraph}>
              A click that did nothing, on something that looked as if it would (a chart, a stamp, a glyph), reports
              the page, the section it was in and that kind of element. The words clicked and the place on
              the screen are left out. Everything in 2.5 up to here goes to Cloudflare Analytics Engine, and section 5
              turns it off for one browser.
            </p>
            <p className={paragraph}>
              A request to the MCP server records which tool ran, how it ended and a label from a fixed
              list, such as the answer page returned. It does not record the question, plan or figures
              sent. Section 5 cannot turn this off, because the request does not come from a browser.
            </p>
            <p className={paragraph}>
              When you use Whether through Claude, ChatGPT or another assistant, each call carries only the
              arguments the assistant sends for that one tool, such as your question, a plan you described or
              your company&apos;s figures. They are used to work out that answer and are not stored. The server
              never asks for your conversation, your account with the assistant or who you are, and every tool
              only reads. The plain-GET form of the endpoint puts the arguments in the address, and an address
              can appear in the request logs described in 2.6.
            </p>
            <p className={paragraph}>
              If your workspace adds Whether&apos;s Slack app, Slack sends this site the words typed after
              /whether, or the message someone picks for &ldquo;Check with Whether&rdquo;, along with the ids and
              names Slack attaches to every request. The words are used to work out the answer. None of it is
              stored or recorded, and only the person who asked sees the reply.
            </p>
            <p className={paragraph}>
              Answer feedback reports whether an answer was useful, an optional reason from a fixed list and the
              surface it came from. It does not report the question text.
            </p>
            <p className={paragraph}>
              Public pages in the answers, signals and companies sections record that they were fetched, which
              section they belong to, whether the request asked for Markdown, and a coarse class for the caller
              (a person, a live retrieval assistant, a search-index crawler, a training crawler, a monitor, or unknown). For a retrieval
              assistant, the site checks the network address Cloudflare reports against provider ranges
              configured on the server and stores only whether it matched. It does not store the address, the
              user-agent string, the question or any other text. The server writes this record and a browser
              cannot turn it off.
            </p>
            <p className={paragraph}>
              For all of these, only the event is written: no IP address, no user-agent string, and none of the
              identifiers above. A record with a field the intake does not expect is refused.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className={subheading}>2.5a Pages saved for offline reading</h3>
            <p className={paragraph}>
              Your browser keeps a copy of the pages you have opened, and of the fonts and scripts they
              need, so the brief still opens without a connection. It is a copy of what this site already
              sent you. No record of what you read is made here or anywhere else, and nothing about it is
              sent back. When you are offline, the page names the reading it is showing. Clearing site data removes it.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className={subheading}>2.6 Abuse limits and server logs</h3>
            <p className={paragraph}>
              Endpoints that send email or accept public writes are rate-limited against the network
              address Cloudflare reports for the request. That address is used as a counter key
              inside Cloudflare&apos;s rate limiter. This site does not store it.
            </p>
            <p className={paragraph}>
              This site runs on Cloudflare, which processes every request to serve
              it, and request-level logging and tracing are enabled for debugging. Cloudflare acts as
              our infrastructure provider and handles that data under its own terms.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className={heading}>3. Who else is involved</h2>
        <p className={paragraph}>
          Cloudflare hosts the site and provides its storage, email sending, logging, and
          measurement. It is the only service that receives anything about a reader.
        </p>
        <p className={paragraph}>
          Our servers fetch the data the product is built on from Treasury, the St. Louis Fed (FRED) and
          market quote providers, on a schedule. Those requests carry nothing about you, and are made whether
          or not anyone is reading.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className={heading}>4. How long things are kept</h2>
        <p className={paragraph}>
          A subscription is kept until you unsubscribe. Until November 15, 2026, this site could also store
          decisions you recorded and a browser notification subscription. Nothing on the site uses those records
          now, but they had no end date, so any that remain are kept until we delete them. Cloudflare keeps the
          request logs and traces in 2.6 for up to seven days. Measurement is retained by Cloudflare Analytics Engine on its own schedule and is read back
          only in aggregate, over a trailing window, for the operational history published on{" "}
          <Link href="/signals#source-board" className="text-sky-300 underline-offset-2 hover:underline">
            the trust page
          </Link>
          .
        </p>
        <p className={paragraph}>
          We back up subscriptions and saved settings every day, so a mistake can&rsquo;t wipe them out. The backups
          are private, and each one is deleted after about 35 days. They stay on Cloudflare, and the editor may keep a
          copy on their own computer in case the Cloudflare account is lost. If you ask us to delete your address, it
          comes off the live list right away and out of the last backup within that time.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className={heading}>5. Your choices</h2>
        <ul className={`list-disc space-y-2 pl-5 ${paragraph}`}>
          <li>Stop the emails with the unsubscribe link in any of them. No reply or account needed.</li>
          <li>
            <MeasurementChoice />
          </li>
          <li>
            <LocalDataControls />
          </li>
          <li>
            &ldquo;Clear saved data&rdquo; keeps two things: a choice to turn measurement off, and the pages saved for
            offline reading (2.5a). Clearing this site&rsquo;s data in your browser&rsquo;s settings removes those too.
          </li>
          <li>
            Ask for a copy of what is held against your address, or for it to be deleted, by emailing{" "}
            <a
              href={`mailto:${publisherAuthor.email}`}
              className="text-sky-300 underline-offset-2 hover:underline"
            >
              {publisherAuthor.email}
            </a>
            . One person reads that inbox, so say which address to look up.
          </li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className={heading}>6. Changes</h2>
        <p className={paragraph}>
          The source is public, so changes to this policy show in its history next to the code that made them
          necessary. A material change moves the effective date above. If this policy doesn&apos;t answer your question,
          ask the editor through the{" "}
          <Link href={publisherContactPath} className="text-sky-300 underline-offset-2 hover:underline">
            contact page
          </Link>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
