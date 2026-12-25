import assert from "node:assert/strict";
import { afterEach, describe, it, setSystemTime } from "bun:test";
import { readFileSync } from "node:fs";

import { planLineEmail } from "../../../lib/alert/alertTemplates";
import { runMonthEndPulse } from "../../../lib/alert/monthEndPulse";
import { emailTextFooter, escapeHtml, renderEmailShell, unsubscribeHeaders } from "../../../lib/email/emailShell";
import { isSharedArrivalQuery } from "../../../lib/report/brief/briefArtifact";
import { HOME_MONDAY_EMAIL_HASH } from "../../../lib/report/home/homeSectionModel";
import { sendWeeklyBrief } from "../../../lib/email/sendWeeklyBrief";
import { resolveEmailBaseUrl } from "../../../lib/email/publicBaseUrl";
import { getSubscriberStore, resetSubscriberStore } from "../../../lib/email/subscriberStore";
import { liveMacroSeries } from "../../fixtures/reportFixtures";
import { buildOperatingSnapshot } from "../../../lib/operatingState/snapshot";
import { siteUrl } from "../../../lib/siteUrl";
import { snapshotData } from "../../../lib/snapshot";
import { FakeKv } from "../../fixtures/fakeKv";

/*
 * One email shell, resolved through `lib/siteUrl`.
 *
 * There were three: `baseHtml` in the alert templates, a copy of it inline in
 * the weekly brief, and the month-end pulse's own, which had no footer and no
 * unsubscribe link in its HTML part. The copy is why the 2026-09-17 fix that
 * moved the weekly email onto `siteUrl` missed the alerts: their shell, their
 * unsubscribe URL and their text bodies kept the production origin.
 *
 * On production the configured origin and the old literal are the same string,
 * so no rendered assertion can tell them apart — the lane where they differ is
 * the one this suite never runs in. The first two cases pin that production
 * output did not move; the third is a source read, and says so. The one move
 * since is deliberate: the ask for a forwarded copy's reader (2026-12-01).
 */

const PRODUCTION_ORIGIN = "https://whether.work";

/** Installs an EMAIL binding that keeps what it was handed; the stub drops the bodies. */
const captureMail = () => {
  const sent: Array<{ subject: string; html: string; text: string; headers?: Record<string, string> }> = [];
  const previous = Reflect.get(globalThis, "EMAIL");
  Reflect.set(globalThis, "EMAIL", {
    send: async (message: { subject: string; html: string; text: string; headers?: Record<string, string> }) => {
      sent.push(message);
    },
  });
  const restore = () => {
    if (previous === undefined) Reflect.deleteProperty(globalThis, "EMAIL");
    else Reflect.set(globalThis, "EMAIL", previous);
  };
  return { sent, restore };
};

/* The shell's closing lines exactly as production mailed them before the shell
   was shared, with the unsubscribe token as `TOKEN`, in the colours of the
   night palette (Forecast's since 2026-11-12, lib/image/ogTheme.ts). */
const PRODUCTION_SHELL_FOOTER = [
  `<div style="margin-top:24px;">`,
  `<a href="https://whether.work" style="display:inline-block;padding:12px 24px;border-radius:8px;background:#e8ecf4;color:#10141c;text-decoration:none;font-weight:600;font-size:0.9rem;">View full brief →</a>`,
  `</div>`,
  `<p style="margin-top:32px;font-size:0.75rem;color:#9aa8c0;">Based on public data. Your situation may vary.</p>`,
  `<p style="margin-top:24px;font-size:0.8rem;color:#b8c2d4;">Forwarded to you? <a href="https://whether.work/?ref=share#email-monday" style="color:#e8ecf4;text-decoration:underline;">Get the Monday email</a></p>`,
  `<hr style="border:none;border-top:1px solid #40454f;margin-top:24px;" />`,
  `<table role="presentation" style="width:100%;border-collapse:collapse;"><tr>`,
  `<td style="font-size:0.7rem;color:#9aa8c0;padding-top:12px;">`,
  `<a href="https://whether.work/signals#formula-reference" style="color:#9aa8c0;text-decoration:underline;">Methodology</a>`,
  ` · `,
  `<a href="https://whether.work/share" style="color:#9aa8c0;text-decoration:underline;">Share</a>`,
  ` · `,
  `<a href="https://whether.work" style="color:#9aa8c0;text-decoration:underline;">whether.work</a>`,
  ` · <a href="https://whether.work/api/email/unsubscribe?token=TOKEN" style="color:#9aa8c0;text-decoration:underline;">Unsubscribe</a>`,
  `</td></tr></table>`,
  `</body></html>`,
];

