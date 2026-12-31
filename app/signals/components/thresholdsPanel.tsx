/**
 * Thresholds panel: move the lines the call is judged against, choose which
 * inputs count, and keep the recent changes visible. The lines and the inputs
 * live in the URL so a shared link matches.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Fieldset } from "@base-ui/react/fieldset";
import { Form } from "@base-ui/react/form";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toRoute, type Route } from "../../../lib/navigation/routeType";
import type { RegimeThresholds } from "../../../lib/regimeEngine";
import { DEFAULT_THRESHOLDS } from "../../../lib/regimeEngine";
import { STORAGE_KEYS } from "../../../lib/storage/keys";
import { buildThresholdSearchParams, THRESHOLD_PARAM_KEYS } from "../../../lib/thresholds";
import { formatChangeLines } from "../../../lib/report/signals/evidenceInstrumentSummaries";
import {
  writeInputChoiceParams,
  type InputChoice,
  type InputChoiceModel,
  type InputChoiceOption,
} from "../../../lib/report/signals/countedInputs";
import { SectionPanelHeader } from "../../components/sectionPanelHeader";
import { ActionLink } from "../../components/ui/actionLink";
import { SpinnerIcon } from "../../components/uiIcons";
import { createBrowserSource, useBrowserSource } from "../../components/browserSource";
import { ThresholdNumberField } from "./ThresholdNumberField";
import { Fold } from "../../components/ui/fold";

type ThresholdDraft = {
  baseRateTightness: string;
  tightnessRegime: string;
  riskAppetiteRegime: string;
};

type ThresholdErrorMap = Partial<Record<keyof ThresholdDraft, string>>;

type ThresholdAuditEntry = {
  timestamp: string;
  previous: RegimeThresholds;
  next: RegimeThresholds;
  source: "manual" | "reset" | "preset";
};

const formatNumber = (value: number) => Number(value.toFixed(2));

const buildDraft = (thresholds: RegimeThresholds): ThresholdDraft => ({
  baseRateTightness: thresholds.baseRateTightness.toString(),
  tightnessRegime: thresholds.tightnessRegime.toString(),
  riskAppetiteRegime: thresholds.riskAppetiteRegime.toString(),
});

const parseDraft = (draft: ThresholdDraft) => {
  const baseRate = Number(draft.baseRateTightness);
  const tightness = Number(draft.tightnessRegime);
  const risk = Number(draft.riskAppetiteRegime);
  return { baseRate, tightness, risk };
};

const validateDraft = (draft: ThresholdDraft): ThresholdErrorMap => {
  const errors: ThresholdErrorMap = {};
  const { baseRate, tightness, risk } = parseDraft(draft);

  if (Number.isNaN(baseRate) || baseRate < 0 || baseRate > 10) {
    errors.baseRateTightness = "The short-term borrowing rate line must be between 0 and 10.";
  }
  if (Number.isNaN(tightness) || tightness < 0 || tightness > 100) {
    errors.tightnessRegime = "The funding pressure line must be between 0 and 100.";
  }
  if (Number.isNaN(risk) || risk < 0 || risk > 100) {
    errors.riskAppetiteRegime = "The risk appetite line must be between 0 and 100.";
  }

  return errors;
};

const STORAGE_KEY = STORAGE_KEYS.thresholdDraft;
const AUDIT_KEY = STORAGE_KEYS.thresholdAudit;

const isThresholdDraft = (value: unknown): value is ThresholdDraft => {
  if (typeof value !== "object" || value === null) return false;
  const candidate: Record<string, unknown> = { ...value };
  return (
    typeof candidate.baseRateTightness === "string"
    && typeof candidate.tightnessRegime === "string"
    && typeof candidate.riskAppetiteRegime === "string"
  );
};

const isAuditEntry = (value: unknown): value is ThresholdAuditEntry => {
  if (typeof value !== "object" || value === null) return false;
  const candidate: Record<string, unknown> = { ...value };
  return typeof candidate.timestamp === "string" && typeof candidate.source === "string";
};

/* Both slots read through a store rather than assigned into state from a mount
   effect. Checked rather than cast on the way in: each is whatever an older
   build of this panel wrote, and a draft with a missing field renders an
   uncontrolled input while an audit entry without a timestamp renders "Invalid
   Date" into the trail the panel exists to keep. */
