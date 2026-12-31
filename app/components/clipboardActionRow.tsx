import type { ButtonHTMLAttributes, ReactNode } from "react";

type ClipboardUiState = "idle" | "copying" | "copied" | "error";

type ClipboardActionRowProps = {
  label: ReactNode;
  state: ClipboardUiState;
  onClick: () => void;
  leadingIcon?: ReactNode;
  stateIcons?: Partial<Record<ClipboardUiState, ReactNode>>;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  buttonVariant?: "button" | "primary" | "pill";
  compact?: boolean;
  statusClassName?: string;
  showStatus?: boolean;
  statusMessages?: Partial<Record<ClipboardUiState, ReactNode>>;
  buttonLabels?: Partial<Record<ClipboardUiState, ReactNode>>;
  buttonProps?: ButtonHTMLAttributes<HTMLButtonElement> & {
    [key: `data-${string}`]: string | undefined;
  };
};

/* `primary` is its own class, never added on top of `weather-button`: the light
   theme gives `.weather-button` a panel background and `.weather-button-primary`
   white text, so the pair rendered white on white — the published brief's
   "Copy Slack update", its primary action, read as an empty box until 2026-09-30. */
const BUTTON_VARIANT_CLASS: Record<"button" | "primary" | "pill", string> = {
  button: "weather-button hover:border-sky-400/70 hover:text-slate-100 disabled:border-[color:var(--border-subtle)] disabled:text-slate-400",
  /* No text colour of its own, resting or hovered: `.weather-button-primary` sets the
     label to the ground colour. The hover ink the outlined variants use is the fill's
     own colour on the light theme, so under a pointer the label vanished, and so did
     the "Copied" that answers the click (2026-12-22). */
  primary: "weather-button-primary disabled:opacity-70",
  pill: "weather-pill text-slate-200 hover:border-sky-400/70 hover:text-slate-100 disabled:border-[color:var(--border-subtle)] disabled:text-slate-400",
};

/* `text-fluid-sm` at every size, as `ActionLink` sets its buttons (2026-11-06). The
   copy buttons were `text-xs` unless compact, so a copy button and the link-button
   beside it (the published brief's .pptx download, the plan's next step) printed at
   two sizes in one row; ActionLink's own comment assumed they matched. */
const BUTTON_BASE_CLASS =
  "inline-flex items-center justify-center px-4 py-2 text-fluid-sm font-semibold transition-colors disabled:cursor-not-allowed";

export function ClipboardActionRow({
  label,
  state,
  onClick,
  leadingIcon,
  stateIcons,
  disabled = false,
  className,
  buttonClassName,
  buttonVariant = "button",
  compact = false,
  statusClassName,
  showStatus = false,
  statusMessages,
  buttonLabels,
  buttonProps,
}: ClipboardActionRowProps) {
  const isCopying = state === "copying";
  const isDisabled = isCopying || disabled;

  const buttonLabel =
    buttonLabels?.[state] ??
    (state === "copying" ? "Copying" : state === "copied" ? "Copied" : label);
  const buttonIcon = stateIcons?.[state] ?? leadingIcon;
  const statusMessage = statusMessages?.[state];

  return (
    <div className={className}>
      <button
        {...buttonProps}
        type="button"
        onClick={onClick}
        disabled={isDisabled}
        aria-busy={isCopying}
        className={`${BUTTON_VARIANT_CLASS[buttonVariant]} ${BUTTON_BASE_CLASS} ${compact ? "px-3 py-1" : ""} ${buttonClassName ?? ""}`.trim()}
      >
        {buttonIcon ? <span className="mr-1.5 inline-flex items-center">{buttonIcon}</span> : null}
        {buttonLabel}
      </button>
      {showStatus ? (
        <output className={statusClassName ?? "mt-2 block min-h-[20px] text-xs text-slate-300"} aria-live="polite">
          {statusMessage ?? ""}
        </output>
      ) : null}
    </div>
  );
}
