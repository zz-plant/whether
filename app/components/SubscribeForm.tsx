"use client";

import { useId, useState } from "react";
import { usePathname } from "next/navigation";
import { Check } from "../../packages/ui/src/icons";
import { requestSubscription, requestSlackSubscription, requestTeamsSubscription } from "./subscribeRequest";
import { trackActivationEvent } from "../../lib/activationFunnel";
import { CalendarReviewActions } from "./CalendarReviewActions";
import { SegmentedControl, type SegmentedOption } from "./ui/segmentedControl";
import { useOperatorStage } from "./useOperatorStage";
import { useOperatorRunway } from "./useOperatorRunway";
import { MONDAY_EMAIL_LABEL, areaEmailLabel } from "./emailCallLabels";
import type { PlanLines } from "../../lib/alert/planLines";

type SubscribeChannel = "email" | "slack" | "teams";
type ChatChannel = Exclude<SubscribeChannel, "email">;
type EmailFrequency = "alerts" | "weekly";

const CHANNEL_OPTIONS: readonly SegmentedOption<SubscribeChannel>[] = [
  { key: "email", label: "Email" },
  { key: "slack", label: "Slack" },
  { key: "teams", label: "Teams" },
];

/*
 * The words and field ids that differ between the two chat channels. Slack keeps
 * the ids it always had; Teams (2026-12-04) takes its webhook from the channel's
 * "Send webhook alerts to a channel" workflow, since Teams retired connectors.
 */
const chatCopy = (channel: ChatChannel) =>
  channel === "teams"
    ? {
        name: "Teams",
        title: "Get the Monday brief in a Microsoft Teams channel",
        description:
          "In the channel, open Workflows and choose “Send webhook alerts to a channel”, then paste the URL it gives you. A first message posts as soon as you connect. After that, the brief arrives every Monday at 9:00 AM ET, with short posts in between when something changes.",
        urlLabel: "Teams workflow webhook URL",
        urlId: "teams-webhook-url",
        urlName: "teamsWebhookUrl",
        placeholder: "https://…environment.api.powerplatform.com/…",
        channelId: "teams-channel-name",
        channelFieldName: "teamsChannelName",
        channelPlaceholder: "Leadership (optional)",
        connected: "Teams channel connected",
        stop: "To stop delivery, turn off or delete the workflow in Teams. Whether stops posting once it is gone.",
      }
    : {
        name: "Slack",
        title: "Get the Monday brief in a Slack channel",
        description: "Paste the incoming webhook URL for a channel. A first message posts as soon as you connect. After that, the brief arrives every Monday at 9:00 AM ET, with short posts in between when something changes.",
        urlLabel: "Slack incoming webhook URL",
        urlId: "slack-webhook-url",
        urlName: "slackWebhookUrl",
        placeholder: "https://hooks.slack.com/services/…",
        channelId: "slack-channel-name",
        channelFieldName: "slackChannelName",
        channelPlaceholder: "#leadership (optional)",
        connected: "Slack channel connected",
        stop: "To stop delivery, delete the webhook in Slack. Whether stops posting once it is gone.",
      };

const FREQUENCY_OPTIONS: readonly SegmentedOption<EmailFrequency>[] = [
  { key: "alerts", label: "Only when it changes" },
  { key: "weekly", label: "Every Monday too" },
];

/**
 * The subscription form, in two shapes.
 *
 * `inline` (2026-11-26) is one field and one button: the Monday email, with an
 * alert the day conditions change. It sits under the call on `/` and under
 * "What changed" on `/brief/[week]`, and asks nothing else, because every
 * choice between a reader and the email is a reason to leave without it.
 * `moreHref` adds a line linking the full form, for alerts only or Slack.
 * `watch` (2026-12-23) asks about one area instead, on an answer page: the published
 * lines go with the address as the reader's own do on `/operate`, so the email that
 * comes the day one is crossed names that area. It adds no Monday email.
 * `quiet` outlines the button, on a page whose filled one is something else.
 *
 * The full form, on `/share` and at the foot of `/brief/[week]`, carries both
 * channels (Email to an inbox, Slack to a channel) and both promises: an email
 * only when the guidance changes, or Monday's brief as well. It starts on
 * Monday. It keeps the `subscribe-email` id that the README links and
 * `StickyCallStrip` watches; the inline form takes ids of its own, so a page
 * can hold both.
 */