const storedDraftSource = createBrowserSource<ThresholdDraft | null>({
  read: () => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (!stored) return null;
      const parsed: unknown = JSON.parse(stored);
      return isThresholdDraft(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
  serverValue: null,
});

const NO_AUDIT: ThresholdAuditEntry[] = [];

const storedAuditSource = createBrowserSource<ThresholdAuditEntry[]>({
  read: () => {
    try {
      const stored = window.localStorage.getItem(AUDIT_KEY);
      if (!stored) return NO_AUDIT;
      const parsed: unknown = JSON.parse(stored);
      if (!Array.isArray(parsed)) return NO_AUDIT;
      const entries = parsed.filter(isAuditEntry);
      return entries.length > 0 ? entries : NO_AUDIT;
    } catch {
      return NO_AUDIT;
    }
  },
  serverValue: NO_AUDIT,
});

/* The panel's disclosure look, once. The summary is a control, so it takes the
   control radius (ui-ux-standards §XIV); the chevron, target and focus ring
   come from `Fold`'s `weather-auto-chevron`. */
const DISCLOSURE_SUMMARY_CLASS =
  "rounded-lg border border-[color:var(--border-subtle)] bg-[color:var(--bg-nested-light)] px-3 py-2 text-fluid-sm font-semibold text-slate-300";

const buildThresholds = (draft: ThresholdDraft): RegimeThresholds => {
  const { baseRate, tightness, risk } = parseDraft(draft);
  return {
    baseRateTightness: formatNumber(baseRate),
    tightnessRegime: formatNumber(tightness),
    riskAppetiteRegime: formatNumber(risk),
  };
};

/* A part's points as /trust's arithmetic signs them, with the true minus. */
const formatInputPoints = (points: number) => (points > 0 ? `+${points}` : points < 0 ? `\u2212${Math.abs(points)}` : "0");

/**
 * Which inputs count (2026-11-18): one box per input /trust's arithmetic adds up, under the
 * score it feeds, ticked as the published score counts them. A change is a navigation, like
 * the lines: the URL carries the choice, the server runs the engine on it
 * (`buildInputChoiceModel`), and the sentence under the question says what it gives, the
 * same sentence the closed row answers with. It sits by the boxes because the closed row is
 * a screen above them on a phone. The box moves at once; the sentence follows when the page
 * does. Nothing else on the page reads the choice.
 */
const InputChoiceFieldset = ({ model }: { model: InputChoiceModel }) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  /* The reader's latest choice until the page answers it, stamped with the choice the page
     was showing, so a new answer from the server replaces it rather than racing it. */
  const serverKey = JSON.stringify(model.choice);
  const [pendingChoice, setPendingChoice] = useState<{ baseline: string; value: InputChoice } | null>(null);
  const choice = pendingChoice?.baseline === serverKey ? pendingChoice.value : model.choice;
  const isCounted = (option: InputChoiceOption) =>
    option.published ? !choice.without.includes(option.source) : choice.with.includes(option.source);
  const options = model.groups.flatMap((group) => group.options);

  const toggle = (toggled: InputChoiceOption) => {
    const counted = (option: InputChoiceOption) => (option.source === toggled.source ? !isCounted(option) : isCounted(option));
    const next: InputChoice = {
      without: options.filter((option) => option.published && !counted(option)).map((option) => option.source),
      with: options.filter((option) => !option.published && counted(option)).map((option) => option.source),
    };
    setPendingChoice({ baseline: serverKey, value: next });
    const query = writeInputChoiceParams(new URLSearchParams(searchParams.toString()), next).toString();
    startTransition(() => {
      router.push(toRoute(query ? `${pathname}?${query}` : pathname), { scroll: false });
    });
  };

  return (
    <div className="weather-surface p-4" data-input-choice>
      <fieldset className="min-w-0 border-0 p-0" aria-describedby="input-choice-result">
        <legend className="text-sm font-semibold text-slate-100">Which inputs count?</legend>
        {/* The answer right under the question, conditions first, and read out when it
            changes. While the page works out a new one the old answer stays, quieter,
            rather than a spinner in its place. */}
        <p
          id="input-choice-result"
          aria-live="polite"
          aria-busy={isPending}
          className={`mt-1 text-sm tabular-nums transition-opacity motion-reduce:transition-none ${isPending ? "text-slate-400 opacity-70" : "text-slate-100"}`}
          data-input-choice-result
        >
          {model.result}
        </p>
        <div className="mt-3 weather-switch gap-x-6 gap-y-3 [--col-min:14rem]">
          {model.groups.map((group) => (
            <fieldset key={group.metric} className="min-w-0 border-0 p-0" data-input-group={group.metric}>
              <legend className="type-eyebrow">{group.label}</legend>
              <ul className="mt-1">
                {group.options.map((option) => (
                  <li key={option.source}>
                    <label
                      className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-200"
                      style={{ touchAction: "manipulation" }}
                    >
                      {/* No `name`: the boxes sit in no form. The choice travels in the
                          URL's two keys, written whole on every change. */}
                      <input
                        type="checkbox"
                        checked={isCounted(option)}
                        onChange={() => toggle(option)}
                        className="size-4 shrink-0 accent-sky-500"
                        data-input-source={option.source}
                      />
                      <span className="min-w-0 grow">{option.name}</span>
                      {/* What it gives the published score, and for an input that score leaves
                          out, the label /trust and the score rows print beside it. */}
                      <span className="shrink-0 tabular-nums text-slate-400">
                        {option.published ? formatInputPoints(option.points) : `Not counted: ${formatInputPoints(option.points)}`}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ))}
        </div>
        {/* The link names the section it opens: each box's points are that arithmetic. */}
        <p className="mt-2 text-fluid-sm text-slate-400">
          <ActionLink href="/signals#formula-reference" variant="inline">
            How the scores are worked out
          </ActionLink>
        </p>
      </fieldset>
    </div>
  );
};

export const ThresholdsPanel = ({
  currentThresholds,
  inputChoice = null,
}: {
  currentThresholds: RegimeThresholds;
  /** Which inputs count (`buildInputChoiceModel`); null when the reading offers no choice. */
  inputChoice?: InputChoiceModel | null;
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [errors, setErrors] = useState<ThresholdErrorMap>({});
  // Null until the panel appends one; the stored trail is the default.
  const [appendedAudit, setAppendedAudit] = useState<ThresholdAuditEntry[] | null>(null);
  const storedAudit = useBrowserSource(storedAuditSource);
  const auditLog = appendedAudit ?? storedAudit;
  const storedDraft = useBrowserSource(storedDraftSource);
  const [isPending, startTransition] = useTransition();
  const baseRateRef = useRef<HTMLInputElement | null>(null);
  const tightnessRef = useRef<HTMLInputElement | null>(null);
  const riskRef = useRef<HTMLInputElement | null>(null);
  const errorIds = {
    baseRateTightness: "threshold-base-rate-error",
    tightnessRegime: "threshold-tightness-error",
    riskAppetiteRegime: "threshold-risk-error",
  };
  const appliedDefaults = DEFAULT_THRESHOLDS;
  const thresholdPresets = [
    {
      id: "balanced",
      label: "Standard",
      detail: "The lines we publish.",
      thresholds: appliedDefaults,
    },
    {
      id: "early-alert",
      label: "Sooner warnings",
      detail: "Lines closer to today's scores. Conditions change sooner.",
      thresholds: {
        baseRateTightness: 4.5,
        tightnessRegime: 48,
        riskAppetiteRegime: 52,
      },
    },
    {
      id: "strict",
      label: "Slower to change",
      detail: "Lines further out. It takes a bigger move to change conditions.",
      thresholds: {
        baseRateTightness: 6,
        tightnessRegime: 56,
        riskAppetiteRegime: 44,
      },
    },
  ] as const;

  /*
   * Where the form's values come from, in order: what the reader has typed
   * since the URL last moved, then the draft this browser saved if the URL
   * names no thresholds, then the thresholds themselves.
   *
   * All three used to arrive as `setDraft` from an effect — one watching the
   * prop, one reading storage — so the panel rendered the old values first and
   * corrected them on a second pass. Edits are stamped with the baseline they
   * were made against instead, which is what makes "the URL moved, so the form
   * follows it" a fact about this render rather than a later assignment.
   */
  const hasUrlThresholds =
    searchParams.has(THRESHOLD_PARAM_KEYS.baseRate) ||
    searchParams.has(THRESHOLD_PARAM_KEYS.tightness) ||
    searchParams.has(THRESHOLD_PARAM_KEYS.risk);
  const baselineDraft = !hasUrlThresholds && storedDraft ? storedDraft : buildDraft(currentThresholds);
  const baselineKey = JSON.stringify(baselineDraft);
  const [editedDraft, setEditedDraft] = useState<{ baseline: string; value: ThresholdDraft } | null>(null);
  const draft = editedDraft?.baseline === baselineKey ? editedDraft.value : baselineDraft;
  const setDraft = useCallback(
    (value: ThresholdDraft) => setEditedDraft({ baseline: baselineKey, value }),
    [baselineKey],
  );

  /* Restoring the saved draft is a navigation, not a state assignment: the URL
     is where these thresholds live, so putting them back there is what makes the
     rest of the page agree with the form. Once, and only while the URL names
     none — a draft that fails validation is shown but not published. */
  const restoredFromStorage = useRef(false);
  useEffect(() => {
    if (restoredFromStorage.current || hasUrlThresholds || !storedDraft) return;
    if (Object.keys(validateDraft(storedDraft)).length > 0) return;
    restoredFromStorage.current = true;
    const nextParams = new URLSearchParams(searchParams.toString());
    buildThresholdSearchParams(buildThresholds(storedDraft), appliedDefaults, nextParams);
    router.replace(toRoute(`${pathname}?${nextParams.toString()}`), { scroll: false });
  }, [appliedDefaults, hasUrlThresholds, pathname, router, searchParams, storedDraft]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  }, [draft]);

  const formattedCurrent = useMemo(() => buildDraft(currentThresholds), [currentThresholds]);

  const updateUrl = (nextThresholds: RegimeThresholds, source: ThresholdAuditEntry["source"]) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    buildThresholdSearchParams(nextThresholds, appliedDefaults, nextParams);
    router.push(`${pathname}?${nextParams.toString()}` as Route, { scroll: false });
    const entry: ThresholdAuditEntry = {
      timestamp: new Date().toISOString(),
      previous: currentThresholds,
      next: nextThresholds,
      source,
    };
    const nextAudit = [entry, ...auditLog].slice(0, 8);
    setAppendedAudit(nextAudit);
    window.localStorage.setItem(AUDIT_KEY, JSON.stringify(nextAudit));
  };

  const focusFirstInvalid = (nextErrors: ThresholdErrorMap) => {
    if (nextErrors.baseRateTightness) {
      baseRateRef.current?.focus();
      return;
    }
    if (nextErrors.tightnessRegime) {
      tightnessRef.current?.focus();
      return;
    }
    if (nextErrors.riskAppetiteRegime) {
      riskRef.current?.focus();
    }
  };

  const handleSubmit = () => {
    const nextErrors = validateDraft(draft);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalid(nextErrors);
      return;
    }
    startTransition(() => {
      updateUrl(buildThresholds(draft), "manual");
    });
  };

  const handleReset = () => {
    if (!confirm("Reset all three lines to the published defaults? Your custom lines will be replaced.")) {
      return;
    }
    const defaultDraft = buildDraft(appliedDefaults);
    setDraft(defaultDraft);
    setErrors({});
    startTransition(() => {
      updateUrl(appliedDefaults, "reset");
    });
  };

  const handlePresetApply = (presetThresholds: RegimeThresholds) => {
    const nextDraft = buildDraft(presetThresholds);
    setDraft(nextDraft);
    setErrors({});
    startTransition(() => {
      updateUrl(presetThresholds, "preset");
    });
  };

  const updateDraft = (key: keyof ThresholdDraft, value: string) => {
    setDraft({ ...draft, [key]: value });
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleBlur = (key: keyof ThresholdDraft) => {
    const nextErrors = validateDraft(draft);
    setErrors(nextErrors);
    if (nextErrors[key]) {
      focusFirstInvalid(nextErrors);
    }
  };

  return (
    <section id="thresholds" aria-labelledby="thresholds-title" className="mt-4">
      <div>
        <SectionPanelHeader
          label="Change lines"
          title="Adjust when conditions change"
          titleId="thresholds-title"
          description={
            inputChoice
              ? "Your lines and inputs are saved in the URL. Anyone you send the link to will see the same ones."
              : "Your lines are saved in the URL. Anyone you send the link to will see the same ones."
          }
          aside={
            /* A labelled value, not a control: it was set in `weather-pill`,
               which is the class the page's pill-shaped links press. */
            <dl className="flex items-baseline gap-1.5 text-fluid-sm">
              <dt className="text-slate-400">Defaults:</dt>
              {/* Each number named: "3.5% · 70/50" asked the reader to know
                  which score each figure belonged to. */}
              <dd className="font-semibold tabular-nums text-slate-200">{formatChangeLines(appliedDefaults)}</dd>
            </dl>
          }
        />

        <div className="mt-6 space-y-4">
          <div className="weather-surface p-4">
            <p className="type-eyebrow">Presets</p>
            <p className="mt-2 text-sm text-slate-300">
              Start with a preset, or open &ldquo;Edit exact numbers&rdquo; to set your own lines.
            </p>
            <div className="mt-3 weather-switch gap-3 [--col-min:12rem]">
              {thresholdPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetApply(preset.thresholds)}
                  disabled={isPending}
                  aria-busy={isPending}
                  className="weather-button inline-flex w-full flex-col items-start justify-center gap-1 px-4 py-3 text-left text-xs font-semibold transition-colors hover:border-sky-400/70 hover:text-slate-100 disabled:cursor-not-allowed disabled:border-[color:var(--border-subtle)] disabled:text-slate-400"
                >
                  <span className="text-slate-100">{preset.label}</span>
                  <span className="text-fluid-sm font-medium text-slate-400">
                    {preset.detail}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Three disclosures on this panel, one contract: native `<details>`
              through `Fold`, under `weather-auto-chevron`. They were three Base UI collapsibles
              styled three different ways, two with a focus ring in a colour
              nothing else on the page uses. */}
          <Fold summaryClassName={DISCLOSURE_SUMMARY_CLASS} summary="Edit exact numbers">
            <div className="pt-4">
              <Form onFormSubmit={handleSubmit} className="@container grid gap-4">
                <Fieldset.Root className="grid min-w-0 gap-4 border-0 p-0 @3xl:grid-cols-[1fr,1fr,1fr,auto]">
                  <Fieldset.Legend className="sr-only">Set your own lines</Fieldset.Legend>
                  <ThresholdNumberField
                    id="threshold-base-rate"
                    name={THRESHOLD_PARAM_KEYS.baseRate}
                    label="Short-term borrowing rate line (%)"
                    min={0}
                    max={10}
                    step={0.01}
                    value={draft.baseRateTightness}
                    onValueChange={(value) => updateDraft("baseRateTightness", value)}
                    onBlur={() => handleBlur("baseRateTightness")}
                    inputMode="decimal"
                    inputRef={baseRateRef}
                    error={errors.baseRateTightness}
                    errorId={errorIds.baseRateTightness}
                  />
                  <ThresholdNumberField
                    id="threshold-tightness"
                    name={THRESHOLD_PARAM_KEYS.tightness}
                    label="Funding pressure line (0–100)"
                    min={0}
                    max={100}
                    step={0.01}
                    value={draft.tightnessRegime}
                    onValueChange={(value) => updateDraft("tightnessRegime", value)}
                    onBlur={() => handleBlur("tightnessRegime")}
                    inputMode="numeric"
                    inputRef={tightnessRef}
                    error={errors.tightnessRegime}
                    errorId={errorIds.tightnessRegime}
                  />
                  <ThresholdNumberField
                    id="threshold-risk"
                    name={THRESHOLD_PARAM_KEYS.risk}
                    label="Risk appetite line (0–100)"
                    min={0}
                    max={100}
                    step={0.01}
                    value={draft.riskAppetiteRegime}
                    onValueChange={(value) => updateDraft("riskAppetiteRegime", value)}
                    onBlur={() => handleBlur("riskAppetiteRegime")}
                    inputMode="numeric"
                    inputRef={riskRef}
                    error={errors.riskAppetiteRegime}
                    errorId={errorIds.riskAppetiteRegime}
                  />
                  <div className="flex items-end gap-3">
                    <button
                      type="submit"
                      disabled={isPending}
                      aria-busy={isPending}
                      className="weather-button inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold transition-colors hover:border-sky-400/70 hover:text-slate-100 disabled:cursor-not-allowed disabled:border-[color:var(--border-subtle)] disabled:text-slate-400"
                    >
                      {isPending ? <SpinnerIcon className="h-3 w-3" /> : null}
                      {isPending ? "Applying" : "Apply lines"}
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={isPending}
                      aria-busy={isPending}
                      className="weather-button inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-400 transition-colors hover:border-sky-300/70 hover:text-slate-200 disabled:cursor-not-allowed disabled:border-[color:var(--border-subtle)] disabled:text-slate-400"
                    >
                      {isPending ? <SpinnerIcon className="h-3 w-3" /> : null}
                      {isPending ? "Resetting" : "Reset"}
                    </button>
                  </div>
                </Fieldset.Root>
              </Form>
            </div>
          </Fold>

          {inputChoice ? <InputChoiceFieldset model={inputChoice} /> : null}
        </div>

        <div className="mt-6 weather-switch gap-4 [--col-min:18rem]">
          <div className="weather-surface p-4">
            <p className="type-eyebrow">Lines in use</p>
            <div className="mt-3 space-y-2 text-sm text-slate-300">
              <p>
                Short-term borrowing rate line:{" "}
                <span className="mono text-slate-100">{formattedCurrent.baseRateTightness}%</span>
              </p>
              <p>
                Funding pressure line (0–100):{" "}
                <span className="mono text-slate-100">{formattedCurrent.tightnessRegime}</span>
              </p>
              <p>
                Risk appetite line (0–100):{" "}
                <span className="mono text-slate-100">{formattedCurrent.riskAppetiteRegime}</span>
              </p>
            </div>
          </div>
          <div className="weather-surface p-4">
            {/* The explanation used to sit behind two clicks: a collapsible
                "How this works" whose body was a popover trigger, "How the
                watch lines work", whose popup held two bullet points. The two
                lines print here. */}
            <Fold summaryClassName={DISCLOSURE_SUMMARY_CLASS} summary="How this works">
              <div className="mt-3 space-y-3 text-xs text-slate-300">
                <p className="text-slate-400">
                  Move the lines to match your own risk tolerance, then share this link.
                </p>
                {/* The two scores cross their lines in opposite directions, so "lower
                    changes the call sooner" was true of funding pressure and backwards
                    for risk appetite — the "Sooner warnings" preset raises that line. */}
                <ul className="list-disc space-y-1 pl-4">
                  <li>Lower the funding pressure line, or raise the risk appetite line, and conditions change sooner.</li>
                  <li>Move either one the other way and it takes a bigger change in the scores to get there.</li>
                </ul>
              </div>
            </Fold>
          </div>
          <div className="weather-surface p-4">
            <Fold open summaryClassName={DISCLOSURE_SUMMARY_CLASS} summary="Recent changes">
              <div className="mt-3">
                {auditLog.length ? (
                  <ul className="space-y-3 text-xs text-slate-400">
                    {auditLog.map((entry) => (
                      <li key={`${entry.timestamp}-${entry.source}`}>
                        <p className="text-xs font-semibold text-slate-400">
                          {entry.source === "reset" ? "Reset" : entry.source === "preset" ? "Preset" : "Edited"} ·{" "}
                          {new Date(entry.timestamp).toLocaleString("en-US", {
                            timeStyle: "short",
                            dateStyle: "medium",
                          })}
                        </p>
                        <p className="mt-1 text-slate-300">
                          {entry.previous.baseRateTightness}% → {entry.next.baseRateTightness}% ·{" "}
                          {entry.previous.tightnessRegime}/{entry.previous.riskAppetiteRegime} →{" "}
                          {entry.next.tightnessRegime}/{entry.next.riskAppetiteRegime}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400">
                    You haven&rsquo;t changed anything yet.
                  </p>
                )}
              </div>
            </Fold>
          </div>
        </div>
      </div>
    </section>
  );
};
