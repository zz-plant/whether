"use client";

import type { ActivationCommitment } from "../../lib/activationFunnel";
import { ClipboardActionRow } from "./clipboardActionRow";
import { getClipboardUiState, useClipboardCopy } from "./useClipboardCopy";

export function CopyTextButton({
  label,
  text,
  targetId = "text",
  activationCommitment = "copied_brief",
  buttonVariant = "button",
  compact = false,
}: {
  label: string;
  text: string;
  targetId?: string;
  activationCommitment?: ActivationCommitment | null;
  buttonVariant?: "button" | "primary" | "pill";
  compact?: boolean;
}) {
  const { status, error, activeTarget, copiedTarget, copyToClipboard } = useClipboardCopy({
    commitment: activationCommitment,
  });

  return (
    <ClipboardActionRow
      label={label}
      state={getClipboardUiState(targetId, { status, error, activeTarget, copiedTarget })}
      onClick={() => void copyToClipboard(text, targetId)}
      buttonVariant={buttonVariant}
      compact={compact}
      buttonLabels={{ error: "Copy failed" }}
    />
  );
}