export function SubscribeForm({
  inline = false,
  moreHref,
  watch,
  quiet = false,
}: {
  /** One field and one button for the Monday email; see above. */
  inline?: boolean;
  /** With `inline`: where the full form is, for alerts only or Slack. */
  moreHref?: string;
  /** With `inline`: the one area to email about, its published lines, and whether it is on hold now. */
  watch?: { line: PlanLines; onHold: boolean };
  /** With `inline`: an outlined button, where the page's one filled button is another. */
  quiet?: boolean;
} = {}) {
  const pathname = usePathname() ?? "/";
  /* The stage the reader already set for the on-site rules; their brief prints
     the same rules, so the signup carries it rather than asking again. */
  const { stage } = useOperatorStage();
  /* The runway band the reader already chose for the on-site notes; their brief
     prints the same one, so the signup carries it rather than asking again. */
  const { runwayBand, runwayBandFixed } = useOperatorRunway();
  /* Both travel with an email sign-up, so the form says so to a reader who set one
     (2026-12-30): a runway range is the reader's own fact, and nothing here named it. */
  const setHere = [stage ? "stage" : null, runwayBand ? "runway range" : null].filter(Boolean).join(" and ");
  const carriesNote = setHere ? ` Your emails will use the ${setHere} you set on this site.` : "";
  const [channel, setChannel] = useState<SubscribeChannel>("email");
  const [chosenFrequency, setFrequency] = useState<EmailFrequency>("weekly");
  const frequency = inline ? "weekly" : chosenFrequency;
  const alertsOnly = channel === "email" && frequency === "alerts";
  const inlineId = useId();
  const [email, setEmail] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [channelName, setChannelName] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("loading");

    if (channel !== "email") {
      const request = channel === "teams" ? requestTeamsSubscription : requestSlackSubscription;
      const result = await request(webhookUrl, { channelName });
      setStatus(result.ok ? "success" : "error");
      setMessage(result.message);
      if (result.ok) {
        setWebhookUrl("");
        setChannelName("");
        trackActivationEvent({ step: "committed", path: pathname, commitment: "subscribed" });
      }
    } else {
      const result = await requestSubscription(email, watch
        ? { alerts: true, planLines: [watch.line], addPlanLines: true }
        : { alerts: true, weekly: frequency === "weekly", ...(stage ? { stage } : {}), ...(runwayBand ? { runwayBand, runwayBandFixed } : {}) });
      setStatus(result.ok ? "success" : "error");
      setMessage(result.message);
      if (result.ok) {
        setEmail("");
        trackActivationEvent({ step: "committed", path: pathname, commitment: inline ? "subscribed_inline" : "subscribed" });
      }
    }
  };

  if (inline) {
    const messageId = `${inlineId}-message`;
    if (status === "success") {
      return (
        <output className="flex items-center gap-2 text-fluid-sm text-[var(--app-text-secondary)]">
          <Check className="size-4 shrink-0 text-line-clear-fg" aria-hidden="true" />
          <span>
            <span className="font-semibold text-[var(--app-text)]">Check your inbox.</span> {message}
          </span>
        </output>
      );
    }
    return (
      <form onSubmit={handleSubmit} noValidate className="space-y-2" data-monday-email-inline={watch ? undefined : ""} data-area-email={watch?.line.area}>
        <div className="flex max-w-xl flex-wrap gap-2">
          {/* Named by `aria-label`, not a hidden label: the button beside it says what
              the field is for, and the homepage's word budget counts hidden text. */}
          <input
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            aria-label="Email address"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (status === "error") setStatus("idle");
            }}
            placeholder="you@company.com"
            disabled={status === "loading"}
            aria-invalid={status === "error" ? true : undefined}
            aria-describedby={message ? messageId : undefined}
            className="min-h-11 min-w-0 grow-[999] basis-56 rounded-lg border border-[color:var(--border-strong)] bg-[var(--field-ground)] px-3 py-2 text-base sm:text-sm text-[var(--app-text)] transition-colors placeholder:text-[var(--app-text-secondary)] disabled:opacity-50 weather-focus-ring"
          />
          <button
            type="submit"
            disabled={status === "loading"}
            className={`${quiet ? "weather-button" : "weather-button-primary"} min-h-11 grow px-4 py-2 text-fluid-sm font-semibold disabled:opacity-50 weather-focus-ring weather-press-scale`}
          >
            {status === "loading" ? "Subscribing…" : watch ? areaEmailLabel(watch.line.area, watch.onHold) : MONDAY_EMAIL_LABEL}
          </button>
        </div>
        {message ? (
          <p id={messageId} role="alert" className="text-fluid-nano text-line-crossed-fg">
            {message}
          </p>
        ) : null}
        {moreHref && watch ? (
          <p className="text-fluid-nano text-[var(--app-text-secondary)]">
            We&rsquo;ll also email you when another area pauses or restarts, or conditions change. There&rsquo;s a monthly note too, and every email has an unsubscribe link. Want it every week? Get it{" "}
            <a href={moreHref} className="underline decoration-[color:var(--border-strong)] underline-offset-4 hover:text-[var(--app-text)]">
              by email, Slack or Teams
            </a>
            .
          </p>
        ) : moreHref ? (
          <p className="text-fluid-nano text-[var(--app-text-secondary)]">
            Includes alerts when guidance changes and a monthly note. Unsubscribe anytime. Or get{" "}
            <a href={moreHref} className="underline decoration-[color:var(--border-strong)] underline-offset-4 hover:text-[var(--app-text)]">
              alerts only, Slack or Teams
            </a>
            .{carriesNote}
          </p>
        ) : null}
      </form>
    );
  }

  if (status === "success") {
    return (
      <output
        aria-live="polite"
        data-subscribe-status="success"
        className="weather-section-border flex flex-col items-center justify-center py-6 text-center space-y-2"
      >
        <span className="inline-flex items-center justify-center rounded-full bg-emerald-500/10 p-2 text-emerald-400">
          <Check className="size-5" aria-hidden="true" />
        </span>
        {/* The heading names the outcome that actually happened. "Subscribed!"
            claimed a state that only becomes true when the reader clicks the
            link in the mail. */}
        <p className="text-fluid-sm font-semibold text-slate-50">
          {channel === "email" ? "Check your inbox" : chatCopy(channel).connected}
        </p>
        <p className="text-fluid-nano text-slate-300">
          {message}
          {alertsOnly ? " After that, you hear from us only when something moves." : null}
        </p>
        {channel === "email" ? null : (
          <p className="text-fluid-nano text-slate-400">{chatCopy(channel).stop}</p>
        )}
        <button
          type="button"
          onClick={() => {
            setStatus("idle");
            setMessage("");
          }}
          className="mt-2 text-fluid-nano text-sky-400 hover:text-sky-300 underline"
        >
          {channel === "email" ? "Use a different address" : "Connect another channel"}
        </button>
      </output>
    );
  }

  return (
    <div className="weather-section-border space-y-3">
      {/* The channel control sits on the title line so the card has no empty
          top-left corner above the description. */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <p className="text-fluid-sm font-medium text-slate-50">
            {channel !== "email"
              ? chatCopy(channel).title
              : alertsOnly
                ? "Tell me when the guidance changes"
                : "Get the guidance every Monday, and a note the day it changes"}
          </p>

          {/* The one segmented control (segmentedControl.tsx): a radio group,
              so arrows move between the two channels and the pair is one tab
              stop, rather than two buttons with a hand-drawn selected state. */}
          <SegmentedControl
            ariaLabel="Delivery channel"
            options={CHANNEL_OPTIONS}
            value={channel}
            onSelect={(next) => {
              setChannel(next);
              setStatus("idle");
              setMessage("");
            }}
          />
        </div>
        <p className="max-w-[60ch] text-fluid-sm text-slate-400">
          {channel !== "email"
            ? chatCopy(channel).description
            : alertsOnly
              ? "We’ll email you the day the guidance changes, an area pauses or restarts, or a market input jumps, and once a month if the scores moved."
              : "Monday morning: the conditions, the one action they call for, and a link to the evidence behind it. You’ll also get a note once a month if the scores moved."}
          {channel === "email" ? carriesNote : null}
        </p>
      </div>

      {channel === "email" ? (
        <SegmentedControl
          ariaLabel="How often"
          options={FREQUENCY_OPTIONS}
          value={frequency}
          onSelect={(next) => {
            setFrequency(next);
            if (status === "error") setStatus("idle");
          }}
          className="self-start"
        />
      ) : null}

      {/* `noValidate` (2026-10-27): the browser's own check stopped a bad address before
          `handleSubmit` ran, so a reader got a bubble that vanished on the next tap, with no
          `aria-invalid` and nothing in the message line below. The request helpers check
          both fields and say what is wrong where every other failure here is said. */}
      <form onSubmit={handleSubmit} noValidate aria-busy={status === "loading"} className="flex flex-col gap-2">
        {channel === "email" ? (
          <div className="flex flex-wrap gap-2">
            <label htmlFor="subscribe-email" className="sr-only">Email address</label>
            <input
              id="subscribe-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (status === "error") setStatus("idle");
              }}
              placeholder="e.g. you@company.com…"
              disabled={status === "loading"}
              aria-invalid={status === "error" ? true : undefined}
              aria-describedby={message ? "subscribe-message" : undefined}
              className="min-h-11 min-w-0 grow-[999] basis-56 rounded-lg border border-[color:var(--border-strong)] bg-[var(--field-ground)] px-3 py-2 text-base sm:text-xs text-slate-100 transition-colors placeholder:text-slate-500 disabled:opacity-50 weather-focus-ring weather-press-scale"
            />
            <button
              type="submit"
              disabled={status === "loading"}
              className="weather-button-primary min-h-11 grow px-4 py-2 text-fluid-sm font-semibold disabled:opacity-50 weather-focus-ring weather-press-scale"
            >
              {status === "loading" ? "Subscribing…" : alertsOnly ? "Email me when it changes" : MONDAY_EMAIL_LABEL}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <label htmlFor={chatCopy(channel).urlId} className="sr-only">{chatCopy(channel).urlLabel}</label>
            <input
              id={chatCopy(channel).urlId}
              name={chatCopy(channel).urlName}
              type="url"
              inputMode="url"
              spellCheck={false}
              value={webhookUrl}
              onChange={(e) => {
                setWebhookUrl(e.target.value);
                if (status === "error") setStatus("idle");
              }}
              placeholder={chatCopy(channel).placeholder}
              disabled={status === "loading"}
              aria-invalid={status === "error" ? true : undefined}
              aria-describedby={message ? "subscribe-message" : undefined}
              className="min-h-11 min-w-0 grow-[999] basis-56 rounded-lg border border-[color:var(--border-strong)] bg-[var(--field-ground)] px-3 py-2 text-base sm:text-xs text-slate-100 transition-colors placeholder:text-slate-500 disabled:opacity-50 weather-focus-ring weather-press-scale"
            />
            <label htmlFor={chatCopy(channel).channelId} className="sr-only">Channel name</label>
            <input
              id={chatCopy(channel).channelId}
              name={chatCopy(channel).channelFieldName}
              type="text"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              placeholder={chatCopy(channel).channelPlaceholder}
              disabled={status === "loading"}
              className="min-h-11 min-w-0 grow basis-36 rounded-lg border border-[color:var(--border-strong)] bg-[var(--field-ground)] px-3 py-2 text-base sm:text-xs text-slate-100 transition-colors placeholder:text-slate-500 disabled:opacity-50 weather-focus-ring"
            />
            <button
              type="submit"
              disabled={status === "loading"}
              className="weather-button-primary min-h-11 grow px-4 py-2 text-fluid-sm font-semibold disabled:opacity-50 weather-focus-ring weather-press-scale"
            >
              {status === "loading" ? "Connecting…" : `Connect ${chatCopy(channel).name} channel`}
            </button>
          </div>
        )}
      </form>

      {message && (
        <p id="subscribe-message" role="alert" className="text-fluid-nano text-rose-400">
          {message}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[color:var(--border-subtle)] text-fluid-nano text-slate-400">
        <span>
          {alertsOnly
            ? "Alerts only, no Monday email. Every email has an unsubscribe link."
            : channel !== "email"
              ? "Set a recurring Monday hold"
              : "Prefer calendar holds over email?"}
        </span>
        {alertsOnly ? null : (
          <CalendarReviewActions variant="compact" />
        )}
      </div>
    </div>
  );
}
