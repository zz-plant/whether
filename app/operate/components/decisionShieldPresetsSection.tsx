"use client";

import { Field } from "@base-ui/react/field";
import { Fieldset } from "@base-ui/react/fieldset";
import { Form } from "@base-ui/react/form";
import { Input } from "@base-ui/react/input";
import { formatDecisionAction } from "../../../lib/decisionShield";
import { BeeScene } from "../../../lib/image/beeMascot";
import type { RegimeKey } from "../../../lib/regimeEngine";
import {
  categoryOptions,
  formatOptionLabel,
  lifecycleOptions,
} from "./decisionShieldUtils";
import {
  useDecisionShieldPresets,
  type CurrentSelection,
} from "./useDecisionShieldPresets";

const PRESET_HINT_ID = "preset-limit-hint";

const STARTER_SCENARIOS: readonly {
  name: string;
  lifecycle: CurrentSelection["lifecycle"];
  category: CurrentSelection["category"];
  action: CurrentSelection["action"];
}[] = [
  {
    name: "Vendor discount for paying upfront",
    lifecycle: "GROWTH",
    category: "PRICING",
    action: "DISCOUNT",
  },
  {
    name: "Tech debt refactor",
    lifecycle: "GROWTH",
    category: "ROADMAP",
    action: "REWRITE",
  },
  {
    name: "Senior hire",
    lifecycle: "GROWTH",
    category: "HIRING",
    action: "HIRE",
  },
  {
    name: "Restructure to cut spending",
    lifecycle: "GROWTH",
    category: "RESTRUCTURING",
    action: "RESTRUCTURE",
  },
];

export const DecisionShieldPresetsSection = ({
  currentSelection,
  onApplyPreset,
  regime,
}: {
  currentSelection: CurrentSelection;
  onApplyPreset: (preset: CurrentSelection) => void;
  /** The condition the page reads, for the bee beside an empty list. */
  regime?: RegimeKey;
}) => {
  const {
    presets,
    presetName,
    setPresetName,
    presetError,
    presetStatus,
    presetInputRef,
    handlePresetSave,
    handlePresetApply,
    handlePresetDelete,
    handlePresetBlur,
  } = useDecisionShieldPresets({ currentSelection, onApplyPreset });

  return (
    <div className="weather-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="type-label text-slate-400">Saved presets</p>
          <p className="mt-2 text-sm text-slate-300">
            Save these settings to come back to them.
          </p>
        </div>
        <p id={PRESET_HINT_ID} className="text-xs text-slate-400">
          Keeps the 8 newest presets
        </p>
      </div>
      <Form onFormSubmit={handlePresetSave} className="mt-4">
        <Fieldset.Root className="flex min-w-0 flex-wrap items-start gap-3 border-0 p-0">
          <Fieldset.Legend className="sr-only">Save these settings as a preset</Fieldset.Legend>
          <Field.Root className="flex w-full flex-col gap-2 text-xs font-semibold text-slate-400 sm:max-w-xs">
            <Field.Label nativeLabel={false} render={<span />}>Preset name</Field.Label>
            <Input
              ref={presetInputRef}
              type="text"
              value={presetName}
              onChange={(event) => setPresetName(event.target.value)}
              onBlur={handlePresetBlur}
              aria-invalid={Boolean(presetError)}
              aria-describedby={[presetError ? "preset-error" : null, PRESET_HINT_ID]
                .filter(Boolean)
                .join(" ")}
              className="weather-input min-h-[44px] w-full px-3 py-2 text-base transition-colors hover:border-sky-500/70"
            />
          </Field.Root>
          <button
            type="submit"
            className="weather-button inline-flex min-h-[44px] items-center justify-center px-4 py-2 text-xs font-semibold transition-colors hover:border-sky-400/70 hover:text-slate-100"
          >
            Save preset
          </button>
        </Fieldset.Root>
      </Form>
      <div className="mt-2 min-h-[20px]">
        {presetError ? (
          <p id="preset-error" role="alert" className="text-xs text-amber-200">
            {presetError}
          </p>
        ) : null}
      </div>
      <output className="sr-only" aria-live="polite">
        {presetStatus ?? ""}
      </output>
      <div className="mt-4 weather-grid gap-3 [--col-min:18rem] [--grid-max:2]">
        {presets.length === 0 ? (
          <div className="col-span-full flex items-start gap-4">
            {/* The bee in this week's pose (2026-12-08), beside the empty list's words. */}
            {regime ? <BeeScene regime={regime} size={72} radius={10} motion /> : null}
            <div className="min-w-0 space-y-3">
              <p className="text-sm text-slate-400">
                No presets yet. Save one to come back to this decision.
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-fluid-nano text-slate-400">Or start from an example:</span>
                {STARTER_SCENARIOS.map((starter) => (
                  <button
                    key={starter.name}
                    type="button"
                    onClick={() => onApplyPreset(starter)}
                    className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center px-3 text-fluid-sm font-medium"
                  >
                    {starter.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          presets.map((preset) => (
            <div key={preset.id} className="rounded-lg border border-slate-800/60 p-3">
              <p className="text-xs font-semibold text-slate-400">
                {preset.name}
              </p>
              <p className="mt-2 text-sm text-slate-200">
                {formatOptionLabel(preset.lifecycle, lifecycleOptions)} ·{" "}
                {formatOptionLabel(preset.category, categoryOptions)} ·{" "}
                {formatDecisionAction(preset.action)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handlePresetApply(preset.id)}
                  className="weather-pill inline-flex min-h-[44px] items-center justify-center px-3 py-1 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400/70 hover:text-slate-100"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetDelete(preset.id)}
                  className="weather-pill inline-flex min-h-[44px] items-center justify-center !border-rose-400/40 px-3 py-1 text-xs font-semibold text-rose-200 transition-colors hover:!border-rose-300/70 hover:text-rose-100"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
