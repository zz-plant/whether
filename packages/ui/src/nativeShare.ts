/**
 * The operating system's share sheet, for every control that offers it.
 *
 * `shareNatively` calls `navigator.share` before its first await, so the share
 * still happens inside the tap that asked for it (Safari refuses a share once
 * that tap is spent). It never throws, and it tells a dismissed sheet apart
 * from a refusal: closing the sheet is the reader changing their mind, so a
 * caller goes quiet on `cancelled` and falls back (a copy, a download) only on
 * `failed` or `unsupported`.
 */
type NativeShareOutcome = "shared" | "cancelled" | "failed" | "unsupported";

/**
 * Whether this browser can open the share sheet with `data` (files included).
 * A browser without `canShare` cannot say, so it is treated as unable: every
 * control that shares checked for `canShare` before it moved here.
 */
export const canShareNatively = (data: ShareData): boolean => {
  if (typeof navigator === "undefined") return false;
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare(data);
  } catch {
    return false;
  }
};

/** Whether this browser can share an image file, probed with an empty PNG. */
export const canShareImageFiles = (): boolean => {
  if (typeof navigator === "undefined" || typeof File === "undefined") return false;
  return canShareNatively({ files: [new File([""], "probe.png", { type: "image/png" })] });
};

const isShareCancel = (error: unknown): boolean =>
  error instanceof DOMException && error.name === "AbortError";

export const shareNatively = async (data: ShareData): Promise<NativeShareOutcome> => {
  if (!canShareNatively(data)) return "unsupported";
  try {
    await navigator.share(data);
    return "shared";
  } catch (error) {
    return isShareCancel(error) ? "cancelled" : "failed";
  }
};
