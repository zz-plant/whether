/**
 * One cookie's value out of a Cookie header or `document.cookie`: the first
 * part whose name matches, URI-decoded; null when it is absent or its encoding
 * is malformed. The stage, runway and remembered-decision cookies each read
 * through this.
 */
export const readCookieValue = (cookieHeader: string, name: string): string | null => {
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.split("=");
    if (rawKey?.trim() !== name) continue;
    try {
      return decodeURIComponent(rest.join("=").trim());
    } catch {
      return null;
    }
  }
  return null;
};