const PRODUCTION_SHELL_HEAD = `<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#10141c;color:#b8c2d4;">`;

afterEach(() => {
  Reflect.deleteProperty(globalThis, "WHETHER_DURABLE_KV");
  resetSubscriberStore();
});

/** The Monday mail for the Aug 28 reading, as a verified subscriber receives it. */
const mailWeeklyBrief = async (now: Date, options: { baseUrl?: string } = {}) => {
  const snapshot = buildOperatingSnapshot({
    treasury: { ...snapshotData, isLive: true, record_date: "2026-08-28", fetched_at: "2026-08-28T12:00:00.000Z" },
    macroSeries: liveMacroSeries,
    now,
  });
  const mail = captureMail();
  try {
    await sendWeeklyBrief({ snapshot, weeklyCall: snapshot.weeklyCall, now, ...options });
  } finally {
    mail.restore();
  }
  return mail.sent;
};

describe("the shared email shell, on production", () => {
  it("mails an alert byte for byte as it was mailed before", () => {
    assert.equal(siteUrl, PRODUCTION_ORIGIN, "precondition: this pin is about the production origin");

    const { subject, html, text } = planLineEmail({ headline: "PH", body: "PB" }, "tok");

    assert.equal(subject, "Whether Alert — PH");
    assert.equal(
      html,
      [
        PRODUCTION_SHELL_HEAD,
        `<h1 style="font-size:1.25rem;font-weight:600;margin:0 0 4px;color:#e8ecf4;">Whether Plan Alert</h1>`,
        `<table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px;">`,
        `<tr>`,
        `<td style="padding:12px 16px;border:1px solid #40454f;border-radius:8px;background:#2a1719;">`,
        `<p style="font-size:0.85rem;color:#f0666a;margin:0;"><strong>PH</strong></p>`,
        `</td></tr></table>`,
        `<div style="margin-top:12px;">`,
        `<table role="presentation" style="width:100%;border-collapse:collapse;">`,
        `<tr>`,
        `<td style="padding:16px;border:1px solid #40454f;border-radius:8px;background:#161b26;">`,
        `<p style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.1em;color:#9aa8c0;margin:0 0 6px;">What you set and where the scores are</p>`,
        `<p style="font-size:1.1rem;font-weight:600;margin:0;color:#e8ecf4;">PB</p>`,
        `</td></tr></table>`,
        `</div>`,
        ...PRODUCTION_SHELL_FOOTER.map((line) => line.replace("TOKEN", "tok")),
      ].join("\n"),
    );
    assert.equal(
      text,
      [
        "Whether Plan Alert",
        "PH",
        "PB",
        "",
        "Review your rules: https://whether.work/operate#ops-plan-lines",
        "---",
        "Whether · weekly operating brief",
        "Forwarded to you? Get the Monday email: https://whether.work/?ref=share#email-monday",
        "Unsubscribe: https://whether.work/api/email/unsubscribe?token=tok",
      ].join("\n"),
    );
  });

  it("frames the weekly brief in the same shell it was mailed in before", async () => {
    resetSubscriberStore();
    const store = getSubscriberStore();
    const subscriber = await store.subscribe("operator@example.com");
    await store.verifyEmail(subscriber.confirmToken ?? "");

    const now = new Date("2026-08-31T12:00:00.000Z");
    const [message] = await mailWeeklyBrief(now);
    assert.ok(message, "the subscriber was mailed");
    const lines = message.html.split("\n");
    assert.equal(lines[0], PRODUCTION_SHELL_HEAD);
    /* The one move in the head since: the week's bee beside the title (2026-12-08), a
       hosted PNG at 96px with an empty alt, since the body's first lines name the
       condition. The title itself is the line it always was. */
    assert.match(
      lines[1] ?? "",
      /^<table role="presentation"[^>]*><tr><td[^>]*><img src="https:\/\/whether\.work\/mascot\/bee-(sunny|cloudy|stormy|freezing)\.png" width="96" height="96" alt="" [^>]*\/><\/td><td[^>]*>/,
    );
    assert.ok(
      (lines[1] ?? "").includes(`<h1 style="font-size:1.25rem;font-weight:600;margin:0 0 4px;color:#e8ecf4;">Whether Weekly Brief</h1>`),
      "the title is unchanged",
    );
    assert.deepEqual(
      lines.slice(-PRODUCTION_SHELL_FOOTER.length),
      PRODUCTION_SHELL_FOOTER.map((line) => line.replace("TOKEN", encodeURIComponent(subscriber.token))),
    );
    assert.match(message.text, /\n---\nWhether · weekly operating brief\nForwarded to you\? Get the Monday email: https:\/\/whether\.work\/\?ref=share#email-monday\nUnsubscribe: https:\/\/whether\.work\/api\/email\/unsubscribe\?token=\S+$/);

    /* Gmail clips a message over 102 KB, and a clipped brief ends in a "View
       entire message" link instead of the footer. The rendered brief is the one
       thing that leaves the building weekly, so the ceiling is a test. */
    assert.ok(message.html.length < 100_000, `the brief's HTML is ${message.html.length} bytes; Gmail clips past 102 KB`);
  });

  /* A source read, because on production the two are the same string. */
  it("writes no origin of its own in any sender", () => {
    for (const file of [
      "lib/email/emailShell.ts",
      "lib/email/sendWeeklyBrief.ts",
      "lib/alert/alertTemplates.ts",
      "lib/alert/monthEndPulse.ts",
      "lib/email/publicBaseUrl.ts",
    ]) {
      const source = readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
      assert.doesNotMatch(source, /https:\/\/whether\.work/, `${file} resolves its links through lib/siteUrl`);
    }
  });
});

describe("the shared email shell, on a deployment that is not production", () => {
  const previewOrigin = "https://abc123-whether.example.workers.dev";

  it("points every link at the host the send came from", () => {
    const { html, text } = planLineEmail({ headline: "PH", body: "PB" }, "tok", previewOrigin);

    assert.match(html, new RegExp(`href="${previewOrigin.replace(/\./g, "\\.")}"`), "the brief button carries the send's origin");
    assert.match(html, /abc123-whether\.example\.workers\.dev\/api\/email\/unsubscribe\?token=tok/, "the footer link reaches the deployment that sent it");
    assert.doesNotMatch(html, /https:\/\/whether\.work/, "no link in the mail points at production");
    assert.match(text, /Unsubscribe: https:\/\/abc123-whether\.example\.workers\.dev\/api\/email\/unsubscribe\?token=tok/);
  });

  it("carries the send's host through the weekly brief", async () => {
    resetSubscriberStore();
    const store = getSubscriberStore();
    const subscriber = await store.subscribe("preview@example.com");
    await store.verifyEmail(subscriber.confirmToken ?? "");

    const now = new Date("2026-08-31T12:00:00.000Z");
    const [message] = await mailWeeklyBrief(now, { baseUrl: previewOrigin });
    assert.ok(message);
    assert.match(message.html, /abc123-whether\.example\.workers\.dev\/api\/email\/unsubscribe\?token=/, "the footer link reaches the deployment that sent it");
    assert.match(message.html, /<img src="https:\/\/abc123-whether\.example\.workers\.dev\/mascot\/bee-/, "the header bee comes from the deployment that sent it");
    assert.match(message.text, /https:\/\/abc123-whether\.example\.workers\.dev\/operate#ops-plan-lines/, "the plan-lines link stays on the deployment");
    assert.doesNotMatch(message.text, /https:\/\/whether\.work/, "no link in the brief points at production");
  });

  it("takes the origin from a trusted request host and ignores a forged one", () => {
    const configured = [process.env.APP_BASE_URL, process.env.NEXT_PUBLIC_APP_URL];
    delete process.env.APP_BASE_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    try {
      assert.equal(resolveEmailBaseUrl(new Request("http://localhost:8787/api/email/send-weekly")), "http://localhost:8787");
      assert.equal(resolveEmailBaseUrl(new Request(`${previewOrigin}/api/email/send-weekly`)), previewOrigin);
      assert.equal(resolveEmailBaseUrl(new Request("https://evil.example/api/email/send-weekly")), siteUrl, "a forged Host header cannot choose the link target");
      /* Cloudflare refuses a List-Unsubscribe with an http link, and the whole message with it. */
      assert.equal(resolveEmailBaseUrl(new Request("http://whether.work/api/email/send-weekly")), siteUrl, "a send triggered over http still mails https links");
      assert.equal(resolveEmailBaseUrl(new Request(`${previewOrigin.replace("https:", "http:")}/api/email/send-weekly`)), previewOrigin);
      assert.equal(resolveEmailBaseUrl(), siteUrl, "a cron send has no request and keeps the production origin");
    } finally {
      if (configured[0] !== undefined) process.env.APP_BASE_URL = configured[0];
      if (configured[1] !== undefined) process.env.NEXT_PUBLIC_APP_URL = configured[1];
    }
  });
});

describe("what a mail client can act on", () => {
  it("advertises the one-click unsubscribe the endpoint already accepts", () => {
    const headers = unsubscribeHeaders("tok", "https://example.workers.dev");
    assert.deepEqual(headers, {
      "List-Unsubscribe": "<https://example.workers.dev/api/email/unsubscribe?token=tok>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    assert.deepEqual(unsubscribeHeaders(null), {}, "no token, no header rather than a broken one");
  });

  it("leaves the header off an http link, which Cloudflare refuses along with the whole message", () => {
    assert.deepEqual(unsubscribeHeaders("tok", "http://localhost:8787"), {});
  });

  it("sends the header on the weekly brief", async () => {
    resetSubscriberStore();
    const store = getSubscriberStore();
    const subscriber = await store.subscribe("headers@example.com");
    await store.verifyEmail(subscriber.confirmToken ?? "");

    const now = new Date("2026-08-31T12:00:00.000Z");
    const [message] = await mailWeeklyBrief(now);
    assert.ok(message?.headers?.["List-Unsubscribe"]?.includes(`token=${encodeURIComponent(subscriber.token)}`));
    assert.equal(message?.headers?.["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  });
});

describe("the brief a reader actually gets", () => {
  const snapshotFor = () => buildOperatingSnapshot({
    treasury: { ...snapshotData, isLive: true, record_date: "2026-08-28", fetched_at: "2026-08-28T12:00:00.000Z" },
    macroSeries: liveMacroSeries,
    now: new Date("2026-08-31T12:00:00.000Z"),
  });

  it("prints the reader's own rules first when they set any", async () => {
    resetSubscriberStore();
    const store = getSubscriberStore();
    const subscriber = await store.subscribe("own-lines@example.com", {
      planLines: [{
        area: "hiring",
        pause: [{ metric: "tightness", operator: ">", value: 76 }],
        resume: [{ metric: "tightness", operator: "<", value: 66 }],
      }],
      runwayBand: "balanced",
      /* A plan-lines-only signup asks for the crossing email and no Monday one;
         this test is about the Monday brief. */
      weekly: true,
    });
    await store.verifyEmail(subscriber.confirmToken ?? "");

    const snapshot = snapshotFor();
    const mail = captureMail();
    try {
      await sendWeeklyBrief({ snapshot, weeklyCall: snapshot.weeklyCall, now: new Date("2026-08-31T12:00:00.000Z") });
    } finally {
      mail.restore();
    }

    const [message] = mail.sent;
    assert.ok(message);
    assert.match(message.text, /\nYour rules: hiring (on hold|running|between pause and restart)\./);
    assert.ok(message.text.indexOf("Your rules:") < message.text.indexOf("Pause if:"), "their rules lead the published ones");
    assert.match(message.text, /^This week \(Aug 28, 2026\): /, "the answer leads, dated");
  });

  /* Pastes are messages (docs/editorial-guardrails.md, 2026-11-18), and so is the Monday
     email: the subject and the first line answer "what do we do this week?", the subject
     with the condition word, then the numbers, the labelled lines and the link, in the same
     order in the text and the HTML. */
  it("answers the week in the subject and the first line, and says the same in both versions", async () => {
    resetSubscriberStore();
    const store = getSubscriberStore();
    const subscriber = await store.subscribe("answer-first@example.com");
    await store.verifyEmail(subscriber.confirmToken ?? "");
    const snapshot = snapshotFor();
    const mail = captureMail();
    try {
      await sendWeeklyBrief({ snapshot, weeklyCall: snapshot.weeklyCall, now: new Date("2026-08-31T12:00:00.000Z") });
    } finally {
      mail.restore();
    }
    const [message] = mail.sent;
    assert.ok(message);
    assert.match(message.subject, /^This week: [a-z].+ \((Sunny|Cloudy|Stormy|Freezing)\)$/);
    const first = message.text.split("\n")[0] ?? "";
    assert.ok(first.startsWith("This week (Aug 28, 2026): "));
    const order = (body: string) =>
      ["Conditions", "Pause if", "Conditions change if", "Full brief"].map((label) => body.indexOf(label));
    for (const body of [message.text, message.html]) {
      const at = order(body);
      assert.ok(at.every((index, position) => index > 0 && (position === 0 || index > (at[position - 1] ?? 0))), `out of order: ${at.join(", ")}`);
    }
    assert.ok(message.html.includes(first.replace(/'/g, "&#39;").replace(/&(?!#)/g, "&amp;")) || message.html.includes(first), "the HTML opens on the same answer");
    assert.doesNotMatch(message.text, /^Guidance:/m, "the answer is not printed a second time under a label");
  });

  it("ages a chosen band and says so, and leaves one that does not age alone", async () => {
    const sendTo = async (email: string, runwayBandFixed: boolean) => {
      resetSubscriberStore();
      const store = getSubscriberStore();
      // Subscribed nine months before the send.
      setSystemTime(new Date("2025-12-01T12:00:00.000Z"));
      const subscriber = await store.subscribe(email, { stage: "seed", runwayBand: "balanced", runwayBandFixed });
      await store.verifyEmail(subscriber.confirmToken ?? "");
      /* The send reads the clock to age the band, so it is held at the send too. */
      setSystemTime(new Date("2026-08-31T12:00:00.000Z"));
      const snapshot = snapshotFor();
      const mail = captureMail();
      try {
        await sendWeeklyBrief({ snapshot, weeklyCall: snapshot.weeklyCall, now: new Date("2026-08-31T12:00:00.000Z") });
      } finally {
        mail.restore();
        setSystemTime();
      }
      return mail.sent[0];
    };

    const aged = await sendTo("aged-band@example.com", false);
    assert.match(aged?.text ?? "", /Your runway was 12–24 months on .+\. We're now assuming 6–12 months\./);
    assert.match(aged?.html ?? "", /now assuming 6–12 months\./);

    const fixed = await sendTo("covered-band@example.com", true);
    assert.ok(fixed);
    assert.doesNotMatch(fixed.text, /now assuming/);
    assert.doesNotMatch(fixed.html, /now assuming/);
  });

  it("prints the cash-first note for a reader under six months, without plan lines", async () => {
    const sendTo = async (email: string, runwayBand?: "critical" | "balanced") => {
      resetSubscriberStore();
      const store = getSubscriberStore();
      const subscriber = await store.subscribe(email, runwayBand ? { runwayBand } : undefined);
      await store.verifyEmail(subscriber.confirmToken ?? "");
      const snapshot = snapshotFor();
      const mail = captureMail();
      try {
        await sendWeeklyBrief({ snapshot, weeklyCall: snapshot.weeklyCall, now: new Date("2026-08-31T12:00:00.000Z") });
      } finally {
        mail.restore();
      }
      return mail.sent[0]?.text ?? "";
    };

    const generic = await sendTo("no-band@example.com");
    const cashFirst = await sendTo("six-months@example.com", "critical");
    assert.ok(generic.length > 0 && cashFirst.length > 0);
    assert.notEqual(cashFirst, generic, "a reader under six months gets a different brief");
  });

  it("scales the rules to the stage the reader set", async () => {
    const sendTo = async (email: string, stage?: "seed" | "series-b") => {
      resetSubscriberStore();
      const store = getSubscriberStore();
      const subscriber = await store.subscribe(email, stage ? { stage } : undefined);
      await store.verifyEmail(subscriber.confirmToken ?? "");
      const snapshot = snapshotFor();
      const mail = captureMail();
      try {
        await sendWeeklyBrief({ snapshot, weeklyCall: snapshot.weeklyCall, now: new Date("2026-08-31T12:00:00.000Z") });
      } finally {
        mail.restore();
      }
      return mail.sent[0]?.text ?? "";
    };

    const unscaled = await sendTo("no-stage@example.com");
    const seed = await sendTo("seed@example.com", "seed");
    assert.ok(unscaled.length > 0 && seed.length > 0);
    assert.notEqual(seed, unscaled, "a reader who set a stage gets rules scaled to it");
  });
});

describe("the month-end pulse email", () => {
  it("is sent in the shared shell, with the unsubscribe link its HTML never carried", async () => {
    Object.assign(globalThis, { WHETHER_DURABLE_KV: new FakeKv() });
    resetSubscriberStore();
    const store = getSubscriberStore();
    const subscriber = await store.subscribe("investor-letter@example.com", { alerts: true });
    await store.verifyEmail(subscriber.confirmToken ?? "");

    /* Far above the last bundled month-end's rates, so the month reads as changed. */
    const snapshot = buildOperatingSnapshot({
      treasury: {
        source: "US Treasury",
        record_date: "2099-12-31",
        fetched_at: "2099-12-31T09:00:00Z",
        isLive: true,
        yields: { oneMonth: 9.5, threeMonth: 9.4, twoYear: 8.9, tenYear: 7.2 },
      },
      macroSeries: [],
      now: new Date("2099-12-31T13:00:00.000Z"),
    });

    const mail = captureMail();
    let result;
    try {
      result = await runMonthEndPulse({ snapshot, weeklyCall: snapshot.weeklyCall });
    } finally {
      mail.restore();
    }

    assert.equal(result.changed, true, "precondition: a quiet month sends nothing");
    assert.equal(result.sentEmail, 1);
    const [message] = mail.sent;
    assert.ok(message);

    assert.ok(message.html.startsWith(PRODUCTION_SHELL_HEAD));
    assert.match(message.html, /\/api\/email\/unsubscribe\?token=/);
    assert.ok(message.headers?.["List-Unsubscribe"]?.includes(`token=${encodeURIComponent(subscriber.token)}`), "the mail client's own button");
    assert.equal(message.headers?.["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");

    /* The block is a reader's paste, so everything in it is escaped — this
       escaped `<` alone — and nothing is lost doing it. */
    const block = message.text.split("\n\nForwarded to you?")[0] ?? "";
    assert.match(block, /'/, "precondition: the block carries a character only the full escape covers");
    assert.ok(message.html.includes(escapeHtml(block).replace(/\n/g, "<br/>")));
  });
});

/*
 * A forwarded copy reaches someone who is not a subscriber, and it used to give them
 * nowhere to become one: the brief, and the sender's own unsubscribe link. The ask goes
 * on every subscriber mail and leads to the homepage's Monday email form, marked as a
 * share so the shared-arrival note greets the reader.
 */
describe("the ask for a forwarded copy's reader", () => {
  const inviteUrlIn = (body: string) => {
    const found = /Forwarded to you\? (?:Get the Monday email: |<a href=")([^"\s]+)/.exec(body)?.[1];
    assert.ok(found, "the mail carries the ask");
    return new URL(found);
  };

  it("leads to the Monday email form as a shared arrival, in both parts", () => {
    const { html, text } = planLineEmail({ headline: "PH", body: "PB" }, "tok");
    for (const body of [html, text]) {
      const url = inviteUrlIn(body);
      assert.equal(url.pathname, "/", "the form is on the homepage");
      assert.equal(url.hash, `#${HOME_MONDAY_EMAIL_HASH}`, "the link opens on the form");
      assert.ok(isSharedArrivalQuery(url.search), "the reader gets the shared-arrival note");
    }
  });

  it("stays on the deployment that sent the mail", () => {
    const previewOrigin = "https://abc123-whether.example.workers.dev";
    const { html, text } = planLineEmail({ headline: "PH", body: "PB" }, "tok", previewOrigin);
    assert.equal(inviteUrlIn(html).origin, previewOrigin);
    assert.equal(inviteUrlIn(text).origin, previewOrigin);
  });

  it("is left off mail that went to no subscriber", () => {
    const html = renderEmailShell({ title: "Whether: 1 scheduled step failed", body: "<p>x</p>" });
    assert.doesNotMatch(html, /Forwarded to you/);
    assert.doesNotMatch(emailTextFooter(null).join("\n"), /Forwarded to you/);
  });
});

describe("escapeHtml", () => {
  it("escapes everything that can end a text node or a quoted attribute", () => {
    assert.equal(escapeHtml(`<a href="x">Tom & Jerry's</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;");
  });
});
